#!/usr/bin/env node
/**
 * Read-only programmatic snapshot of DSH 0.2.2 `@deepseek-ai/dsh-experimental-inspector`
 * runtime topology (`DSHInspector.getSources` + `DSHInspector.getCordisTree`).
 *
 * Surface: show (`probes/e2e/`). Connects via DSH Web authenticated bootstrap
 * (`/api/experimental-inspector/bootstrap` + WS `/inspector/devtools/cdp`) or
 * direct inspector endpoint (`http://127.0.0.1:<port>/json/list`).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import WebSocket from 'ws'
import { errorMessage, formatScalar, repoRoot } from '../../checks/gates/lib.ts'
import { parseGuiState } from '../../tools/dev/lib/dev-instance.ts'
import { redactIncidentText, redactIncidentValue } from '../analyze/dev-incident.ts'
import { parseSetCookies, rawText, readNumber, readRecord, readTextOrNull, type JsonRecord } from './shared.ts'

/** A realm's connection state as the inspector reports it. */
export interface InspectionConnection {
  state?: string | undefined
  reason?: string | undefined
  [key: string]: unknown
}

/** One inspector realm (host or client) after summarization. */
export interface InspectionRealmSummary {
  sourceId: string | null
  kind: string | null
  label: string | null
  connection: InspectionConnection
  revision: number
  truncated: boolean
  contextCount: number
  fiberCount: number
  maxDepth: number
}

/** A consumer-neutral `CordisRuntimeTree` summary. */
export interface InspectionSummary {
  schemaVersion: number | null
  host: InspectionRealmSummary | null
  clientCount: number
  connectedClientCount: number
  disconnectedClients: InspectionRealmSummary[]
  anyTruncated: boolean
  clients: InspectionRealmSummary[]
}

/** One CDP network event captured while `Network.enable` was active. */
export interface InspectionNetworkEvent {
  method: string
  params: unknown
}

/** The optional network capture block. */
export interface InspectionNetwork {
  enabled: boolean
  count: number
  failedCount: number
  events: InspectionNetworkEvent[]
}

/** The inspector snapshot this probe prints and writes. */
export interface InspectionSnapshot {
  ok: boolean
  mode: string
  endpoint: string
  collectedAt: string
  bootstrap: unknown
  sources: unknown[]
  summary: InspectionSummary | null
  network?: InspectionNetwork | undefined
  tree?: unknown
}

/** Options for `fetchInspectorSnapshot`. */
export interface InspectionOptions {
  inspectorUrl?: string | undefined
  inspectorPort?: number | undefined
  url?: string | undefined
  stateFile?: string | undefined
  timeoutMs?: number | undefined
  full?: boolean | undefined
  withNetwork?: boolean | undefined
  networkSettleMs?: number | undefined
}

/** One resolved inspector endpoint plus the auth headers it needs. */
interface InspectorConnectionInfo {
  mode: string
  endpoint: string
  bootstrap: unknown
  wsUrl: string
  headers: Record<string, string>
}

/** Options for one CDP session request pair. */
interface CdpSessionOptions {
  headers?: Record<string, string> | undefined
  timeoutMs?: number | undefined
  withNetwork?: boolean | undefined
  networkSettleMs?: number | undefined
}

/** The facts one CDP session collects. */
interface CdpSessionResult {
  sources: unknown[]
  tree: unknown
  network?: InspectionNetwork | undefined
}

/** CLI options parsed from `process.argv`. */
export interface InspectorCliOptions {
  json: boolean
  strict: boolean
  full: boolean
  withNetwork: boolean
  help: boolean
  inspectorPort: number
  inspectorUrl: string
  url: string
  fromGuiState: boolean
  out: string
  timeoutMs: number
}

function countTreeNodes(root: unknown): { contextCount: number; fiberCount: number; maxDepth: number } {
  let contextCount = 0
  let fiberCount = 0
  let maxDepth = 0
  const walk = (node: unknown, depth: number): void => {
    const record = readRecord(node)
    if (!record) return
    if (depth > maxDepth) maxDepth = depth
    if (record.kind === 'context') contextCount += 1
    else if (record.kind === 'fiber') fiberCount += 1
    const children = record.children
    if (Array.isArray(children)) {
      for (const child of children) walk(child, depth + 1)
    }
  }
  walk(root, 0)
  return { contextCount, fiberCount, maxDepth }
}

function readConnection(value: unknown): InspectionConnection {
  const record = readRecord(value)
  if (!record) return { state: 'unknown' }
  const connection = { ...record } as InspectionConnection
  if (typeof record.state !== 'string') connection.state = 'unknown'
  return connection
}

