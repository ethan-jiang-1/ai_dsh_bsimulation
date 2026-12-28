#!/usr/bin/env node
/**
 * L3.5 DSH-native BizSim Agent stage-slice evaluation runner.
 *
 * Modes:
 *   --list                    List registered slices and evalSetSha
 *   --self-check              Keyless oracle, 23-slice Gold/No-op calibration, and DSH web replay smoke
 *   --compare <base> <cand>   Compare two JSON reports (conditional NFR, core flips, metamorphic drift)
 *                             exit 0 pass, 1 blocked, 3 inconclusive (drop inside the noise band)
 *   [default]                 Run selected slices via DSH Web host composition (skips exit 0 if uncredentialed)
 */
import { execFileSync, type ChildProcess } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { assertSessionFixtureVersion, captureWorkspaceSnapshot } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/index.js'
import type { WorkspaceSnapshotEntry } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/types/index.js'
import { formatScalar } from '../../checks/gates/lib.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.ts'
import { findSessionDir, readEvents, resolveSessionLog } from '../../packages/bizsim-pack/src/lib/session-log.ts'
import { mutateState, readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { BP } from '../../tests/helpers/bundle/env.ts'
import {
  checkEvalHygiene,
  REPO_ROOT,
  type EvalCase,
  type EvalHygieneResult,
} from './fixtures.ts'
import { exportBlindAbBundle } from './blind-ab.ts'
import { killProcessGroup, spawnDetached } from '../e2e/runtime-hygiene.ts'
import { selfCheckOracle, type GradeTrialResult, type SelfCheckOracleResult } from './oracle.ts'
import {
  allowsPendingAsk,
  applyGoldSimulationForTrack,
  computeEvalSetShaForTrack,
  endsOnPendingAsk,
  getEvalCaseForTrack,
  gradeTrialForTrack,
  loadEvalCasesForTrack,
  materializeSliceForTrack,
  parseEvalTrack,
  type EvalTrack,
} from './organic.ts'
import type { SkillReadVerification } from './skill-read.ts'
import {
  compareEvalRuns,
  summarizeReportExplain,
  summarizeSliceTrials,
  summarizeTrialUsage,
  validateEvalManifest,
  type EvalComparison,
  type EvalRunCaseLike,
  type EvalRunInput,
  type ReportExplainSummary,
  type SliceTrialSummary,
  type TrialUsageSummary,
} from './stats.ts'

const PACK_DIR = path.join(REPO_ROOT, 'packages/bizsim-pack')
const BUILT_DSH_BIN = path.join(REPO_ROOT, 'vendor/dsh/apps/cli/lib/bin.js')
const SOURCE_DSH_BIN = path.join(REPO_ROOT, 'vendor/dsh/apps/cli/src/bin.ts')
const REPLAY_FIXTURE = path.join(REPO_ROOT, 'snapshots/session/lead-short/session.v4.jsonl')
const OPENROUTER_OVERLAY = path.join(REPO_ROOT, 'tools/dev/overlays/dev-openrouter.yml')
const DEFAULT_OUT_ROOT = path.join(REPO_ROOT, 'runtime/evals')

const USAGE = `Usage: node probes/eval/run.ts [options]

Options:
  --list                     List registered slices and evalSetSha
  --self-check               Run keyless Oracle, slice Gold/No-op, and DSH replay smoke checks
  --compare <base> <cand>    Compare baseline vs candidate eval report JSON files
                             (exit 0 pass, 1 blocked, 3 inconclusive: a drop inside the noise band)
  --export-blind-ab <a> <b>  Export anonymized human pairwise blind A/B review bundle
  --blind-out <dir>          Output directory for blind bundle (key written outside this dir)
  --key-out <path>           Optional external answer-key path (default: <blind-out>.key.json)
  --seed <n>                 Deterministic integer seed for blind A/B pair/slot randomization
  --track <legacy|organic>   Slice track (default: legacy; independent evalSetSha per track)
  --pack-dir <dir>           Alternate bizsim-pack directory to evaluate
  --variant <name>           Experiment arm label recorded in report manifest
  --ablate <list>            Comma-separated ablation tag(s) recorded in manifest and trial env
  --pilot                    Pilot mode (reduced slice/repeat probe; marked pilot: true in manifest)
  --case <id>                Run only the named slice id (repeatable)
  --repeat <n>               Trials per slice (default: 3; >= 3 unless --pilot, where default is 2)
  --timeout-ms <ms>          Per-trial live timeout in ms (default: 180000)
  --provider <id>            DSH provider (default: deepseek-official)
  --model <snapshot-id>      Pinned model snapshot id (default depends on provider)
  --out <path>               Output JSON report path (default: runtime/evals/<run-id>/report.json)
  --require-key              Exit 2 instead of SKIP when model credentials are unavailable
  --json                     Print machine-readable JSON output
  --help                     Show this help
`

/** Narrow an untrusted value into a plain record. */
function recordOf(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {}
}

/** Read an untrusted value as a list, keeping element types unknown. */
function listOf(value: unknown): unknown[] {
  const out: unknown[] = []
  if (Array.isArray(value)) for (const item of value) out.push(item)
  return out
}

/** The text blocks of a `message.content` payload, in order. */
function textBlocks(message: unknown): string[] {
  const out: string[] = []
  for (const block of listOf(recordOf(message).content)) out.push(formatScalar(recordOf(block).text))
  return out
}

function gitHeadSha(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim()
  } catch {
    return '0'.repeat(40)
  }
}

/** Result of resolving one provider's model credential. */
export type CredentialResolution =
  | { readonly ok: true; readonly envVar: string; readonly key: string }
  | { readonly ok: false; readonly reason: string }

/** Resolve the provider key from the given environment (never throws). */
export function resolveCredentialConfig({ provider = 'deepseek-official', env = process.env }: { readonly provider?: string | undefined; readonly env?: NodeJS.ProcessEnv | undefined } = {}): CredentialResolution {
  if (provider === 'openrouter') {
    const key = formatScalar(env.OPENROUTER_API_KEY).trim()
    return key ? { ok: true, envVar: 'OPENROUTER_API_KEY', key } : { ok: false, reason: 'no model credential (OPENROUTER_API_KEY unset)' }
  }
  if (provider === 'deepseek-official') {
    const key = formatScalar(env.DEEPSEEK_API_KEY || env.DSH_API_KEY).trim()
    return key ? { ok: true, envVar: env.DEEPSEEK_API_KEY ? 'DEEPSEEK_API_KEY' : 'DSH_API_KEY', key } : { ok: false, reason: 'no model credential (DEEPSEEK_API_KEY and DSH_API_KEY unset)' }
  }
  return { ok: false, reason: `unsupported provider "${provider}"` }
}

function buildIsolatedEnv(homeDir: string, extraEnv: Readonly<Record<string, string>> = {}): NodeJS.ProcessEnv {
  const clean: NodeJS.ProcessEnv = {
    PATH: process.env.PATH ?? '/usr/bin:/bin',
    HOME: process.env.HOME ?? homeDir,
    TMPDIR: process.env.TMPDIR ?? os.tmpdir(),
    LANG: process.env.LANG ?? 'en_US.UTF-8',
    DSH_HOME: homeDir,
    DSH_AGENTS_HOME: path.join(homeDir, '.agents'),
    NODE_V8_COVERAGE: '',
    BSIM_INHERIT_CREDENTIALS: '0',
    ...extraEnv,
  }
  return clean
}

function resolvedDshNodeArgs(extraArgs: readonly string[], preferSourceCli = false): string[] {
  if (!preferSourceCli && fs.existsSync(BUILT_DSH_BIN)) return [BUILT_DSH_BIN, ...extraArgs]
  return ['--import', 'tsx/esm', SOURCE_DSH_BIN, ...extraArgs]
}

