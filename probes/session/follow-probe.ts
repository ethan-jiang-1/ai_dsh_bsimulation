#!/usr/bin/env node
/**
 * Headless session/follow probe.
 *
 * Uses the DSH Gateway mux (`/api/remote.mux`, `session/follow`) through the
 * vendored `RemoteStreamMuxClient`, then sends one prompt over the Web RPC and
 * waits for the durable `turn/end` frame. No browser UI is opened.
 *
 * Usage:
 *   DSH_HOME="$PWD/runtime/harness-home" \
 *     node probes/session/follow-probe.ts --port 3110 --token <token> [--session <id>]
 *
 * Without --session it creates a workspace + lead session first.
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { errorMessage, formatScalar } from '../../checks/gates/lib.ts'
import { asText, isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { RemoteStreamMuxClient } from '../../vendor/dsh/packages/api/gateway/src/client/stream-client.ts'
import type { ConnectionWebSocket, ConnectionWebSocketEventMap } from '../../vendor/dsh/packages/client/connection/src/client/socket.ts'

/** The text operations this probe needs from the `ws` package (it ships no types). */
interface WsSocket {
  readonly readyState: number
  send(data: string): void
  close(code?: number, reason?: string): void
  on(event: string, listener: (payload: unknown) => void): void
  once(event: string, listener: (payload: unknown) => void): void
  off(event: string, listener: (payload: unknown) => void): void
}

type WsSocketConstructor = new (url: string, options?: { readonly headers?: Record<string, string> }) => WsSocket