function summarizeRealm(realm: unknown): InspectionRealmSummary | null {
  const record = readRecord(realm)
  if (!record) return null
  const source = readRecord(record.source) ?? {}
  const counts = countTreeNodes(record.root)
  return {
    sourceId: readTextOrNull(source.sourceId),
    kind: readTextOrNull(source.kind),
    label: readTextOrNull(source.label),
    connection: readConnection(record.connection),
    revision: readNumber(record.revision, 0),
    truncated: record.truncated === true,
    ...counts,
  }
}

/**
 * Summarize a consumer-neutral DSH `CordisRuntimeTree` (`schemaVersion: 0`) into
 * realm connection states, revisions, truncation flags, and context/fiber counts.
 */
export function summarizeCordisTree(tree: unknown): InspectionSummary {
  const record = readRecord(tree)
  if (!record) {
    throw new Error('inspector tree must be an object')
  }
  const host = summarizeRealm(record.host)
  const clients = Array.isArray(record.clients)
    ? record.clients.map(summarizeRealm).filter((realm): realm is InspectionRealmSummary => realm !== null)
    : []
  const connectedClientCount = clients.filter(realm => realm.connection.state === 'connected').length
  const disconnectedClients = clients.filter(realm => realm.connection.state === 'disconnected')
  const anyTruncated = host?.truncated === true || clients.some(realm => realm.truncated)
  return {
    schemaVersion: typeof record.schemaVersion === 'number' ? record.schemaVersion : null,
    host,
    clientCount: clients.length,
    connectedClientCount,
    disconnectedClients,
    anyTruncated,
    clients,
  }
}

function cdpSessionQuery(wsUrl: string, {
  headers = {},
  timeoutMs = 10000,
  withNetwork = false,
  networkSettleMs = 150,
}: CdpSessionOptions = {}): Promise<CdpSessionResult> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl, Object.keys(headers).length ? { headers } : undefined)
    const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>()
    const networkEvents: InspectionNetworkEvent[] = []
    let nextId = 0
    let settled = false

    const fail = (error: Error): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      for (const entry of pending.values()) entry.reject(error)
      pending.clear()
      try { ws.close() } catch { /* ignore */ }
      reject(error)
    }

    const timer = setTimeout(() =>{  fail(new Error(`Inspector CDP request timed out after ${timeoutMs}ms`)) }, timeoutMs)
    timer.unref()

    const call = (method: string, params: Record<string, unknown> = {}): Promise<unknown> => new Promise((res, rej) => {
      const id = ++nextId
      pending.set(id, { resolve: res, reject: rej })
      ws.send(JSON.stringify({ id, method, params }))
    })

    const openSession = async (): Promise<void> => {
      let network: InspectionNetwork | null = null
      if (withNetwork) {
        try {
          await call('Network.enable')
          if (networkSettleMs > 0) await new Promise(done => setTimeout(done, networkSettleMs))
        } catch {
          /* Network domain optional on older endpoints */
        }
      }
      const [sourcesRes, treeRes] = await Promise.all([
        call('DSHInspector.getSources'),
        call('DSHInspector.getCordisTree'),
      ])
      if (withNetwork) {
        try { await call('Network.disable') } catch { /* best effort */ }
        const failed = networkEvents.filter(event => event.method === 'Network.loadingFailed'
          || (event.method === 'Network.responseReceived'
            && readNumber(readRecord(readRecord(event.params)?.response)?.status, 200) >= 400))
        network = {
          enabled: true,
          count: networkEvents.length,
          failedCount: failed.length,
          events: networkEvents,
        }
      }
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { ws.close() } catch { /* ignore */ }
      const sources = readRecord(sourcesRes)?.sources
      resolve({
        sources: Array.isArray(sources) ? sources : [],
        tree: readRecord(treeRes)?.tree ?? null,
        ...(network ? { network } : {}),
      })
    }

    ws.on('message', (raw) => {
      let message: JsonRecord | null
      try {
        message = readRecord(JSON.parse(rawText(raw)))
      } catch {
        return
      }
      if (!message) return
      const id = typeof message.id === 'number' ? message.id : null
      if (id === null) {
        const method = message.method
        if (withNetwork && typeof method === 'string' && method.startsWith('Network.') && networkEvents.length < 50) {
          networkEvents.push({ method, params: message.params ?? null })
        }
        return
      }
      const entry = pending.get(id)
      if (!entry) return
      pending.delete(id)
      const error = readRecord(message.error)
      if (error) {
        entry.reject(new Error(`CDP ${typeof error.message === 'string' ? error.message : 'error'} (${typeof error.code === 'number' ? error.code : 'unknown'})`))
      } else {
        entry.resolve(message.result)
      }
    })

    ws.once('error', (error: Error) => { fail(error) })
    ws.once('close', (code: number) => {
      if (!settled) fail(new Error(`Inspector CDP WebSocket closed early (code=${code})`))
    })
    ws.once('open', () => {
      openSession().catch((error: unknown) => { fail(error instanceof Error ? error : new Error(formatScalar(error))) })
    })
  })
}

