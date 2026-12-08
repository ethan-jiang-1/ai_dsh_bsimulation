#!/usr/bin/env node
/**
 * L1 model-turn probe: create a lead session, send one short prompt, wait for
 * the session log, and report the model-visible surface it can observe.
 *
 * It reads the product session reader (the same one the trace gate uses), so
 * the summary is about the log the host actually wrote, not a second parser.
 *
 * What it proves: a real turn ran with the requested preset, the log carries
 * the Lead preset/cwd, and the model used its tools. What it does not prove:
 * answer quality or business correctness.
 *
 * Usage:
 *   node probes/session/lead-turn-probe.ts --port 3104 --token <token> [--prompt "..."]
 */
import fs from 'node:fs'
import path from 'node:path'
import { formatScalar } from '../../checks/gates/lib.ts'
import {
  findSessionDir,
  readEvents,
  resolveSessionLog,
  summarizeSessionLog,
  type SessionEventRecord,
  type SessionSummary,
} from '../../packages/bizsim-pack/src/lib/session-log.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'

/** Narrow an untrusted RPC/JSON value into a plain record. */
function recordOf(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

/** The text blocks of a `message.content` payload, in order. */
function textBlocks(message: unknown): string[] {
  const content = recordOf(message).content
  if (!Array.isArray(content)) return []
  const out: string[] = []
  for (const block of content) out.push(formatScalar(recordOf(block).text, ''))
  return out
}

function flag(name: string, fallback: string | null): string | null {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback
}

const port = flag('--port', '3104')
const token = flag('--token', null)
const preset = flag('--preset', 'lead')
const workspacePath = path.resolve(flag('--workspace', 'runs/l1-workspace') ?? 'runs/l1-workspace')
const prompt = flag('--prompt', 'This is an L1 smoke. Reply with exactly: BIZSIM-L1-OK. Do not read files, call tools, or ask questions.')
  ?? 'This is an L1 smoke. Reply with exactly: BIZSIM-L1-OK. Do not read files, call tools, or ask questions.'
const timeoutMs = Number(flag('--timeout-ms', '90000'))
if (!token) {
  console.error('lead-turn-probe: missing --token')
  process.exit(2)
}
if (!process.env.DSH_HOME) {
  console.error('lead-turn-probe: DSH_HOME is required')
  process.exit(2)
}
fs.mkdirSync(workspacePath, { recursive: true })

const base = `http://127.0.0.1:${port}`
const auth = await fetch(`${base}/?token=${token}`, { redirect: 'manual' })
const cookie = [...auth.headers.getSetCookie()].map(entry => entry.split(';')[0]).join('; ')
if (!cookie) throw new Error(`token exchange failed (status ${auth.status})`)

let rpcId = 0
async function rpc(method: string, args: unknown): Promise<unknown> {
  const response = await fetch(`${base}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ type: 'client-request', rpcId: `lt-${++rpcId}`, method, payload: { args } }),
  })
  const text = await response.text()
  let body: unknown
  try { body = JSON.parse(text) } catch { throw new Error(`${method}: non-JSON ${response.status}: ${text.slice(0, 300)}`) }
  const result = recordOf(body).result
  if (!isRecord(result) || result.ok !== true) throw new Error(`${method}: ${JSON.stringify(body).slice(0, 800)}`)
  return result.value
}

const workspace = recordOf(await rpc('workspace/create', { request: { path: workspacePath } }))
const workspaceId = recordOf(workspace.workspace).workspaceId ?? workspace.workspaceId
const created = recordOf(await rpc('session/create', { request: { workspaceId, agentPreset: preset } }))
const rawSessionId = created.id ?? created.sessionId
if (typeof rawSessionId !== 'string') throw new Error('no session id')
const sessionId = rawSessionId
await rpc('session/prompt', { request: { requestId: `prompt-${Date.now()}`, sessionId, mode: 'queue', content: [{ type: 'text', text: prompt }] } })
console.error(`lead-turn-probe: prompt queued for ${sessionId}`)

const deadline = Date.now() + timeoutMs
let logPath: string | null = null
let summary: SessionSummary | null = null
let events: SessionEventRecord[] = []
while (Date.now() < deadline) {
  const dir = findSessionDir(sessionId)
  logPath = dir ? resolveSessionLog(dir) : null
  if (logPath) {
    try {
      events = readEvents(logPath)
      summary = summarizeSessionLog(logPath)
      if (events.some(event => /turn\/(end|failed|aborted)/.test(formatScalar(event.type, '')))) break
    } catch {
      // The log may be mid-write; retry.
    }
  }
  await new Promise<void>((resolve) => { setTimeout(resolve, 1000) })
}

if (!logPath || !summary) {
  console.error(`lead-turn-probe: no readable session log within ${timeoutMs}ms`)
  process.exit(1)
}

const types = [...new Set(events.map(event => formatScalar(event.type, 'unknown')))]
const tools: string[] = []
for (const event of events) {
  if (event.type !== 'request/header') continue
  const headerTools = recordOf(recordOf(event.data).header).tools
  if (!Array.isArray(headerTools)) continue
  for (const tool of headerTools) {
    const name = recordOf(tool).name
    if (typeof name === 'string') tools.push(name)
  }
}
const systemText = events
  .filter(event => event.type === 'system/message')
  .map(event => textBlocks(recordOf(event.data).message).join('\n'))
  .join('\n')

console.log(JSON.stringify({
  sessionId,
  logPath,
  cwd: summary.cwd,
  agentPreset: summary.agentPreset,
  eventCount: events.length,
  types,
  tools,
  systemHasBizSim: /BizSim|推演主编|商业推演/.test(systemText),
  assistantText: summary.lastAssistant.slice(0, 1200),
  counts: summary.counts,
  note: 'product session reader; assistantText is the last assistant message',
}, null, 2))