/** Narrow an untrusted RPC/JSON value into a plain record. */
function recordOf(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

function flag(name: string, fallback: string | null): string | null {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback
}

const requireWs = createRequire(import.meta.url)
const WebSocketSocket = requireWs('ws') as WsSocketConstructor

const port = flag('--port', '3110')
const token = flag('--token', null)
const preset = flag('--preset', 'lead')
const provider = flag('--provider', null)
const model = flag('--model', null)
const reasoningEffort = flag('--reasoning-effort', null)
const existingSession = flag('--session', null)
const workspacePath = path.resolve(flag('--workspace', 'runs/l1-workspace') ?? 'runs/l1-workspace')
const prompt = flag('--prompt', 'This is an L1 smoke. Reply with exactly: BIZSIM-L1-OK. Do not read files, call tools, or ask questions.')
if (!token && !existingSession) {
  console.error('follow-probe: --token is required to create a session')
  process.exit(2)
}

const base = `http://127.0.0.1:${port}`
let cookie = ''
let rpcId = 0

/** True when the RPC envelope reports a successful result. */
function isRpcOk(value: unknown): value is { readonly ok: true; readonly value: unknown } {
  return isRecord(value) && value.ok === true
}

async function rpc(method: string, args: unknown): Promise<unknown> {
  const response = await fetch(`${base}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ type: 'client-request', rpcId: `fp-${++rpcId}`, method, payload: { args } }),
  })
  const text = await response.text()
  let payload: unknown
  try {
    payload = JSON.parse(text)
  } catch {
    throw new Error(`${method}: non-JSON ${response.status}: ${text.slice(0, 300)}`)
  }
  const result = recordOf(payload).result
  if (!isRpcOk(result)) throw new Error(`${method}: ${JSON.stringify(payload).slice(0, 800)}`)
  return result.value
}

if (token) {
  const auth = await fetch(`${base}/?token=${token}`, { redirect: 'manual' })
  cookie = [...auth.headers.getSetCookie()].map(entry => entry.split(';')[0]).join('; ')
  if (!cookie) throw new Error(`token exchange failed (status ${auth.status})`)
}

let sessionId: string | null = existingSession
if (!sessionId) {
  fs.mkdirSync(workspacePath, { recursive: true })
  const workspace = recordOf(await rpc('workspace/create', { request: { path: workspacePath } }))
  const workspaceId = recordOf(workspace.workspace).workspaceId ?? workspace.workspaceId
  const created = recordOf(await rpc('session/create', { request: { workspaceId, agentPreset: preset } }))
  const rawSessionId = created.id ?? created.sessionId
  if (typeof rawSessionId !== 'string') throw new Error('session/create returned no session id')
  sessionId = rawSessionId
}

class NodeSocket implements ConnectionWebSocket {
  private readonly ws: WsSocket
  private readonly handlers = new Map<unknown, (payload: unknown) => void>()

  constructor(url: string) {
    this.ws = new WebSocketSocket(url, { headers: { cookie } })
  }

  get readyState(): number { return this.ws.readyState }

  send(data: string): void { this.ws.send(data) }

  close(code?: number, reason?: string): void { this.ws.close(code, reason) }

  addEventListener<Event extends keyof ConnectionWebSocketEventMap>(
    type: Event,
    listener: (event: ConnectionWebSocketEventMap[Event]) => void,
    options?: { readonly once?: boolean },
  ): void {
    const wrapped = (payload: unknown): void => {
      listener((type === 'message' ? { data: asText(payload) } : {}) as ConnectionWebSocketEventMap[Event])
    }
    this.handlers.set(listener, wrapped)
    if (options?.once) this.ws.once(type, wrapped)
    else this.ws.on(type, wrapped)
  }

  removeEventListener<Event extends keyof ConnectionWebSocketEventMap>(
    type: Event,
    listener: (event: ConnectionWebSocketEventMap[Event]) => void,
  ): void {
    const wrapped = this.handlers.get(listener)
    if (wrapped) this.ws.off(type, wrapped)
  }
}

const client = new RemoteStreamMuxClient((socketPath: string) => new NodeSocket(`ws://127.0.0.1:${port}${socketPath}`))
client.start()
const abort = new AbortController()
const frames: AsyncGenerator = client.open('session/follow', {
  args: {
    request: {
      address: { kind: 'session', sessionId },
      activate: true,
      maxMessages: 200,
    },
  },
}, abort.signal)

const seen: string[] = []
const eventTypes: string[] = []
const progress = { snapshot: false, turnEnded: false }
let assistant = ''
const consume = (async () => {
  for await (const frame of frames) {
    const record = recordOf(frame)
    const type = formatScalar(record.type, 'unknown')
    seen.push(type)
    const payload = recordOf(record.event ?? record.data ?? frame)
    const eventType = formatScalar(payload.type ?? recordOf(payload.event).type, '')
    if (eventType) eventTypes.push(eventType)
    if (type === 'snapshot') progress.snapshot = true
    if (eventType === 'assistant/message') {
      const data = recordOf(payload.data)
      const rawContent = recordOf(data.message).content ?? data.content ?? recordOf(payload.message).content
      const content: unknown[] = []
      if (Array.isArray(rawContent)) for (const block of rawContent) content.push(block)
      assistant += content.map(block => formatScalar(recordOf(block).text, '')).join(' ')
    }
    if (eventType === 'turn/end' || eventType === 'turn/failed' || eventType === 'turn/aborted') {
      progress.turnEnded = true
      break
    }
  }
})().catch((error: unknown) => {
  console.error('follow stream error:', errorMessage(error))
})

const deadline = Date.now() + Number(flag('--timeout-ms', '120000'))
while (!progress.snapshot && Date.now() < deadline) await new Promise<void>((resolve) => { setTimeout(resolve, 200) })
if (!progress.snapshot) {
  console.error('follow-probe: no snapshot frame')
  abort.abort()
  await client.close().catch(() => {})
  process.exit(1)
}

if (provider && model) {
  await rpc('session/selectModel', {
    request: {
      sessionId,
      provider,
      model,
      ...(reasoningEffort ? { reasoningEffort } : {}),
    },
  })
  console.error(`follow-probe: model ${provider}/${model}`)
}

await rpc('session/prompt', {
  request: {
    requestId: `fp-prompt-${Date.now()}`,
    sessionId,
    mode: 'queue',
    content: [{ type: 'text', text: prompt ?? '' }],
  },
})
console.error(`follow-probe: prompt queued for ${sessionId}`)

while (!progress.turnEnded && Date.now() < deadline) await new Promise<void>((resolve) => { setTimeout(resolve, 500) })

console.log(JSON.stringify({
  sessionId,
  followed: true,
  snapshot: progress.snapshot,
  turnEnded: progress.turnEnded,
  frameTypes: [...new Set(seen)],
  eventTypes: [...new Set(eventTypes)],
  assistant: assistant.trim().slice(0, 500),
  note: 'headless session/follow; no browser UI',
}, null, 2))

abort.abort()
await client.close().catch(() => {})
await Promise.race([consume, new Promise<void>((resolve) => { setTimeout(resolve, 1000) })])
if (!progress.turnEnded) process.exit(1)
