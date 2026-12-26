import path from 'node:path'
import { simulationMethodOf, type RunState, type SimulationState } from '../../src/lib/state.ts'

/** Declaration for one CLI flag schema entry read by `parseCommand` and `validateFlags`. */
export interface CliFlagSpec {
  readonly type: string
  /** A free-form literal (for example feedback --text) may begin with `--`. */
  readonly allowFlagLike?: boolean | undefined
  readonly role?: string | undefined
  readonly missingMessage?: string | undefined
  readonly message?: string | undefined
  readonly allowNumber?: boolean | undefined
}

/** Input payload delivered to one `CliCommand.run` handler. */
export interface CliRunInput {
  positional: string[]
  flags: Record<string, string | boolean | undefined>
}

interface CliCommandBase {
  readonly usage: string
  readonly destructive?: boolean | undefined
  readonly positionalMax?: number | undefined
  readonly flags?: Readonly<Record<string, CliFlagSpec>> | undefined
}

/** A command either handles itself or owns a subcommand table (a group may do both). */
export type CliCommand =
  | (CliCommandBase & {
    readonly run: (args: CliRunInput) => number | Promise<number>
    readonly subcommands?: Readonly<Record<string, CliCommand>> | undefined
  })
  | (CliCommandBase & {
    readonly subcommands: Readonly<Record<string, CliCommand>>
    readonly run?: undefined
  })

/** Result returned by `parseCommand`. */
export interface ParsedCommand {
  readonly positional: string[]
  readonly flags: Record<string, string | boolean | undefined>
}

/** Concise CLI run status snapshot formatted by `statusOf`. */
export interface CliStatusSummary {
  readonly run_id: string
  readonly run_type: string
  readonly language: string
  readonly simulation: SimulationState
  readonly phase: string
  readonly status: string
  readonly run_schema_version: number | null
  readonly agent_pack: RunState['agent_pack'] | null
  readonly pack_accept: RunState['pack_accept'] | null
  readonly iteration: number
  readonly revision: number
  readonly active_decision: string | null
  readonly active_candidate: string | null
  readonly session_id: string | null
}

function allowedList(schema: Readonly<Record<string, CliFlagSpec>>): string {
  return Object.entries(schema)
    .filter(([, spec]) => spec.type !== 'removed')
    .map(([key]) => `--${key}`)
    .join(', ') || 'none'
}

function unknownFlagsError(unknown: readonly string[], schema: Readonly<Record<string, CliFlagSpec>>): Error {
  return new Error(`unknown flag(s): ${unknown.map(key => `--${key}`).join(', ')}; allowed: ${allowedList(schema)}`)
}

function missingValueError(key: string, spec: CliFlagSpec): Error {
  return new Error(spec.missingMessage ?? `missing --${key} <value>`)
}

/**
 * Parse command argv (after the command/subcommand name) against its declared
 * flag schema. Every registered command owns its boolean, valued, and removed
 * flags here — no global boolean list can drift from a command definition.
 */
export function parseCommand(argv: readonly string[], schema: Readonly<Record<string, CliFlagSpec>> = {}): ParsedCommand {
  const positional: string[] = []
  const flags: Record<string, string | boolean | undefined> = {}
  let endOfFlags = false
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === undefined) continue
    if (endOfFlags || !arg.startsWith('--')) {
      positional.push(arg)
      continue
    }
    if (arg === '--') {
      endOfFlags = true
      continue
    }
    const rawFlag = arg.slice(2)
    const eqIdx = rawFlag.indexOf('=')
    const key = eqIdx >= 0 ? rawFlag.slice(0, eqIdx) : rawFlag
    const inlineVal = eqIdx >= 0 ? rawFlag.slice(eqIdx + 1) : undefined
    if (!Object.hasOwn(schema, key)) {
      throw unknownFlagsError([key], schema)
    }
    const spec = schema[key]
    if (!spec) continue
    if (spec.type === 'removed') {
      throw new Error(spec.message ?? `removed flag: --${key}`)
    }
    if (spec.type === 'boolean') {
      if (inlineVal !== undefined) throw new Error(`boolean flag --${key} does not accept a value`)
      flags[key] = true
      continue
    }
    if (Object.hasOwn(flags, key)) {
      throw new Error(`duplicate flag: --${key}`)
    }
    if (inlineVal !== undefined) {
      if (inlineVal.trim() === '') throw missingValueError(key, spec)
      flags[key] = inlineVal
      continue
    }
    const next = argv[i + 1]
    const looksLikeFlag = next !== undefined && next.startsWith('--')
    const nextRawKey = next !== undefined && next.startsWith('--') ? next.slice(2) : ''
    const nextEq = nextRawKey.indexOf('=')
    const nextKey = nextEq >= 0 ? nextRawKey.slice(0, nextEq) : nextRawKey
    const knownFlag = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, nextKey)
    const literalValue = looksLikeFlag && spec.allowFlagLike === true && !knownFlag
    if (next === undefined || next.trim() === '' || (looksLikeFlag && !literalValue)) {
      throw missingValueError(key, spec)
    }
    flags[key] = next
    i += 1
  }
  return { positional, flags }
}

