import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import {
  assertPersistedSessionVersion,
  captureExpectedWorkspaceSnapshot,
  captureWorkspaceSnapshot,
  latestPersistedSessionPaths,
} from '../../vendor/dsh/packages/test-support/session-snapshot/lib/index.js'
import { at } from './paths.ts'

/** One text block inside a session event's content. */
export interface SessionEventBlock {
  type?: string
  text?: string
  [key: string]: unknown
}

/** The dynamic payload the replay driver reads out of a session event. */
export interface SessionEventData {
  inserted?: Array<{ content?: SessionEventBlock[] }>
  content?: SessionEventBlock[]
  message?: { content?: SessionEventBlock[] }
  childId?: string
  header?: { tools?: Array<{ name?: string }> }
  name?: string
  arguments?: unknown
  reason?: { kind?: string }
  [key: string]: unknown
}

/** One JSONL session event: a small envelope plus a dynamic payload. */
export interface SessionEvent {
  type?: string
  data?: SessionEventData
  agentPreset?: string
  cwd?: string
  version?: string
  [key: string]: unknown
}

/** One seeded workspace file. */
export interface ReplaySeed {
  src: string
  dest: string
}

/** A mock `llm-deepseek` endpoint the turn should hit. */
export interface MockLlmOptions {
  baseURL: string
  apiKey: string
  retryPolicy?: {
    mode?: string
    maxRetries?: number
    backoff?: { initialDelayMs?: number; maxDelayMs?: number; jitterRatio?: number }
  }
}

/** What the prompt-sent hook receives once the turn is queued. */
export interface PromptSentContext {
  base: string
  cookie: string
  rpc: (method: string, args: unknown) => Promise<unknown>
  sessionId: string
  workspaceId: unknown
  home: string
  workspace: string
}

export interface BootAndReplayOptions {
  fixture?: string | null
  mountReplay?: boolean
  childFiles?: string[]
  paceMs?: number | undefined
  waitForChildren?: boolean
  overrideFile?: string | null
  promptOverride?: string | null
  onPromptSent?: ((context: PromptSentContext) => Promise<void> | void) | null
  mockLlm?: MockLlmOptions | null
  seed?: ReplaySeed[]
  agentPreset?: string
}

/** The surface facts one replayed turn exposes to the evidence suites. */
export interface ReplayResult {
  answer: string
  agentPreset: string | undefined
  catalogText: string
  childLogs: Array<{ childId: string; logPath: string | null; events: SessionEvent[]; settled: boolean }>
  cwd: string | undefined
  events: SessionEvent[]
  initialWorkspace: unknown
  latestLogs: unknown[]
  logPath: string
  logText: string
  persistedVersion: unknown
  prompt: string
  sessionId: string
  systemText: string
  toolCalls: Array<{ name: string | undefined; arguments: unknown }>
  toolSchemas: Array<{ name?: string }>
  tools: Array<string | undefined>
  turnEndReason: string | null
  version: string | undefined
}

/** DSH's whole-tree workspace capture, re-exported so suites need no vendor import. */
export { captureExpectedWorkspaceSnapshot, captureWorkspaceSnapshot }

/**
 * The keyless recorded-session replay driver: boot the vendored DSH source CLI
 * on an isolated home, install the live pack, mount `@deepseek-ai/dsh-llm-replay`
 * over one committed fixture, seed the workspace, drive one turn over the Web
 * RPC, and read the regenerated model-visible surface back from the on-disk
 * session log. It never talks to a model provider: the replay adapter performs
 * no provider I/O, the home has no credential store, and no API-key env var is
 * inherited.
 *
 * The user task is derived from the fixture's own inbox event (DSH: "derive the
 * user task and replay script from that selected JSONL; do not duplicate them
 * in an `input.json`"). This module registers no tests; the suites under
 * `tests/evidence/` own the assertions.
 */

const ROOT = at('')
const SOURCE_CLI = at('vendor/dsh/apps/cli/src/bin.ts')
const PACK = at('packages/bizsim-pack')

/** Where DSH's environment-bound runtime context begins in the assembled prompt. */
export const VOLATILE_PROMPT_MARKER = 'The runtime context names the DeepSeek Harness implementation checkout.'