async function resolveDshWebInspectorConnection(webUrl: string, timeoutMs: number): Promise<InspectorConnectionInfo> {
  const target = new URL(webUrl)
  const origin = `${target.protocol}//${target.host}`
  let cookie = ''
  if (target.searchParams.has('token')) {
    const authRes = await fetch(target.toString(), {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    })
    cookie = parseSetCookies(authRes)
    if (!authRes.ok && authRes.status !== 302 && authRes.status !== 303 && authRes.status !== 307) {
      throw new Error(`DSH Web auth exchange failed (${authRes.status}) at ${redactIncidentText(origin)}`)
    }
  }
  const headers: Record<string, string> = cookie ? { cookie } : {}
  const bootRes = await fetch(`${origin}/api/experimental-inspector/bootstrap`, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!bootRes.ok) {
    throw new Error(
      `experimental-inspector bootstrap unavailable at ${origin} (HTTP ${bootRes.status}); start dev GUI with tools/dev/gui.sh --inspector`,
    )
  }
  const bootstrap: unknown = await bootRes.json().catch(() => null)
  const wsProto = target.protocol === 'https:' ? 'wss:' : 'ws:'
  return {
    mode: 'dsh-web-cdp',
    endpoint: redactIncidentText(origin),
    bootstrap,
    wsUrl: `${wsProto}//${target.host}/inspector/devtools/cdp`,
    headers,
  }
}

async function resolveDirectInspectorConnection(inspectorUrl: string, timeoutMs: number): Promise<InspectorConnectionInfo> {
  const base = inspectorUrl.replace(/\/+$/, '')
  const res = await fetch(`${base}/json/list`, {
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) {
    throw new Error(
      `Inspector endpoint ${base}/json/list returned HTTP ${res.status}; ensure gui.sh --inspector is running`,
    )
  }
  const parsed: unknown = await res.json()
  const targets: unknown[] = Array.isArray(parsed) ? parsed as unknown[] : []
  const hit = targets.find((item: unknown) => typeof readRecord(item)?.webSocketDebuggerUrl === 'string')
  const wsUrl = readRecord(hit)?.webSocketDebuggerUrl
  if (typeof wsUrl !== 'string') {
    throw new Error(`No CDP target found at ${base}/json/list`)
  }
  return {
    mode: 'inspector-direct',
    endpoint: redactIncidentText(base),
    bootstrap: null,
    wsUrl,
    headers: {},
  }
}

/**
 * Fetch and redact one live DSH 0.2.2 Inspector snapshot (`sources` + `CordisRuntimeTree`).
 */
export async function fetchInspectorSnapshot({
  inspectorUrl = '',
  inspectorPort = 9230,
  url = '',
  stateFile = '',
  timeoutMs = 10000,
  full = false,
  withNetwork = false,
  networkSettleMs = 150,
}: InspectionOptions = {}): Promise<InspectionSnapshot> {
  let webUrl = url
  if (!inspectorUrl && !webUrl && stateFile) {
    const state = parseGuiState(stateFile)
    if (state?.GUI_URL) webUrl = state.GUI_URL
  }

  const conn = inspectorUrl
    ? await resolveDirectInspectorConnection(inspectorUrl, timeoutMs)
    : webUrl
      ? await resolveDshWebInspectorConnection(webUrl, timeoutMs)
      : await resolveDirectInspectorConnection(`http://127.0.0.1:${inspectorPort}`, timeoutMs)

  const { sources, tree, network } = await cdpSessionQuery(conn.wsUrl, {
    headers: conn.headers,
    timeoutMs,
    withNetwork,
    networkSettleMs,
  })
  const summary = tree ? summarizeCordisTree(tree) : null
  const payload: InspectionSnapshot = {
    ok: summary?.host?.connection.state === 'connected',
    mode: conn.mode,
    endpoint: conn.endpoint,
    collectedAt: new Date().toISOString(),
    bootstrap: conn.bootstrap ? redactIncidentValue(conn.bootstrap) : null,
    sources: redactIncidentValue(sources) as unknown[],
    summary: summary ? redactIncidentValue(summary) as InspectionSummary : null,
    ...(network ? { network: redactIncidentValue(network) as InspectionNetwork } : {}),
    ...(full && tree ? { tree: redactIncidentValue(tree) } : {}),
  }
  return payload
}

export function formatInspectorSummary(snapshot: InspectionSnapshot): string {
  const lines: string[] = []
  lines.push(`DSH Inspector Snapshot (${snapshot.collectedAt}) [${snapshot.mode}]`)
  lines.push(`Endpoint: ${snapshot.endpoint}`)
  const s = snapshot.summary
  if (!s) {
    lines.push('Cordis tree: unavailable')
    return `${lines.join('\n')}\n`
  }
  const h = s.host
  lines.push(
    `Host: ${h ? `${h.sourceId ?? 'null'} state=${h.connection.state ?? 'null'} rev=${h.revision} fibers=${h.fiberCount} contexts=${h.contextCount} truncated=${h.truncated}` : 'missing'}`,
  )
  lines.push(`Clients: total=${s.clientCount} connected=${s.connectedClientCount} disconnected=${s.disconnectedClients.length}`)
  for (const c of s.clients) {
    lines.push(
      `  - ${c.sourceId ?? 'null'} (${c.label ?? 'null'}) state=${c.connection.state ?? 'null'}${c.connection.reason ? ` (${c.connection.reason})` : ''} rev=${c.revision} fibers=${c.fiberCount}`,
    )
  }
  return `${lines.join('\n')}\n`
}

export function parseCliArgs(argv: string[]): InspectorCliOptions {
  const args = argv[0] === '--' ? argv.slice(1) : [...argv]
  const opts: InspectorCliOptions = {
    json: false,
    strict: false,
    full: false,
    withNetwork: false,
    help: false,
    inspectorPort: 9230,
    inspectorUrl: '',
    url: '',
    fromGuiState: false,
    out: '',
    timeoutMs: 10000,
  }
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i]
    if (a === '--json') opts.json = true
    else if (a === '--strict') opts.strict = true
    else if (a === '--full') opts.full = true
    else if (a === '--with-network') opts.withNetwork = true
    else if (a === '--from-gui-state') opts.fromGuiState = true
    else if (a === '-h' || a === '--help') opts.help = true
    else if (a === '--inspector-port' || a === '--inspector-url' || a === '--url' || a === '--out' || a === '--timeout-ms') {
      const val = args[i + 1]
      if (!val || val.startsWith('-')) throw new Error(`missing value for ${a}`)
      i += 1
      if (a === '--inspector-url') opts.inspectorUrl = val
      else if (a === '--url') opts.url = val
      else if (a === '--out') opts.out = val
      else if (a === '--inspector-port') {
        const n = Number(val)
        if (!Number.isInteger(n) || n <= 0 || n > 65535) throw new Error(`invalid --inspector-port: ${val}`)
        opts.inspectorPort = n
      } else {
        // The outer condition leaves only --timeout-ms here.
        const n = Number(val)
        if (!Number.isFinite(n) || n <= 0) throw new Error(`invalid --timeout-ms: ${val}`)
        opts.timeoutMs = n
      }
    } else {
      throw new Error(`unknown option: ${a}`)
    }
  }
  return opts
}