/**
 * Validate a flags object against the command's declared schema. Enforces the
 * same contract for direct `command.run({ positional, flags })` callers.
 */
export function validateFlags(
  flags: Readonly<Record<string, unknown>> = {},
  schema: Readonly<Record<string, CliFlagSpec>> = {},
): Readonly<Record<string, unknown>> {
  const unknown = Object.keys(flags).filter(key => !Object.hasOwn(schema, key))
  if (unknown.length > 0) throw unknownFlagsError(unknown, schema)
  for (const [key, value] of Object.entries(flags)) {
    if (value === undefined) continue
    const spec = schema[key]
    if (!spec) continue
    if (spec.type === 'removed') throw new Error(spec.message ?? `removed flag: --${key}`)
    if (spec.type === 'boolean') {
      if (typeof value !== 'boolean') throw new Error(`--${key} takes no value`)
      continue
    }
    if (typeof value === 'boolean') throw missingValueError(key, spec)
    if (typeof value === 'number') {
      if (!spec.allowNumber) throw missingValueError(key, spec)
      continue
    }
    if (typeof value !== 'string' || value.trim() === '') {
      throw missingValueError(key, spec)
    }
  }
  return flags
}

/**
 * Reject a positional argument the command does not take. A misplaced target
 * (for example `bsim clean <home>`) must be an error: dropping it would let the
 * command act on its ambient default instead of the path the caller named.
 */
export function assertPositionalLimit(commandName: string, positional: string[], max: number): string[] {
  const taken = positional.length - 1
  if (Number.isInteger(max) && taken > max) {
    const extra = positional.slice(1 + max)
    throw new Error(
      `unexpected argument for bsim ${commandName}: ${extra.join(' ')}`
      + (max === 0 ? ' (the command takes no positional argument)' : ` (takes ${max})`),
    )
  }
  return positional
}

/** Resolve a required run-directory positional argument or throw when missing. */
export function requireDir(arg: string | undefined): string {
  if (!arg) throw new Error('missing run directory')
  return path.resolve(arg)
}

/** A flag that must carry a non-empty string value. */
export function requireText(flags: Readonly<Record<string, unknown>>, name: string, missingMessage?: string): string {
  const value = flags[name]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(missingMessage ?? `missing --${name} <value>`)
  }
  return value
}

/** Read an optional non-empty string flag, returning `fallback` when omitted. */
export function optionalText(flags: Readonly<Record<string, unknown>>, name: string): string | undefined
/** Read an optional non-empty string flag, returning `fallback` when omitted. */
export function optionalText<T>(flags: Readonly<Record<string, unknown>>, name: string, fallback: T): string | T
/** Read an optional non-empty string flag, returning `fallback` when omitted. */
export function optionalText(flags: Readonly<Record<string, unknown>>, name: string, fallback?: unknown): unknown {
  const value = flags[name]
  if (value === undefined) return fallback
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`missing --${name} <value>`)
  }
  return value
}

/**
 * Emit a coded CLI failure as JSON (exit code 2) when `--json` is enabled,
 * or throw the joined error message for default human stderr formatting.
 */
export function emitCliJsonFailure(code: string, errors: readonly string[], asJson: boolean): 2 {
  if (asJson) {
    process.stdout.write(`${JSON.stringify({ ok: false, code, errors }, null, 2)}\n`)
    return 2
  }
  throw new Error(errors.join('; '))
}

/** Project one `RunState` into the stable public CLI status JSON payload. */
export function statusOf(state: RunState): CliStatusSummary {
  return {
    run_id: state.run_id,
    run_type: state.run_type,
    language: state.language ?? 'zh',
    simulation: simulationMethodOf(state),
    phase: state.phase,
    status: state.status,
    run_schema_version: state.run_schema_version ?? null,
    agent_pack: state.agent_pack ?? null,
    pack_accept: state.pack_accept ?? null,
    iteration: state.iteration,
    revision: state.revision,
    active_decision: state.active_decision,
    active_candidate: state.active_candidate,
    session_id: state.session_id,
  }
}
