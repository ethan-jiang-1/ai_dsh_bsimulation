import { requireDir, requireText, statusOf, validateFlags, type CliCommand } from '../args.ts'
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
import { appendCheckLog, appendJournal, archivedDecisionLines } from '../../../src/lib/ledger.ts'
import { templateDir } from '../../../src/lib/paths.ts'
import { stateSchemaVersion } from '../../../src/lib/compat.ts'
import { mutateState, readState, withLock } from '../../../src/lib/state.ts'
import { appendContained, rotateRunIterationDirs } from '../../../src/lib/write.ts'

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
      if (stateSchemaVersion(state) < 4) {
        throw new Error('rerun requires a v4+ run; start a new run for a legacy bundle')
      }
      if (!['simulated', 'reviewed', 'validated'].includes(state.phase)) {
        throw new Error(`rerun is allowed at simulated|reviewed|validated (current: ${state.phase})`)
      }
      if (state.status === 'blocked' || state.status === 'superseded') {
        throw new Error(`cannot rerun a ${state.status} run; resolve the control state first`)
      }
      const old = state.iteration
      const rotation = rotateRunIterationDirs(runDir, old, ARCHIVE_DIRS, templateDir())
      let next
      try {
        // Whole-case facts travel with the case: the per-iteration ledger is
        // fresh, but the confirmed frame row and any confirmed research approval
        // stay true across iterations, so `--gate frame`, `--gate all`, and the
        // web-egress ledger check keep meaning what they say (BUG-737/749).
        for (const type of ['frame_run', 'research_approve'] as const) {
          for (const line of archivedDecisionLines(runDir, old, type)) {
            appendContained(runDir, 'decisions/DECISIONS.md', `${line}\n`)
          }
        }
        next = mutateState(runDir, (draft) => {
          draft.iteration = old + 1
          draft.phase = 'basis'
          draft.status = 'draft_by_agent'
          draft.basis_digest = null
          draft.active_candidate = null
          draft.active_decision = null
          // A new iteration starts a new comparison; the old round never carries over.
          draft.comparison_round = 0
        })
      } catch (error) {
        // state.json (and the compass derived from it) never committed: put the
        // iteration directories back so the case is retryable, not locked out.
        rotation.undo()
        throw error
      }
      appendJournal(runDir, 'lead', `Rerun from iteration ${old}: ${reason}`)
      appendCheckLog(runDir, `rerun:iter-${old}`, true, `reason=${reason}; archived history/iter-${old}`)
      process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
      return 0
    })
  },
} satisfies CliCommand
