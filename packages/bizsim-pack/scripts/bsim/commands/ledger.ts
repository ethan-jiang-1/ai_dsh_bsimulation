import { optionalText, requireDir, requireText, statusOf, validateFlags, type CliCommand } from '../args.ts'
import { appendDecision, appendFeedback, appendJournal, feedbackAppend, journalAppend } from '../../../src/lib/ledger.ts'
import { withGuardedCaseLock } from '../../../src/lib/state.ts'
import { writeTransaction } from '../../../src/lib/write.ts'
import { attachSession, findWorkspaceSessions, traceEvents, traceFacts, traceRun, writeTrace } from '../../../src/lib/trace.ts'
import { assertAgentPack } from '../../../src/lib/gates/agent-pack.ts'
import { asText, errorMessageOf } from '../../../src/lib/value.ts'

/** CLI command for `bsim decide <runDir> ...`. */
export const decide = {
  usage: 'bsim decide <runDir> --type <frame_run|basis_authorize|review_route|research_approve|block_disposition|candidate_selection|candidate_disposition> --option <option> [--candidate <id>] [--candidates <id,id,id>]   # candidates: one H1 answer, 1-3 distinct ids, [--digest <64-hex>] [--owner human|operator] [--note <text>] [--call-id <id>] [--authorize-candidates]   # authorize-candidates: frame_run confirm only, owner human',
  positionalMax: 1,
  flags: {
    type: { type: 'string' },
    option: { type: 'string' },
    candidate: { type: 'string' },
    candidates: { type: 'string' },
    digest: { type: 'string' },
    owner: { type: 'string' },
    note: { type: 'string' },
    'call-id': { type: 'string' },
    'authorize-candidates': { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, decide.flags)
    const id = appendDecision(requireDir(positional[1]), {
      type: requireText(flags, 'type'),
      option: requireText(flags, 'option'),
      candidate: optionalText(flags, 'candidate', 'none'),
      candidates: optionalText(flags, 'candidates', null),
      owner: optionalText(flags, 'owner', 'human'),
      note: optionalText(flags, 'note', ''),
      digest: optionalText(flags, 'digest', null),
      callId: optionalText(flags, 'call-id', null),
      authorizeCandidates: flags['authorize-candidates'] === true,
    })
    process.stdout.write(`${id}\n`)
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim session <runDir> --id <sessionId> [--takeover]`. */
export const session = {
  usage: 'bsim session <runDir> --id <sessionId> [--takeover]',
  positionalMax: 1,
  flags: {
    id: { type: 'string' },
    takeover: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, session.flags)
    const runDir = requireDir(positional[1])
    // Every writer runs the same preconditions; `advance`/`decide`/`publish`/
    // `rerun`/`accept-pack` refuse a mismatched or unsupported pack, and this
    // writer reaches `mutateState` without that guard (BUG-773).
    assertAgentPack(runDir)
    const state = attachSession(runDir, requireText(flags, 'id'), { takeover: flags.takeover === true })
    process.stdout.write(`${JSON.stringify(statusOf(state), null, 2)}\n`)
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim block <runDir> --reason <text>`. */
export const block = {
  usage: 'bsim block <runDir> --reason <text>',
  positionalMax: 1,
  flags: {
    reason: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, block.flags)
    const runDir = requireDir(positional[1])
    const reason = requireText(flags, 'reason')
    withGuardedCaseLock(runDir, (state) => {
      if (state.phase === 'closed') throw new Error('cannot request a block on a closed run')
      if (state.status === 'blocked') throw new Error('run is already blocked')
      if (state.status === 'superseded') throw new Error('run is superseded')
      // One request, two views: a failed journal write used to leave the request
      // and make the retry write a second one (BUG-790).
      writeTransaction(runDir, [
        {
          ...feedbackAppend(runDir, {
            source: 'system',
            text: `BLOCK REQUEST: ${reason}`,
            disposition: 'pending',
            route: 'human_decision',
          }),
          append: true,
        },
        { ...journalAppend('lead', `Block requested: ${reason}`), append: true },
      ])
    })
    process.stdout.write('block requested; a human must record block_disposition block|resume|supersede\n')
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim feedback <runDir> --text <text> ...`. */
export const feedback = {
  usage: 'bsim feedback <runDir> --text <text> [--source human] [--disposition <state>] [--route <route>] [--evidence <ref>]',
  positionalMax: 1,
  flags: {
    text: { type: 'string', allowFlagLike: true },
    source: { type: 'string' },
    disposition: { type: 'string' },
    route: { type: 'string' },
    evidence: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, feedback.flags)
    const runDir = requireDir(positional[1])
    const source = optionalText(flags, 'source', 'human')
    if (source === 'system') {
      throw new Error('bsim feedback does not accept --source system; use block_disposition or internal commands')
    }
    const row = withGuardedCaseLock(runDir, () => appendFeedback(runDir, {
      source,
      text: requireText(flags, 'text'),
      disposition: optionalText(flags, 'disposition', 'pending'),
      route: optionalText(flags, 'route', 'polish'),
      evidence: optionalText(flags, 'evidence', ''),
    }))
    process.stdout.write(row)
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim journal <runDir> --text <text> [--actor <actor>]`. */
export const journal = {
  usage: 'bsim journal <runDir> --text <text> [--actor <actor>]',
  positionalMax: 1,
  flags: {
    text: { type: 'string', allowFlagLike: true },
    actor: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, journal.flags)
    const runDir = requireDir(positional[1])
    assertAgentPack(runDir)
    const actor = optionalText(flags, 'actor', 'lead').trim()
    if (!/^[A-Za-z0-9._-]+$/.test(actor)) {
      throw new Error(`invalid --actor: ${actor} (expected [A-Za-z0-9._-]+)`)
    }
    const text = requireText(flags, 'text')
    appendJournal(runDir, actor, text)
    process.stdout.write(`journal entry appended by ${actor}\n`)
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim trace <runDir> [--write] [--json] [--events] [--orphans] [--tail <n>]`. */
export const trace = {
  usage: 'bsim trace <runDir> [--write] [--json] [--events] [--orphans] [--tail <n>]',
  positionalMax: 1,
  flags: {
    write: { type: 'boolean' },
    json: { type: 'boolean' },
    events: { type: 'boolean' },
    orphans: { type: 'boolean' },
    tail: { type: 'string', allowNumber: true },
  },
  run({ positional, flags }) {
    validateFlags(flags, trace.flags)
    if (flags.tail !== undefined) {
      const raw = asText(flags.tail).trim()
      // The renderer treats the value as a positive count; validate the same rule
      // here so a typo or `0` names the flag instead of silently defaulting.
      if (!/^[1-9]\d*$/.test(raw)) {
        throw new Error(`--tail must be a positive integer (got "${raw}")`)
      }
    }
    const runDir = requireDir(positional[1])
    if (flags.orphans) {
      const { state } = traceFacts(runDir)
      let sessions
      try {
        sessions = findWorkspaceSessions(runDir)
      } catch (error) {
        const msg = `cannot scan sessions: ${errorMessageOf(error)}`
        if (flags.json) {
          process.stdout.write(`${JSON.stringify({ run_id: state.run_id, linked_session_id: state.session_id ?? null, orphans: [], error: msg }, null, 2)}\n`)
        } else {
          process.stderr.write(`bsim: ${msg}\n`)
        }
        return 2
      }
      const orphans = sessions.filter(entry => entry.id !== state.session_id)
      if (flags.json) {
        process.stdout.write(`${JSON.stringify({
          run_id: state.run_id,
          linked_session_id: state.session_id ?? null,
          count: orphans.length,
          orphans: orphans.map(entry => ({ id: entry.id, mtime: new Date(entry.mtimeMs).toISOString() })),
        }, null, 2)}\n`)
        return 0
      }
      if (orphans.length === 0) {
        process.stdout.write('no unlinked sessions in this workspace\n')
        return 0
      }
      for (const entry of orphans) {
        process.stdout.write(`${entry.id}  ${new Date(entry.mtimeMs).toISOString()}\n`)
      }
      process.stdout.write(`(${orphans.length} unlinked; the run links ${state.session_id ?? 'none'})\n`)
      return 0
    }
    if (flags.events) {
      const facts = traceFacts(runDir)
      if (!facts.state.session_id) {
        if (flags.json) {
          process.stdout.write(`${JSON.stringify({ session_id: null, events: [], error: 'no session linked' }, null, 2)}\n`)
        } else {
          process.stdout.write('no session linked; run bsim session <run> --id <sessionId>, then retry\n')
        }
        return 0
      }
      const emitEventsError = (msg: string): number => {
        if (flags.json) {
          process.stdout.write(`${JSON.stringify({ session_id: facts.state.session_id, events: [], error: msg }, null, 2)}\n`)
        } else {
          process.stderr.write(`bsim: ${msg}\n`)
        }
        return 2
      }
      if (facts.logError) {
        return emitEventsError(`session log unreadable: ${facts.logError}`)
      }
      if (!facts.lookup?.home) {
        return emitEventsError('DSH_HOME is unset; cannot resolve the session log')
      }
      if (!facts.lookup.log) {
        return emitEventsError(`session log not found under ${facts.lookup.sessions} for ${facts.state.session_id}`)
      }
      if (facts.cwdMismatch) {
        process.stderr.write(
          `bsim: WARNING: session ${facts.state.session_id} belongs to ${facts.summary?.cwd ?? '(unknown)'},`
          + ' not this run; the timeline below is NOT this run\'s\n',
        )
      }
      const tail = flags.tail === undefined ? 50 : Number(flags.tail)
      if (!Number.isInteger(tail) || tail <= 0) throw new Error('--tail must be a positive integer')
      const rows = traceEvents(runDir, { limit: tail })
      if (flags.json) {
        process.stdout.write(`${JSON.stringify({ session_id: facts.state.session_id, events: rows }, null, 2)}\n`)
      } else {
        if (rows.length === 0) process.stdout.write('no session log to replay\n')
        for (const row of rows) {
          // Full ISO instant: a symptom timeline can span midnight, and HH:MM:SS
          // alone is ambiguous when grepping across days.
          const when = row.time ? new Date(row.time).toISOString() : '--'
          process.stdout.write(`${when} ${row.type.padEnd(18)} ${row.detail}\n`)
        }
      }
    } else if (flags.write) {
      const written = writeTrace(runDir)
      if (flags.json) {
        process.stdout.write(`${JSON.stringify({ wrote: written }, null, 2)}\n`)
      } else {
        process.stdout.write(`wrote ${written}\n`)
      }
    } else if (flags.json) {
      process.stdout.write(`${JSON.stringify(traceFacts(runDir), null, 2)}\n`)
    } else {
      process.stdout.write(`${traceRun(runDir)}\n`)
    }
    return 0
  },
} satisfies CliCommand