/** Parse a committed `session[.vN].jsonl` into events. */
export function readFixture(fixture: string): SessionEvent[] {
  return fs.readFileSync(fixture, 'utf8').trimEnd().split('\n').filter(Boolean)
    .map(line => JSON.parse(line) as SessionEvent)
}

/** The first user task the fixture's inbox spliced in — what the replay sends. */
export function userTaskOf(events: SessionEvent[]): string {
  const spliced = events.find(event => event.type === 'agent/inbox/spliced' && (event.data?.inserted?.length ?? 0) > 0)
  const text = (spliced?.data?.inserted?.[0]?.content ?? [])
    .filter(block => block.type === 'text').map(block => block.text ?? '').join('\n')
  if (!text) throw new Error('fixture carries no user task in its agent/inbox/spliced event')
  return text
}

/** The text of a system / user / assistant message event, whatever its nesting. */
export function messageText(event: SessionEvent | undefined): string {
  return (event?.data?.content ?? event?.data?.message?.content ?? [])
    .filter(block => block.type === 'text').map(block => block.text ?? '').join('\n')
}

function run(
  command: string,
  args: readonly string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv; timeout?: number } = {},
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, [...args], {
      cwd: options.cwd ?? ROOT,
      env: options.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let settled = false
    const timeoutMs = options.timeout ?? 120000
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      child.kill('SIGTERM')
      reject(new Error(`${command} ${args.join(' ')} timed out after ${timeoutMs}ms\n${stdout}\n${stderr}`))
    }, timeoutMs)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => { stdout += chunk })
    child.stderr.on('data', (chunk: string) => { stderr += chunk })
    child.on('error', (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (status) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (status !== 0) {
        reject(new Error(`${command} ${args.join(' ')} failed (${String(status)})\n${stdout}\n${stderr}`))
        return
      }
      resolve({ status, stdout, stderr })
    })
  })
}

/** The vendored source CLI is the host that bundles `@deepseek-ai/dsh-llm-replay`. */
function dsh(args: string[], env: NodeJS.ProcessEnv) {
  return run(process.execPath, ['--import', 'tsx/esm', SOURCE_CLI, ...args], { env })
}

/** A child environment that cannot reach a model provider. */
function cleanEnv(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, DSH_HOME: home, NODE_V8_COVERAGE: '', BSIM_INHERIT_CREDENTIALS: '0' }
  delete env.DEEPSEEK_API_KEY
  delete env.OPENROUTER_API_KEY
  delete env.OPENAI_API_KEY
  return env
}

function waitForToken(child: { exitCode: number | null }, output: () => string, timeoutMs = 60000): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const started = Date.now()
    const attempt = () => {
      const match = output().match(/http:\/\/127\.0\.0\.1:[0-9]+\/\?token=[A-Za-z0-9_-]+/)
      if (match) {  resolve(match[0]); return }
      if (child.exitCode !== null) {  reject(new Error(`dsh exited (${child.exitCode}): ${output().slice(-800)}`)); return }
      if (Date.now() - started > timeoutMs) {  reject(new Error(`no token URL in ${timeoutMs}ms: ${output().slice(-800)}`)); return }
      setTimeout(attempt, 150)
    }
    attempt()
  })
}

/**
 * Boot the real host and replay one turn from `fixture` (or drive one turn
 * against a local `@deepseek-ai/dsh-llm-mock-server` when `options.mockLlm` is
 * supplied).
 *
 * @param home - an isolated, empty DSH home the profile is bootstrapped into.
 * @param workspace - the session workspace (created if absent).
 * @param options.fixture - absolute path to the committed `session[.vN].jsonl` (optional when `mockLlm` + `promptOverride` are provided).
 * @param options.mountReplay - `false` breaks the replay mount (negative control).
 * @param options.childFiles - optional child-session fixtures for multi-session replay.
 * @param options.paceMs - optional per-chunk delay in ms forwarded to `dsh-llm-replay` (`>= 0` integer).
 * @param options.waitForChildren - when `true`, waits briefly for cataloged child sessions to persist terminal events.
 * @param options.overrideFile - optional `ReplayOverrideDoc` / `ReplayEntry[]` sidecar (`hang` / `throw`).
 * @param options.promptOverride - optional prompt text overriding the fixture's inbox task.
 * @param options.onPromptSent - optional async hook invoked right after `session/prompt` returns (e.g. deterministic `hang` cancellation).
 * @param options.mockLlm - optional `{ baseURL, apiKey, retryPolicy }` pointing real `llm-deepseek` at a local mock server.
 * @param options.seed - `[{ src, dest }]` copied into the workspace before the turn.
 * @param options.agentPreset - the preset the session is created with.
 * @returns the live log's events plus the surface facts the suites assert on.
 */