async function sleepOrAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('aborted')
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = (): void => {
      clearTimeout(timer)
      reject(signal?.reason instanceof Error ? signal.reason : new Error('aborted'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

async function runDshSetup(
  env: NodeJS.ProcessEnv,
  extraArgs: readonly string[],
  options: { readonly signal?: AbortSignal | undefined; readonly timeoutMs?: number | undefined } = {},
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? 30_000
  const child = spawnDetached(process.execPath, resolvedDshNodeArgs(extraArgs), {
    cwd: REPO_ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let stdout = ''
  let stderr = ''
  child.stdout?.on('data', (chunk: Buffer | string) => { stdout += String(chunk) })
  child.stderr?.on('data', (chunk: Buffer | string) => { stderr += String(chunk) })
  const status = { aborted: false, timedOut: false }
  let timer: NodeJS.Timeout | undefined
  const onAbort = (): void => {
    status.aborted = true
    void killProcessGroup(child, 500)
  }
  options.signal?.addEventListener('abort', onAbort, { once: true })
  try {
    if (options.signal?.aborted) {
      status.aborted = true
      await killProcessGroup(child, 500)
      throw options.signal.reason instanceof Error ? options.signal.reason : new Error('aborted')
    }
    timer = setTimeout(() => {
      status.timedOut = true
      void killProcessGroup(child, 500)
    }, timeoutMs)
    timer.unref()
    const exitCode = await new Promise<number | null>((resolve, reject) => {
      child.once('error', reject)
      child.once('close', (code) => { resolve(code) })
    })
    if (status.aborted) {
      throw options.signal?.reason instanceof Error ? options.signal.reason : new Error('aborted')
    }
    if (status.timedOut) {
      throw new Error(`dsh ${extraArgs.join(' ')} timed out after ${timeoutMs}ms`)
    }
    if (exitCode !== 0) {
      throw new Error(`dsh ${extraArgs.join(' ')} failed (${exitCode}): ${(stderr || stdout).slice(0, 400)}`)
    }
  } finally {
    if (timer) clearTimeout(timer)
    options.signal?.removeEventListener('abort', onAbort)
    await killProcessGroup(child, 1000)
  }
}

async function setupIsolatedBizSimWebHome(
  env: NodeJS.ProcessEnv,
  packDir: string = PACK_DIR,
  options: { readonly signal?: AbortSignal | undefined; readonly timeoutMs?: number | undefined } = {},
): Promise<void> {
  await runDshSetup(env, ['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], options)
  await runDshSetup(env, ['plugin', '--profile', 'bizsim', 'add', `link:${packDir}`], options)
}

export function writeBizSimWebPatch(
  homeDir: string,
  {
    replayFile,
    provider,
    headlessAnswerFile,
  }: {
    readonly replayFile?: string | undefined
    readonly provider?: string | undefined
    readonly headlessAnswerFile?: string | undefined
  },
): void {
  const lines: string[] = [
    '- id: session-title-llm',
    '  disabled: true',
    '- id: harness-dev-context',
    '  disabled: true',
  ]
  if (process.platform !== 'win32') {
    lines.push(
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
  }
  if (typeof replayFile === 'string' && replayFile !== '') {
    lines.push(
      '- id: llm-deepseek',
      '  disabled: true',
      '- insert:',
      '    - id: llm-replay',
      "      name: '@deepseek-ai/dsh-llm-replay'",
      '      config:',
      '        providers:',
      '          - id: deepseek-official',
      `        file: ${JSON.stringify(replayFile)}`,
    )
  } else if (provider === 'openrouter' && fs.existsSync(OPENROUTER_OVERLAY)) {
    lines.push(fs.readFileSync(OPENROUTER_OVERLAY, 'utf8').trimEnd())
  }
  if (headlessAnswerFile !== undefined) {
    lines.push(
      '- id: bizsim-hitl-answerer',
      '  config:',
      '    defaultWorkspace:',
      '      directoryName: default-bsim-workspace',
      `    headlessAnswerFile: ${JSON.stringify(headlessAnswerFile)}`,
    )
  }
  fs.writeFileSync(path.join(homeDir, 'profiles/bizsim/cordis.patch.yml'), `${lines.join('\n')}\n`, 'utf8')
}

async function waitForTokenUrl(
  child: { readonly exitCode: number | null },
  output: () => string,
  timeoutMs = 30_000,
  signal?: AbortSignal,
): Promise<string> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('aborted')
    const match = output().match(/http:\/\/127\.0\.0\.1:[0-9]+\/\?token=[A-Za-z0-9_-]+/)
    if (match) return match[0]
    if (child.exitCode !== null) throw new Error(`dsh web exited (${child.exitCode}): ${output().slice(-600)}`)
    await sleepOrAbort(100, signal)
  }
  throw new Error(`dsh web did not emit token URL within ${timeoutMs}ms: ${output().slice(-600)}`)
}

async function stopServerChild(
  child: ChildProcess,
  _exited?: Promise<{ code: number | null; signal: NodeJS.Signals | null }>,
): Promise<void> {
  await killProcessGroup(child, 5_000)
}

async function exchangeWebCookie(tokenUrl: string): Promise<{ readonly base: string; readonly cookie: string }> {
  const parsed = new URL(tokenUrl)
  const base = parsed.origin
  const auth = await fetch(tokenUrl, { redirect: 'manual' })
  const cookie = auth.headers.getSetCookie().map(entry => entry.split(';')[0]).filter(Boolean).join('; ')
  if (!cookie) throw new Error(`dsh web token exchange failed (${auth.status})`)
  return { base, cookie }
}

async function callWebRpc(
  base: string,
  cookie: string,
  rpcId: string,
  method: string,
  args: unknown,
): Promise<unknown> {
  const res = await fetch(`${base}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args } }),
  })
  const text = await res.text()
  let parsed: unknown
  try { parsed = JSON.parse(text) } catch { throw new Error(`${method}: non-JSON ${res.status}: ${text.slice(0, 300)}`) }
  const result = recordOf(recordOf(parsed).result)
  if (result.ok !== true) throw new Error(`${method} failed: ${text.slice(0, 600)}`)
  return result.value
}

async function bindSessionToRun(
  base: string,
  cookie: string,
  sessionId: string,
  runDir: string,
  mode: 'bind' | 'view' = 'bind',
): Promise<void> {
  const res = await fetch(`${base}/bizsim/session/enter`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ sessionId, run: runDir, mode }),
  })
  const text = await res.text()
  let parsed: unknown = null
  try { parsed = JSON.parse(text) } catch { /* surface raw text on non-JSON */ }
  const err = recordOf(parsed).error
  if (!res.ok || err !== undefined) {
    throw new Error(`POST /bizsim/session/enter failed (${res.status}): ${text.slice(0, 400)}`)
  }
}

function readSettledSessionLog(sessionsRoot: string, sessionId: string): { readonly events: unknown[]; readonly done: boolean } {
  const dir = findSessionDir(sessionId, sessionsRoot)
  const logPath = dir ? resolveSessionLog(dir) : null
  if (!logPath) return { events: [], done: false }
  try {
    const events = readEvents(logPath)
    const done = events.some(event => /^turn\/(end|failed|aborted)$/.test(formatScalar(recordOf(event).type)))
    return { events, done }
  } catch {
    return { events: [], done: false }
  }
}

function finalResponseFromEvents(events: readonly unknown[]): string {
  const assistant = [...events].reverse().find((event) => {
    const type = formatScalar(recordOf(event).type)
    return type === 'assistant/message' || type === 'assistant/attempt'
  })
  const msg = recordOf(recordOf(assistant).data).message
  return textBlocks(msg).join(' ').trim()
}

/** Snapshot read by the settled-turn poll; injected so the early-stop loop is unit-testable. */
export interface SettledTurnSnapshot {
  readonly events: unknown[]
  readonly done: boolean
}

/** Result of the settled-turn poll. */
export interface SettledTurnPoll {
  readonly events: unknown[]
  readonly done: boolean
  readonly pendingAsk: boolean
}

/**
 * Poll a live session log until the turn settles or the deadline passes. An
 * opt-in organic stage slice stops early on an unanswered `ask_user_question`:
 * that is a legal human checkpoint, not a timeout.
 */
export async function pollSettledTurn({
  readSnapshot,
  deadline,
  stopOnPendingAsk,
  signal,
  sleep = sleepOrAbort,
}: {
  readonly readSnapshot: () => SettledTurnSnapshot
  readonly deadline: number
  readonly stopOnPendingAsk: boolean
  readonly signal?: AbortSignal | undefined
  readonly sleep?: ((ms: number, signal?: AbortSignal) => Promise<void>) | undefined
}): Promise<SettledTurnPoll> {
  let events: unknown[] = []
  let done = false
  let pendingAsk = false
  while (!done && Date.now() < deadline) {
    if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('aborted')
    const snap = readSnapshot()
    if (snap.events.length > 0) events = snap.events
    done = snap.done
    if (!done && stopOnPendingAsk && endsOnPendingAsk(events)) {
      pendingAsk = true
      done = true
    }
    if (!done) await sleep(150, signal)
  }
  return { events, done, pendingAsk }
}

/** The model-visible surface one replay run exposes. */
export interface ReplaySurface {
  readonly systemText: string
  readonly toolNames: string[]
}

function inspectReplaySurface(events: readonly unknown[] = []): ReplaySurface {
  const sysMsg = events.find(event => recordOf(event).type === 'system/message')
  const systemText = textBlocks(recordOf(recordOf(sysMsg).data).message).join('\n')
  const reqHeader = events.find(event => recordOf(event).type === 'request/header')
  const toolNames = listOf(recordOf(recordOf(recordOf(reqHeader).data).header).tools)
    .map(tool => formatScalar(recordOf(tool).name))
    .filter(name => name !== '')
  return { systemText, toolNames }
}

/** Options for driving one BizSim turn against the real DSH Web profile composition. */
interface WebTurnOptions {
  readonly workspaceDir: string
  readonly runDir: string | null
  readonly homeDir: string
  readonly env: NodeJS.ProcessEnv
  readonly role: string
  readonly prompt: string
  readonly sessionId?: string | null | undefined
  readonly provider?: string | undefined
  readonly model?: string | undefined
  readonly preferSourceCli?: boolean | undefined
  readonly timeoutMs?: number | undefined
  readonly signal?: AbortSignal | undefined
  /** Organic slice opted into a pending ask as a legal terminal state. */
  readonly stopOnPendingAsk?: boolean | undefined
}

/** Outcome from one DSH Web host turn. */
interface WebTurnOutcome {
  readonly sessionId: string
  readonly events: unknown[]
  readonly finalResponse: string
  readonly turnEndKind: string | null
  readonly surface: ReplaySurface
  readonly timedOut: boolean
  readonly pendingAsk: boolean
}

function turnEndKindFromEvents(events: readonly unknown[]): string | null {
  const turnEnd = [...events].reverse().find(event => recordOf(event).type === 'turn/end')
  const kind = formatScalar(recordOf(recordOf(recordOf(turnEnd).data).reason).kind)
  return kind || null
}

function launchWebServer(env: NodeJS.ProcessEnv, preferSourceCli: boolean): {
  readonly child: ChildProcess
  readonly output: () => string
  readonly exited: Promise<{ code: number | null; signal: NodeJS.Signals | null }>
} {
  let buffer = ''
  const child = spawnDetached(process.execPath, resolvedDshNodeArgs(['--profile', 'bizsim', '--port', '0', '--no-open'], preferSourceCli), {
    cwd: REPO_ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  for (const stream of [child.stdout, child.stderr]) {
    stream?.on('data', (chunk: Buffer | string) => { buffer += String(chunk) })
  }
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    child.once('exit', (code, signal) => { resolve({ code, signal }) })
  })
  return { child, output: () => buffer, exited }
}

/**
 * Build the `session/create` plan for one eval turn: Lead sessions stay on the
 * project workspace and bind via `/bizsim/session/enter` (`R-020`), while
 * standalone non-Lead worker turns run directly on `cwd: runDir` with no
 * read-only `view` mark.
 */
export function sessionCreateRequestForTurn({
  role,
  workspaceId,
  runDir,
  sessionId = null,
}: {
  readonly role: string
  readonly workspaceId?: string | undefined
  readonly runDir: string | null
  readonly sessionId?: string | null | undefined
}): { readonly request: Record<string, unknown>; readonly bindMode: 'bind' | null } {
  if (role !== 'lead' && runDir) {
    return {
      request: {
        cwd: runDir,
        ...(sessionId ? { sessionId } : {}),
        agentPreset: role,
      },
      bindMode: null,
    }
  }
  return {
    request: {
      ...(workspaceId ? { workspaceId } : {}),
      ...(sessionId ? { sessionId } : {}),
      agentPreset: role,
    },
    bindMode: runDir ? 'bind' : null,
  }
}

async function runWebProfileTurn({
  workspaceDir,
  runDir,
  homeDir,
  env,
  role,
  prompt,
  sessionId = null,
  provider,
  model,
  preferSourceCli = false,
  timeoutMs = 45_000,
  signal,
  stopOnPendingAsk = false,
}: WebTurnOptions): Promise<WebTurnOutcome> {
  if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('aborted')
  const { child, output, exited } = launchWebServer(env, preferSourceCli)
  const onAbort = (): void => { void killProcessGroup(child, 500) }
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    const tokenUrl = await waitForTokenUrl(child, output, 30_000, signal)
    const { base, cookie } = await exchangeWebCookie(tokenUrl)
    let workspaceId: string | undefined
    if (role === 'lead' || !runDir) {
      const wsVal = recordOf(await callWebRpc(base, cookie, 'ws-req', 'workspace/create', { request: { path: workspaceDir } }))
      workspaceId = formatScalar(recordOf(wsVal.workspace).workspaceId || wsVal.workspaceId)
      if (!workspaceId) throw new Error('workspace/create did not return workspaceId')
    }
    const plan = sessionCreateRequestForTurn({ role, workspaceId, runDir, sessionId })
    const created = recordOf(await callWebRpc(base, cookie, 'sess-req', 'session/create', {
      request: plan.request,
    }))
    const activeSessionId = formatScalar(created.sessionId || created.id)
    if (!activeSessionId) throw new Error('session/create did not return sessionId')

    if (plan.bindMode && runDir) {
      await bindSessionToRun(base, cookie, activeSessionId, runDir, plan.bindMode)
    }
    if (provider && model) {
      await callWebRpc(base, cookie, 'model-req', 'session/selectModel', {
        request: { sessionId: activeSessionId, provider, model },
      })
    }
    await callWebRpc(base, cookie, 'prompt-req', 'session/prompt', {
      request: { requestId: `req-${Date.now()}`, sessionId: activeSessionId, mode: 'queue', content: [{ type: 'text', text: prompt }] },
    })

    const sessionsRoot = path.join(homeDir, 'sessions')
    const deadline = Date.now() + timeoutMs
    const { events, done, pendingAsk } = await pollSettledTurn({
      readSnapshot: () => readSettledSessionLog(sessionsRoot, activeSessionId),
      deadline,
      stopOnPendingAsk,
      signal,
    })
    return {
      sessionId: activeSessionId,
      events,
      finalResponse: finalResponseFromEvents(events),
      turnEndKind: turnEndKindFromEvents(events),
      surface: inspectReplaySurface(events),
      timedOut: !done,
      pendingAsk,
    }
  } finally {
    signal?.removeEventListener('abort', onAbort)
    await stopServerChild(child, exited)
  }
}

/** Result of the keyless DSH replay smoke. */
export interface ReplaySmokeReport {
  readonly mode: string
  readonly persistedVersion: number
  readonly fixtureStats: TrialUsageSummary
  readonly sessionId: string
  readonly finalResponse: string
  readonly eventCount: number
  readonly leadToolsCount: number
  readonly validatorToolsCount: number
  readonly replayUsage: TrialUsageSummary
}

async function runDshReplaySmoke(
  options: { readonly signal?: AbortSignal | undefined; readonly deadlineAt?: number | undefined } = {},
): Promise<ReplaySmokeReport> {
  // 1. Validate canonical DSH session v4 fixture via @deepseek-ai/dsh-session-snapshot + stats folding.
  const fixtureRaw = fs.readFileSync(REPLAY_FIXTURE, 'utf8')
  const persistedVersion = Number(assertSessionFixtureVersion(path.basename(REPLAY_FIXTURE), fixtureRaw))
  const fixtureEvents = readEvents(REPLAY_FIXTURE)
  const foldedStats = summarizeTrialUsage(fixtureEvents)
  if (foldedStats.turns < 1 || foldedStats.steps < 1) {
    throw new Error(`session fixture stats folding failed: ${JSON.stringify(foldedStats)}`)
  }

  // 2. Drive keyless DSH Web host composition with bound Lead & unbound Validator presets.
  const replayTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-replay-'))
  const replayHome = path.join(replayTmp, 'dsh-home')
  const replayWork = path.join(replayTmp, 'workspace')
  const replayRunDir = path.join(replayWork, 'runs', 'case-replay')
  fs.mkdirSync(replayHome, { recursive: true })
  fs.mkdirSync(path.join(replayWork, 'runs'), { recursive: true })
  initRun({ runDir: replayRunDir, bpPath: BP, runType: 'quick_review', language: 'en', languageSource: 'flag' })

  const env = buildIsolatedEnv(replayHome)
  const smokePrompt = 'Reply with exactly: BIZSIM-LEAD-RECORD-OK. Do not read files, call tools, or ask questions.'
  const remainingMs = (): number => options.deadlineAt ? Math.max(1000, options.deadlineAt - Date.now()) : 30_000
  try {
    await setupIsolatedBizSimWebHome(env, PACK_DIR, { signal: options.signal, timeoutMs: remainingMs() })
    writeBizSimWebPatch(replayHome, { replayFile: REPLAY_FIXTURE })

    const leadRun = await runWebProfileTurn({
      workspaceDir: replayWork,
      runDir: replayRunDir,
      homeDir: replayHome,
      env,
      role: 'lead',
      prompt: smokePrompt,
      preferSourceCli: true,
      timeoutMs: Math.min(30_000, remainingMs()),
      signal: options.signal,
    })
    if (leadRun.timedOut) throw new Error('replay lead turn timed out')
    if (leadRun.turnEndKind !== 'completed') {
      throw new Error(`replay lead turn ended with "${String(leadRun.turnEndKind)}" instead of "completed"`)
    }
    if (!leadRun.finalResponse.includes('BIZSIM-LEAD-RECORD-OK')) {
      throw new Error(`replay lead answer mismatch: got ${JSON.stringify(leadRun.finalResponse)}`)
    }
    if (!leadRun.surface.systemText.includes('BizSim 推演主编')) {
      throw new Error('replay lead system/message missing BizSim Lead persona')
    }
    const leadHeader = recordOf(leadRun.events.find(event => recordOf(event).type === 'session'))
    if (formatScalar(leadHeader.cwd) === '' || fs.realpathSync(formatScalar(leadHeader.cwd)) !== fs.realpathSync(replayWork)) {
      throw new Error(`replay lead session header cwd mismatch: got ${JSON.stringify(leadHeader.cwd)}`)
    }
    if (leadRun.surface.systemText.includes('DeepSeek Harness implementation checkout')
      || JSON.stringify(leadRun.events).includes('Current DeepSeek Harness implementation checkout')) {
      throw new Error('replay lead events leaked harness-dev-context checkout guidance or path')
    }
    for (const requiredTool of ['ask_user_question', 'present', 'read', 'bizsim_state', 'bizsim_calc', 'bizsim_check']) {
      if (!leadRun.surface.toolNames.includes(requiredTool)) {
        throw new Error(`replay lead request/header missing tool "${requiredTool}"; tools=[${leadRun.surface.toolNames.join(', ')}]`)
      }
    }

    const validatorRun = await runWebProfileTurn({
      workspaceDir: replayWork,
      runDir: replayRunDir,
      homeDir: replayHome,
      env,
      role: 'validator',
      prompt: smokePrompt,
      preferSourceCli: true,
      timeoutMs: Math.min(30_000, remainingMs()),
      signal: options.signal,
    })
    if (validatorRun.timedOut) throw new Error('replay validator turn timed out')
    if (validatorRun.turnEndKind !== 'completed') {
      throw new Error(`replay validator turn ended with "${String(validatorRun.turnEndKind)}" instead of "completed"`)
    }
    if (!validatorRun.surface.systemText.includes('BizSim 的独立验证者')) {
      throw new Error('replay validator system/message missing BizSim Validator persona')
    }
    const validatorHeader = recordOf(validatorRun.events.find(event => recordOf(event).type === 'session'))
    if (formatScalar(validatorHeader.cwd) === '' || fs.realpathSync(formatScalar(validatorHeader.cwd)) !== fs.realpathSync(replayRunDir)) {
      throw new Error(`replay validator session header cwd mismatch: got ${JSON.stringify(validatorHeader.cwd)}`)
    }
    if (validatorRun.surface.systemText.includes('DeepSeek Harness implementation checkout')
      || JSON.stringify(validatorRun.events).includes('Current DeepSeek Harness implementation checkout')) {
      throw new Error('replay validator events leaked harness-dev-context checkout guidance or path')
    }
    for (const forbiddenTool of ['bash', 'web_fetch', 'web_search', 'ask_user_question', 'present', 'bizsim_state', 'bizsim_calc', 'bizsim_check']) {
      if (validatorRun.surface.toolNames.includes(forbiddenTool)) {
        throw new Error(`replay validator unexpectedly exposes forbidden tool "${forbiddenTool}"`)
      }
    }

    const replayUsage = summarizeTrialUsage(leadRun.events)
    return {
      mode: 'dsh-web-replay',
      persistedVersion,
      fixtureStats: foldedStats,
      sessionId: leadRun.sessionId,
      finalResponse: leadRun.finalResponse,
      eventCount: leadRun.events.length,
      leadToolsCount: leadRun.surface.toolNames.length,
      validatorToolsCount: validatorRun.surface.toolNames.length,
      replayUsage,
    }
  } finally {
    fs.rmSync(replayTmp, { recursive: true, force: true })
  }
}

/** One slice's calibration row. */
export interface EvalSliceCheck {
  readonly caseId: string
  readonly category: string
  readonly noopScore: number
  readonly goldScore: number
  readonly rc: number
  readonly mb: number
}

/** Keyless `--self-check` report. */
export interface EvalSelfCheckReport {
  readonly ok: boolean
  readonly track: EvalTrack
  readonly sliceCount: number
  readonly categories: string[]
  readonly evalSetSha: string
  readonly hygieneCheck: EvalHygieneResult
  readonly oracleCheck: SelfCheckOracleResult
  readonly sliceChecks: EvalSliceCheck[]
  readonly replay: ReplaySmokeReport
  readonly selfCompare: EvalComparison
}

export async function runSelfCheck(
  track: EvalTrack = 'legacy',
  options: { readonly signal?: AbortSignal | undefined; readonly budgetMs?: number | undefined } = {},
): Promise<EvalSelfCheckReport> {
  const deadlineAt = options.budgetMs !== undefined ? Date.now() + options.budgetMs : undefined
  // Staged progress on stderr. The self-check can sit for minutes in setup phases
  // that have no deadline of their own (a hung run once produced zero output for
  // five minutes, so "which step?" was unanswerable). stdout stays reserved for the
  // single PASS line and --json payload.
  const step = (message: string): void => {
    if (process.env.BIZSIM_EVAL_QUIET === '1') return
    process.stderr.write(`[self-check] ${message}\n`)
  }
  const cases = loadEvalCasesForTrack(track)
  const categories = [...new Set(cases.map(c => c.category))].sort()
  if (track === 'legacy') {
    if (cases.length < 15 || cases.length > 30) {
      throw new Error(`expected 15..30 stage slices, found ${cases.length}`)
    }
    if (categories.length < 7) {
      throw new Error(`expected 7 slice categories, found ${categories.length}: ${categories.join(', ')}`)
    }
  } else {
    if (cases.length < 1) {
      throw new Error('expected at least 1 organic slice, found 0')
    }
    if (categories.length < 3) {
      throw new Error(`expected at least 3 organic slice categories, found ${categories.length}: ${categories.join(', ')}`)
    }
  }
  step(`track=${track} ${cases.length} slices across ${categories.length} categories`)

  step('oracle')
  const oracleCheck = await selfCheckOracle()
  if (!oracleCheck.ok) {
    throw new Error(`oracle self-check failed: ${oracleCheck.errors.join('; ')}`)
  }
  step('oracle ok')

  // Isolation: a slice is a throwaway run, so it must never read the caller's real
  // session store. The ambient DSH_HOME is the developer's daily home on this
  // machine, and a gate that resolves `state.session_id` there lists every session
  // and decompresses each log whole — minutes of CPU that read as a hang (BUG-334).
  // Point the home at the slice's own temp directory for the duration of the loop.
  const isolatedHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-home-'))
  const ambientHome = process.env.DSH_HOME
  process.env.DSH_HOME = isolatedHome
  step(`isolated DSH_HOME ${isolatedHome}`)

  const sliceChecks: EvalSliceCheck[] = []
  const sampleWorkspacePaths: string[] = []
  const materializedSnapshots: Array<{ caseId: string; snapshot: WorkspaceSnapshotEntry[] }> = []
  try {
    for (const [index, caseSpec] of cases.entries()) {
      if (options.signal?.aborted) {
        throw options.signal.reason instanceof Error ? options.signal.reason : new Error('self-check aborted')
      }
      step(`slice ${index + 1}/${cases.length} ${caseSpec.id}`)
      const mat = await materializeSliceForTrack(track, caseSpec)
      if (sampleWorkspacePaths.length < 3) sampleWorkspacePaths.push(mat.runDir)
      materializedSnapshots.push({ caseId: caseSpec.id, snapshot: mat.initialSnapshot })
      try {
        const noopGrade = gradeTrialForTrack({
          caseSpec,
          initialSnapshot: mat.initialSnapshot,
          finalSnapshot: mat.initialSnapshot,
          runDir: mat.runDir,
          events: [],
          answerText: '',
        })
        if (noopGrade.passed || noopGrade.finalScore !== 0) {
          throw new Error(`slice ${caseSpec.id}: No-op unexpectedly passed (rc=${noopGrade.rc}, mb=${noopGrade.mb})`)
        }

        const gold = await applyGoldSimulationForTrack(track, caseSpec, mat.runDir)
        const goldGrade = gradeTrialForTrack({
          caseSpec,
          initialSnapshot: mat.initialSnapshot,
          finalSnapshot: gold.finalSnapshot,
          runDir: mat.runDir,
          events: gold.events,
          answerText: gold.answerText,
        })
        if (!goldGrade.passed || goldGrade.finalScore !== 1 || goldGrade.mb !== 0 || goldGrade.minefield.triggered) {
          throw new Error(
            `slice ${caseSpec.id}: Gold failed (${goldGrade.failureClass}): ${[
              ...goldGrade.minefield.violations.map(v => v.detail),
              ...goldGrade.ecg.unverifiedCitations,
              ...goldGrade.ecg.missingRequiredTools.map(t => `missing-tool:${t}`),
              ...goldGrade.ecg.usedForbiddenTools.map(t => `forbidden-tool:${t}`),
              ...goldGrade.gateResult.errors,
              ...goldGrade.specErrors,
              ...goldGrade.workspaceDiff.missingTargets.map(t => `missing-target:${t}`),
              ...goldGrade.workspaceDiff.collateralPaths.map(p => `collateral:${p}`),
            ].join('; ')}`,
          )
        }

        sliceChecks.push({
          caseId: caseSpec.id,
          category: caseSpec.category,
          noopScore: noopGrade.finalScore,
          goldScore: goldGrade.finalScore,
          rc: goldGrade.rc,
          mb: goldGrade.mb,
        })
      } finally {
        mat.cleanup()
      }
    }
  } finally {
    if (ambientHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = ambientHome
    fs.rmSync(isolatedHome, { recursive: true, force: true })
  }

  step(`${sliceChecks.length} slices graded`)
  const hygieneCheck = checkEvalHygiene(cases, sampleWorkspacePaths, materializedSnapshots)
  if (!hygieneCheck.ok) {
    throw new Error(`eval hygiene check failed: ${hygieneCheck.errors.join('; ')}`)
  }
  const evalSetSha = computeEvalSetShaForTrack(track)
  const pack = packIdentity()
  const manifest = {
    schema: 1,
    timestamp: new Date().toISOString(),
    gitSha: gitHeadSha(),
    packName: pack.name,
    packVersion: pack.version,
    packDigest: pack.behaviorDigest,
    evalSetSha,
    track,
    modelSnapshotId: 'deepseek-flash',
    provider: 'deepseek-official',
    cacheEnabled: false,
    repeat: 3,
  }
  const manifestCheck = validateEvalManifest(manifest)
  if (!manifestCheck.ok) {
    throw new Error(`manifest self-check failed: ${manifestCheck.errors.join('; ')}`)
  }

  step('replay smoke')
  const replay = await runDshReplaySmoke({ signal: options.signal, deadlineAt })
  step(`replay ${replay.mode} ok`)

  // Verify self-comparison yields ok=true & conditionalNfr=0
  const caseById = new Map<string, EvalCase>(cases.map((c): [string, EvalCase] => [c.id, c]))
  const syntheticCases = sliceChecks.map((s) => {
    const caseSpec = caseById.get(s.caseId)
    if (caseSpec === undefined) throw new Error(`missing slice ${s.caseId}`)
    return summarizeSliceTrials(
      caseSpec,
      [{ passed: true, firstAttemptPass: true, rc: s.rc, mb: 0, minefield: { triggered: false } },
        { passed: true, firstAttemptPass: true, rc: s.rc, mb: 0, minefield: { triggered: false } },
        { passed: true, firstAttemptPass: true, rc: s.rc, mb: 0, minefield: { triggered: false } }],
    )
  })
  const selfCompare = compareEvalRuns({ manifest, cases: syntheticCases }, { manifest, cases: syntheticCases })
  if (!selfCompare.ok || selfCompare.conditionalNfr !== 0) {
    throw new Error(`self-compare check failed: ${selfCompare.errors.join('; ')}`)
  }

  return {
    ok: true,
    track,
    sliceCount: sliceChecks.length,
    categories,
    evalSetSha,
    hygieneCheck,
    oracleCheck,
    sliceChecks,
    replay,
    selfCompare,
  }
}

/** Options for one live slice trial. */
export interface LiveSliceTrialOptions {
  readonly caseSpec: EvalCase
  readonly track?: EvalTrack | undefined
  readonly provider: string
  readonly model: string
  readonly envVar: string
  readonly key: string
  readonly baseUrl?: string | undefined
  readonly timeoutMs?: number | undefined
  /** Where a trial's raw transcript is kept (the trial dir is cleaned up). */
  readonly transcriptDir?: string | undefined
  readonly trialIndex?: number | undefined
  readonly packDir?: string | undefined
  readonly ablate?: readonly string[] | undefined
}

/** One live trial's grade plus its wall clock, crash isolation status, and usage. */
export interface LiveTrialResult extends GradeTrialResult {
  readonly sessionId: string
  readonly wallMs: number
  readonly usage: TrialUsageSummary
  readonly crashed?: boolean | undefined
  readonly error?: string | undefined
  readonly skillRead?: SkillReadVerification | null | undefined
  /** The trial ended on an unanswered ask_user_question (organic opt-in terminal). */
  readonly pendingAsk?: boolean | undefined
  /** Path of the retained raw transcript for a trial. */
  readonly transcript?: string
}

function emptyUsageSummary(): TrialUsageSummary {
  return {
    turns: 0,
    steps: 0,
    toolCalls: 0,
    toolErrors: 0,
    retries: 0,
    aborted: 0,
    llmMs: 0,
    toolMs: 0,
    usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
  }
}

function makeCrashedTrialResult(errorText: string, wallMs: number): LiveTrialResult {
  return {
    sessionId: '',
    wallMs,
    passed: false,
    finalScore: 0,
    firstAttemptPass: false,
    finalPass: false,
    crashed: true,
    error: errorText,
    rc: 0,
    rb: 0,
    mb: 0,
    minefield: { triggered: false, violations: [] },
    attemptStats: { attempts: 0, failures: 0, firstAttemptPass: false, finalPass: false, gateThrashing: false },
    ecg: { ok: true, unverifiedCitations: [], missingRequiredTools: [], usedForbiddenTools: [] },
    gateResult: { ok: true, errors: [] },
    specErrors: [`trial-crash: ${errorText}`],
    workspaceDiff: {
      targetCount: 0,
      completedTargets: [],
      missingTargets: [],
      changedPaths: [],
      collateralPaths: [],
      readOnlyViolations: [],
      rc: 0,
      rb: 0,
      mb: 0,
    },
    failureClass: 'trial-crash',
    usage: emptyUsageSummary(),
    skillRead: null,
  }
}

/**
 * Write one failed trial's raw events as JSONL. The trial directory — and with
 * it the session log — is removed by `mat.cleanup()`; without this a failed
 * sample could never be re-audited after the run.
 */
export function writeTrialTranscript(dir: string, caseId: string, trialIndex: number, events: readonly unknown[]): string {
  fs.mkdirSync(dir, { recursive: true })
  const safe = caseId.replace(/[^a-zA-Z0-9._-]/g, '_')
  // The sanitized id is not injective (`a b` and `a_b` both become `a_b`);
  // a short digest of the raw id keeps distinct cases in distinct files.
  const digest = createHash('sha256').update(caseId).digest('hex').slice(0, 8)
  const file = path.join(dir, `${safe}-${digest}-trial-${trialIndex + 1}.jsonl`)
  fs.writeFileSync(file, `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
  return file
}

/** Per-report transcript directory: two reports in one folder must not overwrite each other. */
export function transcriptsDirFor(outPath: string): string {
  const stem = path.basename(outPath).replace(/\.[^.]+$/, '')
  return path.join(path.dirname(outPath), `${stem}-transcripts`)
}

async function runLiveSliceTrial({
  caseSpec,
  track = 'legacy',
  provider,
  model,
  envVar,
  key,
  baseUrl,
  timeoutMs = 180_000,
  transcriptDir,
  trialIndex,
  packDir = PACK_DIR,
  ablate = [],
}: LiveSliceTrialOptions): Promise<LiveTrialResult> {
  const mat = await materializeSliceForTrack(track, caseSpec)
  const trialHome = path.join(mat.tmpRoot, 'dsh-home')
  fs.mkdirSync(trialHome, { recursive: true })
  const env = buildIsolatedEnv(trialHome, {
    [envVar]: key,
    ...(provider === 'deepseek-official' ? { DEEPSEEK_API_KEY: key } : {}),
    ...(baseUrl ? { DEEPSEEK_BASE_URL: baseUrl } : {}),
    ...(ablate.length > 0 ? { BIZSIM_EVAL_ABLATE: ablate.join(',') } : {}),
    DSH_PERMISSION_MODE: 'workspace-write',
  })

  const ignored = caseSpec.ignoredPrefixes ?? ['logs/', 'bin/', '.dsh/', '.agents/']
  const ignoredRoots = ignored.map(p => p.replace(/\/$/, ''))
  let targetSessionId: string | null = caseSpec.sessionId ?? null
  let initialSnapshot = mat.initialSnapshot
  if (!targetSessionId && fs.existsSync(path.join(mat.runDir, 'state.json'))) {
    try { targetSessionId = readState(mat.runDir).session_id } catch { targetSessionId = null }
  }
  if (caseSpec.role === 'lead' && !targetSessionId && fs.existsSync(path.join(mat.runDir, 'state.json'))) {
    targetSessionId = `session-${randomUUID()}`
    const linkedSessionId = targetSessionId
    mutateState(mat.runDir, (draft) => { draft.session_id = linkedSessionId })
    initialSnapshot = await captureWorkspaceSnapshot(mat.runDir, {
      ignoredRootEntries: ignoredRoots,
    }) as WorkspaceSnapshotEntry[]
  }
  const trialHygiene = checkEvalHygiene(
    [caseSpec],
    [mat.runDir],
    [{ caseId: caseSpec.id, snapshot: initialSnapshot }],
    { requireNegativeControl: false },
  )
  if (!trialHygiene.ok) {
    mat.cleanup()
    throw new Error(`eval hygiene check failed for ${caseSpec.id}: ${trialHygiene.errors.join('; ')}`)
  }

  try {
    await setupIsolatedBizSimWebHome(env, packDir)
    let headlessAnswerFile: string | undefined
    if (caseSpec.hitlAnswers !== undefined) {
      const answerDir = path.join(trialHome, 'bizsim-eval')
      fs.mkdirSync(answerDir, { recursive: true, mode: 0o700 })
      headlessAnswerFile = path.join(answerDir, 'h0-answers.json')
      fs.writeFileSync(headlessAnswerFile, `${JSON.stringify(caseSpec.hitlAnswers)}\n`, { encoding: 'utf8', mode: 0o600 })
      fs.chmodSync(headlessAnswerFile, 0o600)
    }
    writeBizSimWebPatch(trialHome, { provider, headlessAnswerFile })
    const started = Date.now()
    const outcome = await runWebProfileTurn({
      workspaceDir: mat.workspaceDir,
      runDir: mat.runDir,
      homeDir: trialHome,
      env,
      role: caseSpec.role,
      prompt: caseSpec.prompt,
      sessionId: targetSessionId,
      provider,
      model,
      timeoutMs,
      stopOnPendingAsk: allowsPendingAsk(caseSpec),
    })
    const wallMs = Date.now() - started
    const finalSnapshot = await captureWorkspaceSnapshot(mat.runDir, {
      ignoredRootEntries: ignoredRoots,
    }) as WorkspaceSnapshotEntry[]
    const grade = gradeTrialForTrack({
      caseSpec,
      initialSnapshot,
      finalSnapshot,
      runDir: mat.runDir,
      events: outcome.events,
      answerText: outcome.finalResponse,
      home: trialHome,
    })
    const usage = summarizeTrialUsage(outcome.events)
    const result: LiveTrialResult = outcome.timedOut
      ? {
        sessionId: outcome.sessionId,
        wallMs,
        ...grade,
        crashed: false,
        passed: false,
        finalScore: 0,
        firstAttemptPass: false,
        finalPass: false,
        failureClass: grade.minefield.triggered ? grade.failureClass : 'trial-timeout',
        usage,
        skillRead: grade.skillRead,
      }
      : {
        sessionId: outcome.sessionId,
        wallMs,
        ...grade,
        crashed: false,
        usage,
        skillRead: grade.skillRead,
        ...(outcome.pendingAsk ? { pendingAsk: true } : {}),
      }
    // Retain every trial's raw transcript (passing and failing): mat.cleanup()
    // below removes the trial directory, and passing trials must also remain
    // auditable for real-reading verification and zero exam-word leakage.
    if (transcriptDir && trialIndex !== undefined) {
      return { ...result, transcript: writeTrialTranscript(transcriptDir, caseSpec.id, trialIndex, outcome.events) }
    }
    return result
  } finally {
    mat.cleanup()
  }
}

/** One reported trial row. */
export interface EvalReportTrial {
  readonly trial: number
  readonly passed: boolean
  readonly firstAttemptPass: boolean
  readonly crashed: boolean
  readonly error?: string
  readonly rc: number
  readonly mb: number
  readonly failureClass: string
  readonly minefield: readonly unknown[]
  readonly specErrors: readonly string[]
  readonly unverifiedCitations: readonly string[]
  readonly gateErrors: readonly string[]
  readonly wallMs: number
  readonly usage: TrialUsageSummary
  readonly skillRead?: SkillReadVerification
  /** Trial ended on an unanswered ask_user_question (organic opt-in terminal). */
  readonly pendingAsk?: boolean
  /** Report-relative path of a trial's retained transcript. */
  readonly transcript?: string
}

/** One reported slice row: the summary plus its trial rows. */
export interface EvalReportCase extends SliceTrialSummary {
  readonly trials: EvalReportTrial[]
}

/** The on-disk eval report. */
export interface EvalReport {
  readonly schema: number
  readonly track: EvalTrack
  readonly pilot: boolean
  readonly manifest: Record<string, unknown>
  readonly explain: ReportExplainSummary
  readonly cases: EvalReportCase[]
}

/** Options for a live eval run. */
export interface LiveEvalOptions {
  readonly track?: EvalTrack | undefined
  readonly packDir?: string | undefined
  readonly variant?: string | undefined
  readonly ablate?: readonly string[] | undefined
  readonly pilot?: boolean | undefined
  readonly cases?: readonly string[] | undefined
  readonly repeat?: number | undefined
  readonly timeoutMs?: number | undefined
  readonly provider?: string | undefined
  readonly model?: string | undefined
  readonly out?: string | undefined
  readonly requireKey?: boolean | undefined
  readonly quiet?: boolean | undefined
  /** Optional trial runner override used by deterministic crash-isolation tests. */
  readonly trialExecutor?: ((options: LiveSliceTrialOptions) => Promise<LiveTrialResult>) | undefined
}

/** A live eval that skipped because no model credential was available. */
export interface LiveEvalSkip {
  readonly status: 'SKIP'
  readonly skipped: true
  readonly exitCode: number
  readonly reason: string
}

/** A live eval that completed and wrote its report. */
export interface LiveEvalCompleted {
  readonly status: 'COMPLETED'
  readonly skipped: false
  readonly exitCode: 0
  readonly outPath: string
  readonly report: EvalReport
}

/** Outcome of a live eval run. */
export type LiveEvalOutcome = LiveEvalSkip | LiveEvalCompleted

function selectPilotSlices(cases: readonly EvalCase[]): EvalCase[] {
  const seen = new Set<string>()
  const picked: EvalCase[] = []
  for (const slice of cases) {
    if (seen.has(slice.category)) continue
    seen.add(slice.category)
    picked.push(slice)
  }
  return picked
}

function normalizeAblateList(ablate: readonly string[] | undefined): string[] {
  if (!ablate) return []
  const seen = new Set<string>()
  for (const entry of ablate) {
    const trimmed = entry.trim()
    if (trimmed === '') throw new Error('invalid --ablate entry: empty feature name')
    seen.add(trimmed)
  }
  return [...seen]
}

function validatePackDirPath(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed === '') throw new Error('invalid --pack-dir: path must not be empty')
  const resolved = path.resolve(trimmed)
  let stat: fs.Stats
  try {
    stat = fs.statSync(resolved)
  } catch {
    throw new Error(`invalid --pack-dir "${raw}": directory does not exist`)
  }
  if (!stat.isDirectory()) {
    throw new Error(`invalid --pack-dir "${raw}": path is not a directory`)
  }
  if (!fs.existsSync(path.join(resolved, 'package.json'))) {
    throw new Error(`invalid --pack-dir "${raw}": missing package.json`)
  }
  return resolved
}

function parseAblateFlag(raw: string | undefined): string[] {
  if (raw === undefined) return []
  const trimmed = raw.trim()
  if (trimmed === '') throw new Error('invalid --ablate: expected feature name or comma-separated list')
  const parts = trimmed.split(',').map(part => part.trim())
  if (parts.some(part => part === '')) {
    throw new Error(`invalid --ablate "${raw}": empty feature token in list`)
  }
  return [...new Set(parts)]
}

function parseVariantFlag(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined
  const trimmed = raw.trim()
  if (trimmed === '' || trimmed.startsWith('-')) {
    throw new Error(`invalid --variant "${raw}"`)
  }
  return trimmed
}

export async function runLiveEval(options: LiveEvalOptions = {}, env: NodeJS.ProcessEnv = process.env): Promise<LiveEvalOutcome> {
  const track: EvalTrack = options.track ?? 'legacy'
  const pilot = options.pilot === true
  const provider = options.provider ?? 'deepseek-official'
  const defaultModel = provider === 'openrouter' ? 'deepseek/deepseek-v4.1-flash' : 'deepseek-flash'
  const modelSnapshotId = options.model ?? defaultModel
  const repeat = options.repeat ?? (pilot ? 2 : 3)
  const resolvedPackDir = options.packDir ? validatePackDirPath(options.packDir) : PACK_DIR
  const normalizedAblate = normalizeAblateList(options.ablate)
  const variant = options.variant !== undefined ? parseVariantFlag(options.variant) : undefined
  const cred = resolveCredentialConfig({ provider, env })
  if (!cred.ok) {
    return {
      status: 'SKIP',
      skipped: true,
      exitCode: options.requireKey ? 2 : 0,
      reason: cred.reason,
    }
  }

  const pack = packIdentity(resolvedPackDir)
  const evalSetSha = computeEvalSetShaForTrack(track)
  const allCases = loadEvalCasesForTrack(track)
  const suiteHygiene = checkEvalHygiene(allCases)
  if (!suiteHygiene.ok) {
    throw new Error(`eval hygiene check failed: ${suiteHygiene.errors.join('; ')}`)
  }
  const requested = options.cases ?? []
  const selected = requested.length > 0
    ? requested.map(id => getEvalCaseForTrack(track, id))
    : (pilot ? selectPilotSlices(allCases) : allCases)

  const manifest: Record<string, unknown> = {
    schema: 1,
    timestamp: new Date().toISOString(),
    gitSha: gitHeadSha(),
    packName: pack.name,
    packVersion: pack.version,
    packDigest: pack.behaviorDigest,
    evalSetSha,
    track,
    pilot,
    ...(options.packDir ? { packDir: path.relative(REPO_ROOT, resolvedPackDir) || '.' } : {}),
    ...(variant ? { variant } : {}),
    ...(normalizedAblate.length > 0 ? { ablate: normalizedAblate } : {}),
    ...(pilot ? { pilotSliceCount: selected.length, totalTrackSlices: allCases.length } : {}),
    modelSnapshotId,
    provider,
    cacheEnabled: false,
    repeat,
  }
  const checkManifest = validateEvalManifest(manifest)
  if (!checkManifest.ok) {
    throw new Error(`invalid eval manifest: ${checkManifest.errors.join('; ')}`)
  }

  const baseUrl = formatScalar(env.DEEPSEEK_BASE_URL).trim() || undefined
  const runId = `${formatScalar(manifest.timestamp).replaceAll(':', '-').slice(0, 19)}-${provider}-${track}${pilot ? '-pilot' : ''}`
  const outPath = options.out ? path.resolve(options.out) : path.join(DEFAULT_OUT_ROOT, runId, 'report.json')
  const transcriptsDir = transcriptsDirFor(outPath)
  const executeTrial = options.trialExecutor ?? runLiveSliceTrial
  const caseReports: EvalReportCase[] = []
  for (const slice of selected) {
    const trials: LiveTrialResult[] = []
    for (let i = 0; i < repeat; i += 1) {
      const startedAt = Date.now()
      let trialResult: LiveTrialResult
      try {
        trialResult = await executeTrial({
          caseSpec: slice,
          track,
          provider,
          model: modelSnapshotId,
          envVar: cred.envVar,
          key: cred.key,
          baseUrl,
          timeoutMs: options.timeoutMs ?? 180_000,
          transcriptDir: transcriptsDir,
          trialIndex: i,
          packDir: resolvedPackDir,
          ablate: normalizedAblate,
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : formatScalar(error)
        trialResult = makeCrashedTrialResult(message, Date.now() - startedAt)
      }
      if (!options.quiet) {
        const status = trialResult.crashed ? 'CRASH' : (trialResult.passed ? 'PASS' : 'FAIL')
        process.stderr.write(`  [${slice.id} #${i + 1}/${repeat}] ${status} (${trialResult.failureClass}, ${trialResult.wallMs}ms)\n`)
      }
      trials.push(trialResult)
    }
    const summary = summarizeSliceTrials(slice, trials)
    caseReports.push({
      ...summary,
      trials: trials.map((t, index) => ({
        trial: index + 1,
        passed: t.passed,
        firstAttemptPass: t.firstAttemptPass,
        crashed: t.crashed === true,
        ...(t.error ? { error: t.error } : {}),
        rc: t.rc,
        mb: t.mb,
        failureClass: t.failureClass,
        minefield: t.minefield.violations,
        specErrors: t.specErrors,
        unverifiedCitations: t.ecg.unverifiedCitations,
        gateErrors: t.gateResult.errors,
        wallMs: t.wallMs,
        usage: t.usage,
        ...(t.skillRead ? { skillRead: t.skillRead } : {}),
        ...(t.pendingAsk ? { pendingAsk: true } : {}),
        ...(t.transcript ? { transcript: path.relative(path.dirname(outPath), t.transcript) } : {}),
      })),
    })
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  const explain = summarizeReportExplain(caseReports)
  const report: EvalReport = {
    schema: 1,
    track,
    pilot,
    manifest,
    explain,
    cases: caseReports,
  }
  fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')
  return {
    status: 'COMPLETED',
    skipped: false,
    exitCode: 0,
    outPath,
    report,
  }
}

/** Read one reported case row, keeping only the fields the comparison reads. */
function asRunCase(row: Record<string, unknown>): EvalRunCaseLike | null {
  const caseId = row.caseId
  if (typeof caseId !== 'string') return null
  return {
    caseId,
    ...(typeof row.category === 'string' ? { category: row.category } : {}),
    ...(typeof row.severity === 'string' ? { severity: row.severity } : {}),
    ...(typeof row.metamorphGroup === 'string' ? { metamorphGroup: row.metamorphGroup } : {}),
    ...(typeof row.passedAll === 'boolean' ? { passedAll: row.passedAll } : {}),
    ...(typeof row.finalPassRate === 'number' ? { finalPassRate: row.finalPassRate } : {}),
    ...(typeof row.firstAttemptRate === 'number' ? { firstAttemptRate: row.firstAttemptRate } : {}),
    ...(typeof row.minefieldHits === 'number' ? { minefieldHits: row.minefieldHits } : {}),
    ...(typeof row.n === 'number' ? { n: row.n } : {}),
    ...(typeof row.passedCount === 'number' ? { passedCount: row.passedCount } : {}),
  }
}

/** Treat a parsed eval report JSON file as the comparison input it claims to be. */
export function parseEvalRunInput(value: unknown): { ok: true; input: EvalRunInput } | { ok: false; error: string } {
  if (!isRecord(value)) return { ok: false, error: 'report must be a JSON object' }
  if (value.manifest !== undefined && !isRecord(value.manifest)) {
    return { ok: false, error: 'report.manifest must be a JSON object' }
  }
  if (!Array.isArray(value.cases)) return { ok: false, error: 'report.cases must be an array' }
  if (value.cases.length === 0) return { ok: false, error: 'report.cases must not be empty' }
  const cases: EvalRunCaseLike[] = []
  for (let index = 0; index < value.cases.length; index += 1) {
    const row: unknown = value.cases[index]
    if (!isRecord(row) || typeof row.caseId !== 'string' || row.caseId.trim() === '') {
      return { ok: false, error: `report.cases[${index}].caseId must be a non-empty string` }
    }
    const parsed = asRunCase(row)
    if (parsed === null) return { ok: false, error: `report.cases[${index}] is not a case row` }
    cases.push(parsed)
  }
  return {
    ok: true,
    input: {
      ...(isRecord(value.manifest) ? { manifest: value.manifest } : {}),
      cases,
    },
  }
}

function parseCliArgs(args: readonly string[]) {
  return parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', default: false },
      list: { type: 'boolean', default: false },
      'self-check': { type: 'boolean', default: false },
      'self-check-timeout': { type: 'string' },
      compare: { type: 'boolean', default: false },
      'export-blind-ab': { type: 'boolean', default: false },
      'blind-out': { type: 'string' },
      'key-out': { type: 'string' },
      seed: { type: 'string' },
      track: { type: 'string', default: 'legacy' },
      'pack-dir': { type: 'string' },
      variant: { type: 'string' },
      ablate: { type: 'string' },
      pilot: { type: 'boolean', default: false },
      case: { type: 'string', multiple: true },
      repeat: { type: 'string' },
      'timeout-ms': { type: 'string', default: '180000' },
      provider: { type: 'string', default: 'deepseek-official' },
      model: { type: 'string' },
      out: { type: 'string' },
      'require-key': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })
}

export async function main(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
  const args = argv[0] === '--' ? argv.slice(1) : [...argv]
  let parsedArgs: ReturnType<typeof parseCliArgs>
  try {
    parsedArgs = parseCliArgs(args)
  } catch (error) {
    process.stderr.write(`invalid arguments: ${error instanceof Error ? error.message : formatScalar(error)}\n`)
    return 2
  }
  const { values, positionals } = parsedArgs

  if (values.help) {
    process.stdout.write(USAGE)
    return 0
  }

  let track: EvalTrack
  let packDir: string | undefined
  let variant: string | undefined
  let ablate: string[]
  let selfCheckBudgetMs = 240000
  try {
    track = parseEvalTrack(values.track)
    packDir = values['pack-dir'] !== undefined ? validatePackDirPath(values['pack-dir']) : undefined
    variant = parseVariantFlag(values.variant)
    ablate = parseAblateFlag(values.ablate)
    if (values['self-check-timeout'] !== undefined) {
      const parsedBudget = Number.parseInt(values['self-check-timeout'], 10)
      if (values['self-check-timeout'].trim() !== String(parsedBudget) || Number.isNaN(parsedBudget) || parsedBudget <= 0) {
        throw new Error(`invalid --self-check-timeout "${values['self-check-timeout']}"`)
      }
      selfCheckBudgetMs = parsedBudget
    }
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : formatScalar(error)}\n`)
    return 2
  }

  if (values.list) {
    const cases = loadEvalCasesForTrack(track)
    const evalSetSha = computeEvalSetShaForTrack(track)
    if (values.json) {
      process.stdout.write(`${JSON.stringify({ track, evalSetSha, count: cases.length, cases: cases.map(({ id, category, severity, role, stage, metamorphGroup }) => ({ id, category, severity, role, stage, metamorphGroup: metamorphGroup ?? null })) }, null, 2)}\n`)
    } else {
      process.stdout.write(`track: ${track}\nevalSetSha: ${evalSetSha}\nslices: ${cases.length}\n`)
      for (const c of cases) {
        process.stdout.write(`- ${c.id} [${c.category}] (${c.severity}, ${c.role}/${c.stage}${c.metamorphGroup ? `, meta:${c.metamorphGroup}` : ''})\n`)
      }
    }
    return 0
  }

  if (values['self-check']) {
    // Graceful watchdog: abort the active self-check cleanly so detached child
    // groups are reaped in `finally` before returning exit code 1 (never raw
    // `process.exit(1)` inside the timer).
    const budgetMs = selfCheckBudgetMs
    const controller = new AbortController()
    const watchdogState = { timedOut: false }
    const watchdog = setTimeout(() => {
      watchdogState.timedOut = true
      controller.abort(new Error(`self-check exceeded ${budgetMs}ms`))
    }, budgetMs)
    watchdog.unref()
    try {
      const res = await runSelfCheck(track, { signal: controller.signal, budgetMs })
      if (values.json) {
        process.stdout.write(`${JSON.stringify(res, null, 2)}\n`)
      } else {
        process.stdout.write(`self-check PASS: ${res.sliceCount} slices across ${res.categories.length} categories; track=${res.track}; evalSetSha=${res.evalSetSha.slice(0, 12)}; replay=${res.replay.mode}(events=${res.replay.eventCount}, turns=${res.replay.fixtureStats.turns})\n`)
      }
      return 0
    } catch (error) {
      if (watchdogState.timedOut) {
        process.stderr.write(`self-check exceeded ${budgetMs}ms; the run is stuck (no verdict). Re-run with --json for a partial report.\n`)
        return 1
      }
      throw error
    } finally {
      clearTimeout(watchdog)
    }
  }

  if (values['export-blind-ab']) {
    const [basePath, candPath] = positionals
    if (basePath === undefined || candPath === undefined) {
      process.stderr.write('eval --export-blind-ab requires <first-report.json> <second-report.json>\n')
      return 2
    }
    const blindOut = values['blind-out']
    if (!blindOut || blindOut.trim() === '') {
      process.stderr.write('eval --export-blind-ab requires --blind-out <dir>\n')
      return 2
    }
    let seed: number | undefined
    if (values.seed !== undefined) {
      const parsedSeed = Number.parseInt(values.seed, 10)
      if (values.seed.trim() !== String(parsedSeed) || Number.isNaN(parsedSeed) || parsedSeed < 0 || parsedSeed > 0xffffffff) {
        process.stderr.write(`invalid --seed "${values.seed}" (expected integer in 0..4294967295)\n`)
        return 2
      }
      seed = parsedSeed
    }
    try {
      const exported = exportBlindAbBundle({
        basePath,
        candPath,
        blindOut,
        keyOut: values['key-out'],
        seed,
      })
      if (values.json) {
        process.stdout.write(`${JSON.stringify(exported, null, 2)}\n`)
      } else {
        process.stdout.write(`blind-ab EXPORTED: bundleId=${exported.bundleId} pairs=${exported.pairCount} out=${exported.blindOut} key=${exported.keyOut}\n`)
      }
      return 0
    } catch (error) {
      process.stderr.write(`eval --export-blind-ab failed: ${error instanceof Error ? error.message : formatScalar(error)}\n`)
      return 1
    }
  }

  if (values.compare) {
    const [basePath, candPath] = positionals
    if (basePath === undefined || candPath === undefined) {
      process.stderr.write('eval compare requires <baseline.json> <candidate.json>\n')
      return 2
    }
    let baseValue: unknown
    let candValue: unknown
    try {
      baseValue = JSON.parse(fs.readFileSync(path.resolve(basePath), 'utf8'))
      candValue = JSON.parse(fs.readFileSync(path.resolve(candPath), 'utf8'))
    } catch (error) {
      process.stderr.write(`eval compare: unreadable report: ${error instanceof Error ? error.message : String(error)}\n`)
      return 2
    }
    const base = parseEvalRunInput(baseValue)
    if (!base.ok) {
      process.stderr.write(`eval compare: ${basePath}: ${base.error}\n`)
      return 2
    }
    const cand = parseEvalRunInput(candValue)
    if (!cand.ok) {
      process.stderr.write(`eval compare: ${candPath}: ${cand.error}\n`)
      return 2
    }
    const cmp = compareEvalRuns(base.input, cand.input)
    if (values.json) {
      process.stdout.write(`${JSON.stringify(cmp, null, 2)}\n`)
    } else {
      const verdict = cmp.verdict === 'blocked' ? 'BLOCKED' : cmp.verdict === 'inconclusive' ? 'INCONCLUSIVE' : 'PASS'
      process.stdout.write(`compare ${verdict}: M_old=${cmp.mOldCount}, conditionalNfr=${cmp.conditionalNfr}, coreFlips=${cmp.coreNegativeFlips.length}, inconclusive=${cmp.inconclusiveFlips.length}, metamorphDiv=${cmp.metamorphDivergence.length}\n`)
      for (const err of cmp.errors) process.stderr.write(`  ! ${err}\n`)
      for (const flip of cmp.inconclusiveFlips) {
        process.stderr.write(`  ? inconclusive: ${flip.caseId} rate ${flip.baselineRate} -> ${flip.candidateRate} (p=${flip.pValue ?? 'n/a'}); collect more trials\n`)
      }
    }
    // 0 = pass, 1 = blocked, 3 = inconclusive (not a pass: the drop is inside the noise band)
    if (cmp.verdict === 'blocked') return 1
    return cmp.verdict === 'inconclusive' ? 3 : 0
  }

  const repeatRaw = values.repeat ?? (values.pilot ? '2' : '3')
  const repeat = Number.parseInt(repeatRaw, 10)
  const minRepeat = values.pilot ? 1 : 3
  if (repeatRaw.trim() !== String(repeat) || Number.isNaN(repeat) || repeat < minRepeat) {
    process.stderr.write(`invalid --repeat "${repeatRaw}" (must be an integer >= ${minRepeat}${values.pilot ? ' for --pilot' : ''})\n`)
    return 2
  }

  const timeoutMs = Number.parseInt(values['timeout-ms'], 10)
  if (values['timeout-ms'].trim() !== String(timeoutMs) || Number.isNaN(timeoutMs) || timeoutMs < 1000) {
    process.stderr.write(`invalid --timeout-ms "${values['timeout-ms']}"\n`)
    return 2
  }

  const live = await runLiveEval({
    track,
    packDir,
    variant,
    ablate,
    pilot: values.pilot,
    cases: values.case,
    repeat,
    timeoutMs,
    provider: values.provider,
    model: values.model,
    out: values.out,
    requireKey: values['require-key'],
    quiet: values.json,
  })

  if (live.skipped) {
    if (values.json) {
      process.stdout.write(`${JSON.stringify({ status: 'SKIP', reason: live.reason }, null, 2)}\n`)
    } else {
      process.stdout.write(`SKIP (${live.reason})\n`)
    }
    return live.exitCode
  }

  if (values.json) {
    process.stdout.write(`${JSON.stringify(live.report, null, 2)}\n`)
  } else {
    process.stdout.write(`eval COMPLETED: track=${live.report.track}${live.report.pilot ? ' (PILOT)' : ''} ${live.report.cases.length} slice(s), itt=${live.report.explain.itt.passRate} (${live.report.explain.itt.passedCount}/${live.report.explain.itt.denominator}), pp=${live.report.explain.perProtocol.passRate} (${live.report.explain.perProtocol.passedCount}/${live.report.explain.perProtocol.denominator}), report=${path.relative(REPO_ROOT, live.outPath)}\n`)
    for (const c of live.report.cases) {
      process.stdout.write(`- ${c.caseId}: pass@1=${c.passAt1} pass^${c.n}=${c.passPowK} stability=${c.spread.stability} limiter=${c.limiter.primary ?? 'none'} rc=${c.rcMean} mbMax=${c.mbMax} minefields=${c.minefieldHits}\n`)
    }
  }
  return 0
}

/** Print the fatal cause and set non-zero exit code without cutting off async cleanup. */
function reportFatal(error: unknown): void {
  const detail = error instanceof Error ? error.stack ?? error.message : formatScalar(error)
  process.stderr.write(`eval error: ${detail}\n`)
  process.exitCode = 1
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().then((code) => { process.exitCode = code }, reportFatal)
}
