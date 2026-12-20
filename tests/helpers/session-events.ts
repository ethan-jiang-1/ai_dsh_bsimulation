import fs from 'node:fs'
import path from 'node:path'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'

/** One DSH v4 session-log record (one JSONL line). */
export type SessionEventRecord = Record<string, unknown>

/** The v4 `session` header fields the authored snapshots carry. */
export interface SessionHeaderInput {
  id: string
  cwd: string
  agentPreset?: string
  parentSession?: string
  origin?: string
  delegationDepth?: number
}

/** Build the v4 `session` header in the shape the authored snapshots carry. */
export function sessionHeader(input: SessionHeaderInput): SessionEventRecord {
  return {
    type: 'session',
    version: 4,
    id: input.id,
    createdAt: 1794567000000,
    cwd: input.cwd,
    isSeeded: false,
    delegationDepth: input.delegationDepth ?? (input.origin === 'subagent' ? 1 : 0),
    agentPreset: input.agentPreset ?? 'lead',
    ...(input.origin === undefined ? {} : { origin: input.origin }),
    ...(input.parentSession === undefined ? {} : { parentSession: input.parentSession }),
  }
}

/** One v4 `tool/call` event to build. */
export interface ToolCallInput {
  name: string
  /** Structured arguments; the builder serializes them into the JSON string DSH v4 writes. */
  args: Record<string, unknown>
  callId?: string
  turn?: number
  step?: number
}

/**
 * Build a DSH v4 `tool/call` event whose `data.arguments` is a JSON string.
 *
 * BUG-844: tests that wrote `arguments` as an object exercised a shape the
 * producer never sends, so the PEV tamper check looked green while blind.
 */
export function toolCallEvent(input: ToolCallInput): SessionEventRecord {
  return {
    type: 'tool/call',
    data: {
      turn: input.turn ?? 1,
      step: input.step ?? 1,
      callId: input.callId ?? 'call-1',
      name: input.name,
      arguments: JSON.stringify(input.args),
    },
  }
}

/** Write v4 session records to a JSONL file; read the file back before feeding a gate. */
export function writeSessionEvents(file: string, events: readonly SessionEventRecord[]): void {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
}

/** Read a session JSONL file the way the gates see it. */
export function readSessionEvents(file: string): SessionEventRecord[] {
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => JSON.parse(line) as SessionEventRecord)
}

/**
 * Shape errors for `tool/call` records whose `data.arguments` is not the
 * producer's JSON-string form (missing, object, array, or invalid JSON).
 */
export function producerShapeErrors(events: readonly SessionEventRecord[]): string[] {
  const errors: string[] = []
  for (const [index, event] of events.entries()) {
    if (event.type !== 'tool/call') continue
    const data = event.data
    if (!isRecord(data)) {
      errors.push(`line ${index + 1}: tool/call has no data object`)
      continue
    }
    const args = data.arguments
    if (typeof args !== 'string') {
      errors.push(`line ${index + 1}: tool/call data.arguments must be a JSON string (got ${typeof args})`)
      continue
    }
    try {
      const parsed: unknown = JSON.parse(args)
      if (!isRecord(parsed)) errors.push(`line ${index + 1}: tool/call data.arguments must be a JSON object string`)
    } catch {
      errors.push(`line ${index + 1}: tool/call data.arguments is not valid JSON`)
    }
  }
  return errors
}
