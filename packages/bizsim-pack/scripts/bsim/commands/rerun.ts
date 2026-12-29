import { requireDir, requireText, statusOf, validateFlags, type CliCommand } from '../args.ts'
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
import { latestDecision } from '../../../src/lib/decisions.ts'
import { archivedDecisionLines, checkAppend, journalAppend } from '../../../src/lib/ledger.ts'
import { templateDir } from '../../../src/lib/paths.ts'
import { askEvidenceInvalidationEntries, prepareAskEvidenceInvalidation } from '../../../src/lib/ask-receipt.ts'
import { preparePresentEvidenceInvalidation, presentEvidenceInvalidationEntries } from '../../../src/lib/present-receipt.ts'
import { effectiveStateSchemaVersion, mutateStateWithAudit, readState, withLock } from '../../../src/lib/state.ts'
import { rotateRunIterationDirs } from '../../../src/lib/write.ts'

const ARCHIVE_DIRS = ['assessment', 'candidates', 'pev', 'panel', 'work', 'scenarios', 'deliverables', 'decisions']

/** CLI command for `bsim rerun <runDir> --reason <text>`. */
export const rerun = {
  usage: 'bsim rerun <runDir> --reason <text>',
  positionalMax: 1,
  flags: {
    reason: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, rerun.flags)
    const runDir = requireDir(positional[1])
    const reason = requireText(flags, 'reason')
    assertAgentPack(runDir)
    return withLock(runDir, () => {
      const state = readState(runDir)
      const version = effectiveStateSchemaVersion(runDir, state) ?? 0
      if (version < 4) {
        throw new Error('rerun requires a v4+ run; start a new run for a legacy bundle')
      }
      if (!['simulated', 'reviewed', 'validated'].includes(state.phase)) {
        throw new Error(`rerun is allowed at simulated|reviewed|validated (current: ${state.phase})`)
      }
      if (state.status === 'blocked' || state.status === 'superseded') {
        throw new Error(`cannot rerun a ${state.status} run; resolve the control state first`)
      }
      // The review route is a human decision: a `stop` leaves the run at
      // reviewed and an agent rerun must not rotate it away (BUG-909).
      if (latestDecision(runDir, 'review_route')?.option === 'stop') {
        throw new Error('cannot rerun: review_route is stop; the human stopped this review')
      }
      const old = state.iteration
      const invalidation = preparePresentEvidenceInvalidation(runDir, state.session_id)
      const askInvalidation = prepareAskEvidenceInvalidation(runDir, state.session_id, old)
      const rotation = rotateRunIterationDirs(runDir, old, ARCHIVE_DIRS, templateDir(), {
        snapshotFiles: ['basis/basis.json', 'basis/sources.json', 'state.json'],
        ...(version < 9 ? { skipTemplateFiles: ['assessment/DECISION.template.json'] } : {}),
      })
      let next
      try {
        // Whole-case facts travel with the case: the per-iteration ledger is
        // fresh, but the confirmed frame row and any confirmed research approval
        // stay true across iterations, so `--gate frame`, `--gate all`, and the
        // web-egress ledger check keep meaning what they say (BUG-737/749).
        // They are prepared before the commit so the state, the carried rows, the
        // journal entry, and the PASS row land together (BUG-782).
        const carried = (['frame_run', 'research_approve'] as const)
          .flatMap(type => archivedDecisionLines(runDir, old, type))
          .map(line => `${line}\n`)
          .join('')
        const carriedFrameConfirm = archivedDecisionLines(runDir, old, 'frame_run').length > 0
        next = mutateStateWithAudit(runDir, (draft) => {
          draft.iteration = old + 1
          draft.phase = 'basis'
          draft.status = 'draft_by_agent'
          draft.basis_digest = null
          draft.active_candidate = null
          draft.active_decision = null
          // A new iteration starts a new comparison; the old round never carries over.
          delete draft.comparison_round
        }, {
          // The carried H0 confirmation is what makes RUN.md's question readable;
          // the compass is rendered before the commit, so the pending fact must
          // be named or CURRENT.md says "(H0 pending)" for a case that has one.
          ...(carriedFrameConfirm ? { pending: { type: 'frame_run', option: 'confirm' } } : {}),
          appends: [
            ...(carried ? [{ file: 'decisions/DECISIONS.md', text: carried }] : []),
            journalAppend('lead', `Rerun from iteration ${old}: ${reason}`),
            checkAppend(runDir, `rerun:iter-${old}`, true, `reason=${reason}; archived history/iter-${old}`),
          ],
          // Retiring the old presentation evidence is part of the same commit:
          // a marker write failure must roll the state and history back, not
          // leave an advanced, unretryable case (BUG-878).
          entries: [
            ...presentEvidenceInvalidationEntries(runDir, invalidation),
            ...askEvidenceInvalidationEntries(runDir, askInvalidation),
          ],
        })
      } catch (error) {
        // state.json (and the compass derived from it) never committed: put the
        // iteration directories back so the case is retryable, not locked out.
        rotation.undo()
        throw error
      }
      process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
      return 0
    })
  },
} satisfies CliCommand
