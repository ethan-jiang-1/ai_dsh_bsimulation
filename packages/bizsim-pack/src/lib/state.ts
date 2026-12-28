import { deriveCompass } from './navigation.ts'
import { writeAtomic, writeTransaction, type TransactionEntry } from './write.ts'
import {
  assertAgentPackCompat,
  nowIso,
  readState,
  validateState,
  withLock,
  type MutateStateOptions,
  type RunState,
} from './state-core.ts'

export * from './state-core.ts'

/**
 * Commit one state mutation and the audit row it produces together.
 *
 * `advance` mutated and then appended (a failed append left a committed
 * transition); appending first left a PASS row for a transition that then failed.
 * Both are two writes where the contract says one, so this runs inside the same
 * lock and the same `writeTransaction` (BUG-780).
 */
export function mutateStateWithAudit(
  runDir: string,
  mutate: (draft: RunState) => void,
  options: MutateStateOptions & {
    /** A run-relative file whose full text must land in the same transaction. */
    readonly append?: AuditAppend | undefined
    /** Every append this commit carries, for a command with more than one ledger. */
    readonly appends?: readonly AuditAppend[] | undefined
    /** Whole documents (a mirror, a derived view) that must land with the state. */
    readonly entries?: readonly TransactionEntry[] | undefined
    /** The decision this append commits, so the compass renders the post-commit world. */
    readonly pending?: { readonly type?: string | undefined; readonly option?: string | undefined } | undefined
  } = {},
): RunState {
  return withLock(runDir, () => {
    const state = readState(runDir)
    assertAgentPackCompat(runDir, state, options)
    // A writer that decided on an earlier snapshot can refuse instead of
    // mutating or validating stale state after another writer committed.
    if (typeof options.expect === 'function' && !options.expect(state)) {
      throw new Error(options.staleMessage ?? `run state changed since it was read (revision ${state.revision}); reread and retry`)
    }
    const next = { ...state }
    mutate(next)
    next.updated_at = nowIso()
    next.revision = state.revision + 1
    validateState(next)
    const compass = deriveCompass(runDir, next, options.pending ?? null)
    const entries: TransactionEntry[] = [
      { file: 'state.json', text: `${JSON.stringify(next, null, 2)}\n` },
      { file: 'CURRENT.md', text: compass },
    ]
    const appends = [...(options.append ? [options.append] : []), ...(options.appends ?? [])]
    for (const append of appends) {
      entries.push({ file: append.file, text: append.text, append: true, ...(append.header ? { header: append.header } : {}) })
    }
    for (const entry of options.entries ?? []) entries.push({ file: entry.file, text: entry.text })
    // One file, one entry: a duplicate would rename the same target twice and
    // roll itself back, which is a caller bug, not a commit.
    const seen = new Set<string>()
    for (const entry of entries) {
      if (seen.has(entry.file)) throw new Error(`one commit cannot write ${entry.file} twice`)
      seen.add(entry.file)
    }
    writeTransaction(runDir, entries)
    return next
  })
}

export interface AuditAppend {
  /** The run-relative append-only file. */
  readonly file: string
  /** The row this commit adds. */
  readonly text: string
  /** The skeleton an absent file is created with, inside the same commit. */
  readonly header?: string | undefined
}

/** Mutate `state.json` under the run lock and refresh `CURRENT.md` transactionally. */
export function mutateState(runDir: string, mutate: (draft: RunState) => void, options: MutateStateOptions = {}): RunState {
  return mutateStateWithAudit(runDir, mutate, options)
}

/** Atomically refresh `CURRENT.md` inside `runDir`. */
export function writeCurrent(runDir: string, state: RunState = readState(runDir)): void {
  writeAtomic(runDir, 'CURRENT.md', deriveCompass(runDir, state))
}