async function main(): Promise<void> {
  let opts: InspectorCliOptions
  try {
    opts = parseCliArgs(process.argv.slice(2))
  } catch (err) {
    process.stderr.write(`probe:inspector: ${errorMessage(err)}\n`)
    process.exitCode = 2
    return
  }
  if (opts.help) {
    process.stdout.write(
      'Usage: pnpm probe:inspector -- [--url <dsh-token-url> | --from-gui-state | --inspector-url <url> | --inspector-port <port>] [--json] [--strict] [--full] [--with-network] [--out <file>]\n',
    )
    return
  }
  const root = repoRoot()
  const stateFile = opts.fromGuiState || (!opts.url && !opts.inspectorUrl)
    ? path.join(root, 'runtime/gui.state')
    : ''
  const snapshot = await fetchInspectorSnapshot({
    inspectorUrl: opts.inspectorUrl,
    inspectorPort: opts.inspectorPort,
    url: opts.url,
    stateFile: fs.existsSync(stateFile) ? stateFile : '',
    timeoutMs: opts.timeoutMs,
    full: opts.full,
    withNetwork: opts.withNetwork,
  })
  if (opts.out) {
    const outPath = path.resolve(opts.out)
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    fs.writeFileSync(outPath, `${JSON.stringify(snapshot, null, 2)}\n`)
  }
  process.stdout.write(opts.json ? `${JSON.stringify(snapshot, null, 2)}\n` : formatInspectorSummary(snapshot))
  const summary = snapshot.summary
  if (opts.strict && (!snapshot.ok || (summary?.disconnectedClients.length ?? 0) > 0 || summary?.anyTruncated === true)) {
    process.exitCode = 1
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch((err: unknown) => {
    process.stderr.write(`probe:inspector: ${errorMessage(err)}\n`)
    process.exitCode = 1
  })
}