export async function bootAndReplay(
  home: string,
  workspace: string,
  {
    fixture = null,
    mountReplay = true,
    childFiles = [],
    paceMs,
    waitForChildren = false,
    overrideFile = null,
    promptOverride = null,
    onPromptSent = null,
    mockLlm = null,
    seed = [],
    agentPreset = 'lead',
  }: BootAndReplayOptions,
): Promise<ReplayResult> {
  fs.mkdirSync(path.join(workspace, 'runs'), { recursive: true })
  for (const { src, dest } of seed) {
    const target = path.join(workspace, dest)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.copyFileSync(src, target)
  }
  const initialWorkspace: unknown = await captureWorkspaceSnapshot(workspace)
  const prompt = promptOverride ?? (() => {
    if (!fixture) throw new Error('bootAndReplay needs a fixture or a promptOverride')
    return userTaskOf(readFixture(fixture))
  })()
  const env = cleanEnv(home)
  if (mockLlm) {
    env.DEEPSEEK_BASE_URL = mockLlm.baseURL
    env.DEEPSEEK_API_KEY = mockLlm.apiKey
  }
  // Bootstrap the profile from the web template before the pack layer is added;
  // the dump proves the base profile composes and gives the source CLI a warm boot.
  await dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env)
  await dsh(['plugin', '--profile', 'bizsim', 'add', `link:${PACK}`], env)
  const rows: string[] = []
  if (mockLlm) {
    const retry = mockLlm.retryPolicy ?? {
      mode: 'normal',
      maxRetries: 5,
      backoff: { initialDelayMs: 10, maxDelayMs: 50, jitterRatio: 0 },
    }
    rows.push(
      '- id: llm-deepseek',
      '  config:',
      `    baseURL: ${JSON.stringify(mockLlm.baseURL)}`,
      '    retryPolicy:',
      `      mode: ${retry.mode ?? 'normal'}`,
      `      maxRetries: ${retry.maxRetries ?? 5}`,
      '      backoff:',
      `        initialDelayMs: ${retry.backoff?.initialDelayMs ?? 10}`,
      `        maxDelayMs: ${retry.backoff?.maxDelayMs ?? 50}`,
      `        jitterRatio: ${retry.backoff?.jitterRatio ?? 0}`,
    )
  } else {
    rows.push(
      '- id: llm-deepseek',
      '  disabled: true',
    )
  }
  rows.push(
    // The title call is fire-and-forget and would race the loop for this
    // session's replay/mock cursor. DSH disables it in every replay composition.
    '- id: session-title-llm',
    '  disabled: true',
    // The session still declares `workspace-write`, but the sandbox backend
    // cannot apply a second confinement inside an already-confined test host
    // (`sandbox_apply: Operation not permitted`) and refuses to run the
    // command unconfined. DSH's own snapshot composition
    // (`snapshots/session/text-turn/cordis.snapshot.yml`) runs the sandbox
    // through the same passthrough runner for the same reason.
    '- id: sandbox',
    "  name: '@deepseek-ai/dsh-sandbox-local'",
    '  config:',
    '    runnerCommand:',
    '      - bash',
    '      - -c',
    '      - while [ "$1" != "--" ]; do shift; done; shift; exec "$@"',
    '      - passthrough-runner',
    '    runnerFailureSignatures:',
    "      - 'passthrough-runner: profile rejected'",
  )
  if (!mockLlm && mountReplay) {
    rows.push(
      '- insert:',
      '    - id: llm-replay',
      "      name: '@deepseek-ai/dsh-llm-replay'",
      '      config:',
      '        providers:',
      '          - id: deepseek-official',
      `        file: ${fixture}`,
    )
    if (overrideFile) {
      rows.push(`        overrideFile: ${overrideFile}`)
    }
    if (paceMs !== undefined) {
      rows.push(`        paceMs: ${paceMs}`)
    }
    if (childFiles.length > 0) {
      rows.push('        childFiles:')
      for (const childFile of childFiles) {
        rows.push(`          - ${childFile}`)
      }
    }
  }
  fs.writeFileSync(path.join(home, 'profiles/bizsim/cordis.patch.yml'), `${rows.join('\n')}\n`, 'utf8')

  const child = spawn(process.execPath, ['--import', 'tsx/esm', SOURCE_CLI, '--profile', 'bizsim', '--port', '0', '--no-open'], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  child.stdout.on('data', (chunk: Buffer | string) => { output += String(chunk) })
  child.stderr.on('data', (chunk: Buffer | string) => { output += String(chunk) })
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    child.once('exit', (code, signal) =>{  resolve({ code, signal }) })
  })
  let tokenUrl: string
  try {
    tokenUrl = await waitForToken(child, () => output)
  } catch (error) {
    child.kill('SIGTERM')
    await exited
    throw error
  }
  const base = new URL(tokenUrl).origin
  const token = tokenUrl.match(/token=([A-Za-z0-9_-]+)/)?.[1] ?? ''
  try {
    const auth = await fetch(`${base}/?token=${token}`, { redirect: 'manual' })
    const cookie = [...auth.headers.getSetCookie()].map(entry => entry.split(';')[0]).join('; ')
    if (!cookie) throw new Error('token exchange failed')
    let rpcId = 0
    async function rpc(method: string, args: unknown): Promise<unknown> {
      const response = await fetch(`${base}/api/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ type: 'client-request', rpcId: `rr-${++rpcId}`, method, payload: { args } }),
      })
      const text = await response.text()
      let body: { result?: { ok?: boolean; value?: unknown } } | null = null
      try { body = JSON.parse(text) as { result?: { ok?: boolean; value?: unknown } } } catch { throw new Error(`${method}: non-JSON ${response.status}: ${text.slice(0, 300)}`) }
      if (body?.result?.ok !== true) throw new Error(`${method}: ${JSON.stringify(body).slice(0, 800)}`)
      return body.result?.value
    }
    const workspaceResult = await rpc('workspace/create', { request: { path: workspace } }) as
      { workspace?: { workspaceId?: string }; workspaceId?: string } | undefined
    const workspaceId = workspaceResult?.workspace?.workspaceId ?? workspaceResult?.workspaceId
    const created = await rpc('session/create', { request: { workspaceId, agentPreset } }) as
      { id?: string; sessionId?: string } | undefined
    const sessionId = created?.id ?? created?.sessionId
    if (typeof sessionId !== 'string') throw new Error('no session id')
    await rpc('session/prompt', {
      request: { requestId: `rr-${Date.now()}`, sessionId, mode: 'queue', content: [{ type: 'text', text: prompt }] },
    })
    if (typeof onPromptSent === 'function') {
      await onPromptSent({ base, cookie, rpc, sessionId, workspaceId, home, workspace })
    }

    const { findSessionDir, resolveSessionLog, readEvents, readSessionText } = await import('../../packages/bizsim-pack/src/lib/session-log.ts')
    const sessionsRoot = path.join(home, 'sessions')
    const deadline = Date.now() + 90000
    let events: SessionEvent[] = []
    let logPath: string | null = null
    let done = false
    while (Date.now() < deadline && !done) {
      const dir = findSessionDir(sessionId, sessionsRoot)
      logPath = dir ? resolveSessionLog(dir) : null
      if (logPath) {
        try {
          events = readEvents(logPath)
          done = events.some(event => /turn\/(end|failed|aborted)/.exec((event.type ?? '')) !== null)
        } catch { /* log mid-write; retry */ }
      }
      if (!done) await new Promise(resolve => setTimeout(resolve, 400))
    }
    if (!done) throw new Error('turn did not settle within 90s')
    if (!logPath) throw new Error('the settled turn has no session log')

    const compression = logPath.endsWith('.zstd') ? 'zstd' : 'raw'
    const latestLogs = latestPersistedSessionPaths([logPath], compression)
    const persistedVersion: unknown = assertPersistedSessionVersion(
      path.basename(logPath).replace(/\.zstd$/, ''),
      readSessionText(logPath),
    )
    const header = events.find(event => event.type === 'session')
    const requestHeader = events.find(event => event.type === 'request/header')
    const system = events.find(event => event.type === 'system/message')
    const assistant = events.findLast(event => event.type === 'assistant/message')
      ?? events.findLast(event => event.type === 'assistant/attempt')
    // The skill catalog travels as a user message (`<system-reminder>` +
    // `<available_skills>`), not in the system prompt.
    const catalog = events.find(event => event.type === 'user/message' && messageText(event).includes('<available_skills>'))
    const catalogText = catalog ? messageText(catalog) : ''
    const toolSchemas = requestHeader?.data?.header?.tools ?? []
    const tools = toolSchemas.map(tool => tool.name)
    const systemText = (system?.data?.message?.content ?? []).filter(block => block.type === 'text').map(block => block.text ?? '').join('\n')
    const answer = (assistant?.data?.message?.content ?? []).filter(block => block.type === 'text').map(block => block.text ?? '').join(' ').trim()
    const turnEnd = events.find(event => event.type === 'turn/end')
    const logText = events.map(event => JSON.stringify(event)).join('\n')
    const catalogIds = [...new Set<string>(
      events
        .filter((event): event is SessionEvent & { data: SessionEventData & { childId: string } } =>
          event.type === 'subagent/catalog' && typeof event.data?.childId === 'string')
        .map(event => event.data.childId),
    )]
    const childLogs: ReplayResult['childLogs'] = []
    if (catalogIds.length > 0) {
      const childDeadline = waitForChildren ? Date.now() + 15000 : Date.now()
      for (const childId of catalogIds) {
        let childEvents: SessionEvent[] = []
        let childLogPath: string | null = null
        let childDone = false
        while (!childDone) {
          const childDir = findSessionDir(childId, sessionsRoot)
          childLogPath = childDir ? resolveSessionLog(childDir) : null
          if (childLogPath) {
            try {
              childEvents = readEvents(childLogPath)
              childDone = childEvents.some(e => /turn\/(end|failed|aborted)/.test((e.type ?? '')))
            } catch { /* mid-write */ }
          }
          if (childDone || Date.now() >= childDeadline) break
          await new Promise(resolve => setTimeout(resolve, 150))
        }
        childLogs.push({ childId, logPath: childLogPath, events: childEvents, settled: childDone })
      }
      // Refresh parent events in case reactive wakeup settled during child wait.
      try {
        events = readEvents(logPath)
      } catch { /* ignore */ }
    }

    return {
      answer,
      agentPreset: header?.agentPreset,
      catalogText,
      childLogs,
      cwd: header?.cwd,
      events,
      initialWorkspace,
      latestLogs,
      logPath,
      logText,
      persistedVersion,
      prompt,
      sessionId,
      systemText,
      toolCalls: events.filter(event => event.type === 'tool/call').map(event => ({ name: event.data?.name, arguments: event.data?.arguments })),
      toolSchemas,
      tools,
      turnEndReason: turnEnd?.data?.reason?.kind ?? null,
      version: header?.version,
    }
  } finally {
    child.kill('SIGTERM')
    await exited
  }
}

/**
 * Typed-token normalization for a workspace oracle — the workspace analogue of
 * what DSH's `redactSessionSnapshotIds` / `tokenizeSessionFixtureCwd` do for a
 * session log. Applied to both the committed expectation and the harvested
 * tree before comparison; the committed files are already in this form and the
 * suite asserts that form is a fixed point.
 *
 * @param text - one workspace file's text.
 * @param cwd - the live temp workspace root, or `null` when normalizing the expectation.
 */
export function normalizeWorkspaceText(text: string, cwd: string | null = null): string {
  let out = text
  if (cwd) out = out.replaceAll(cwd, '{{cwd}}')
  out = out.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, '{{time}}')
  out = out.replace(/\b[0-9a-f]{64}\b/g, '{{digest}}')
  return out
}
