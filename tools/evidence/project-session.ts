#!/usr/bin/env node
/**
 * Project one recorded session log to the committed fixture shape DSH's
 * snapshot kit expects: a normalization fixed point.
 *
 *   tsx tools/evidence/project-session.ts --in <session.vN.jsonl> [--out <file>] [--drop type,...]
 *   tsx tools/evidence/project-session.ts --in <session.vN.jsonl> --check
 *
 * The chain is DSH's own, from the vendored `@deepseek-ai/dsh-session-snapshot`:
 * `scrubSessionSnapshot` (prompt and tool-schema bulk → `{{system}}`/`{{tools}}`,
 * body envelopes removed) → `tokenizeSessionFixtureCwd` → `redactSessionSnapshotIds`
 * (first-seen typed tokens such as `{{rpc:1}}` and `{{message:7}}`). `--drop`
 * removes event types that are side effects of plugins the replay composition
 * disables (for example `session-title-llm-request`); `llm-replay` reads only
 * Assistant settlements, so dropping them leaves replay untouched.
 *
 * The replay script is never rewritten: every `assistant/message` event's
 * `data`, with only `message.id` removed — so `data.stream` and
 * `message.source.replayState` included — must be byte-identical before and
 * after, or the tool exits non-zero without writing. `--check` only reports
 * whether the input already is a fixed point (the same rule
 * `tests/evidence/snapshot-manifests.spec.mjs` enforces on every committed
 * fixture).
 */
import fs from 'node:fs'
import { flag } from '../lib/cli-flags.ts'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const KIT = path.join(ROOT, 'vendor/dsh/packages/test-support/session-snapshot/lib/index.js')

/** One recorded session event; only the leaves this projection reads are named. */
interface SessionEvent {
  type: string
  data?: { message?: { id?: string } }
}

/** The vendored snapshot kit's three pure steps, as this tool uses them. */
interface SnapshotKit {
  scrubSessionSnapshot(raw: string): string
  tokenizeSessionFixtureCwd(raw: string): string
  redactSessionSnapshotIds(lines: string[]): string[]
}

function parseEvents(raw: string): SessionEvent[] {
  return raw.trimEnd().split('\n').map(line => JSON.parse(line) as SessionEvent)
}

/** An `assistant/message` event carries the replay script this tool must not rewrite. */
function isReplayEvent(event: SessionEvent): event is SessionEvent & { data: { message: { id?: string } } } {
  return event.type === 'assistant/message' && event.data?.message !== undefined
}

/**
 * What `llm-replay` serves: every `assistant/message` event's `data` with only
 * `message.id` removed. `llm-replay` expands the script from `data.stream`
 * (`test-support/llm-replay/src/index.ts`) and the reasoning signature lives in
 * `message.source.replayState`; `message.id` is the one leaf identity
 * redaction is allowed to tokenize (`{{message:N}}`). Anything else that
 * differs means the projection touched the replay script.
 */
function replayScript(events: SessionEvent[]): string[] {
  return events
    .filter(isReplayEvent)
    .map((event) => {
      const { id: _id, ...message } = event.data.message
      return JSON.stringify({ ...event.data, message })
    })
}

/**
 * The committed-fixture rule: what `scrubSessionSnapshot` and
 * `redactSessionSnapshotIds` leave behind, unchanged by a second pass. A
 * reasoning signature inside `replayState` is replay script, not an identity;
 * DSH's redaction leaves it, and so does this check.
 */
function fixedPointViolation(raw: string, kit: SnapshotKit): string | null {
  if (kit.scrubSessionSnapshot(raw) !== raw) return 'scrubSessionSnapshot is not idempotent'
  if (kit.redactSessionSnapshotIds([raw])[0] !== raw) return 'redactSessionSnapshotIds is not idempotent'
  return null
}

async function main(): Promise<void> {
  const input = flag(process.argv, '--in')
  if (!input) throw new Error('--in <session.vN.jsonl> is required')
  const inFile = path.resolve(ROOT, input)
  const outFile = path.resolve(ROOT, flag(process.argv, '--out', inFile))
  const drop = new Set(flag(process.argv, '--drop', '').split(',').filter(Boolean))
  const kit = (await import(KIT)) as SnapshotKit

  const raw = fs.readFileSync(inFile, 'utf8')
  if (process.argv.includes('--check')) {
    const violation = fixedPointViolation(raw, kit)
    if (violation) {
      process.stdout.write(`${input}: NOT a fixed point — ${violation}\n`)
      process.exit(1)
    }
    process.stdout.write(`${input}: fixed point\n`)
    return
  }

  const before = parseEvents(raw)
  const dropped = new Map<string, number>()
  const kept = before.filter((event) => {
    if (!drop.has(event.type)) return true
    dropped.set(event.type, (dropped.get(event.type) ?? 0) + 1)
    return false
  })
  const scriptBefore = replayScript(before)
  if (scriptBefore.length === 0) throw new Error('no assistant/message event: nothing for llm-replay to serve')

  const scrubbed = kit.scrubSessionSnapshot(kept.map(event => JSON.stringify(event)).join('\n'))
  const projected = kit.redactSessionSnapshotIds([kit.tokenizeSessionFixtureCwd(scrubbed)])[0]
  if (projected === undefined) throw new Error('the snapshot kit returned no projected log')
  const after = parseEvents(projected)
  const scriptAfter = replayScript(after)
  if (JSON.stringify(scriptBefore) !== JSON.stringify(scriptAfter)) {
    throw new Error('projection would rewrite an assistant/message replay script; refusing to write')
  }
  const violation = fixedPointViolation(projected, kit)
  if (violation) throw new Error(`projection did not reach a fixed point: ${violation}`)

  const output = projected.endsWith('\n') ? projected : `${projected}\n`
  fs.writeFileSync(outFile, output, 'utf8')
  for (const [type, count] of dropped) process.stdout.write(`dropped ${count} × ${type}\n`)
  process.stdout.write(`${input}: ${before.length} → ${after.length} events, ${raw.length} → ${output.length} bytes → ${path.relative(ROOT, outFile)}\n`)
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
