#!/usr/bin/env node
/**
 * L3.5 DSH-native BizSim Agent stage-slice evaluation runner.
 *
 * Modes:
 *   --list                    List registered slices and evalSetSha
 *   --self-check              Keyless oracle, 19-slice Gold/No-op calibration, and DSH replay smoke
 *   --compare <base> <cand>   Compare two JSON reports (conditional NFR, core flips, metamorphic drift)
 *   [default]                 Run selected slices via DeepSeekHarness (skips exit 0 if uncredentialed)
 */
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { DeepSeekHarness } from '../../vendor/dsh/packages/sdk/client/lib/index.js'
import type { RunResult } from '../../vendor/dsh/packages/sdk/client/lib/types/index.js'
import { assertSessionFixtureVersion, captureWorkspaceSnapshot } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/index.js'
import type { WorkspaceSnapshotEntry } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/types/index.js'
import { errorMessage, formatScalar } from '../../checks/gates/lib.ts'
import { packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.ts'
import { readEvents } from '../../packages/bizsim-pack/src/lib/session-log.ts'
import { readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { applyGoldSimulation, computeEvalSetSha, getEvalCase, loadEvalCases, materializeSlice, REPO_ROOT, type EvalCase } from './fixtures.ts'
import { gradeTrial, selfCheckOracle, type GradeTrialResult, type SelfCheckOracleResult } from './oracle.ts'
import {
  compareEvalRuns,
  summarizeSliceTrials,
  summarizeTrialUsage,
  validateEvalManifest,
  type EvalComparison,
  type EvalRunCaseLike,
  type EvalRunInput,
  type SliceTrialSummary,
  type TrialUsageSummary,
} from './stats.ts'

const req = createRequire(path.join(REPO_ROOT, 'package.json'))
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
  --case <id>                Run only the named slice id (repeatable)
  --repeat <n>               Trials per slice (default: 3; must be >= 3)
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
    BSIM_INHERIT_CREDENTIALS: '0',
    ...extraEnv,
  }
  return clean
}

function resolvedDshNodeArgs(extraArgs: readonly string[]): string[] {
  if (fs.existsSync(BUILT_DSH_BIN)) return [BUILT_DSH_BIN, ...extraArgs]
  return ['--import', 'tsx/esm', SOURCE_DSH_BIN, ...extraArgs]
}

function resolvedDshBinForSdk(): string | undefined {
  return fs.existsSync(BUILT_DSH_BIN) ? BUILT_DSH_BIN : undefined
}

function runDshSetup(
  _homeDir: string,
  _profile: string,
  env: NodeJS.ProcessEnv,
  extraArgs: readonly string[] = [],
): ReturnType<typeof spawnSync> {
  const res = spawnSync(process.execPath, resolvedDshNodeArgs(extraArgs), {
    cwd: REPO_ROOT,
    env,
    encoding: 'utf8',
    timeout: 30_000,
  })
  if (res.status !== 0) {
    throw new Error(`dsh ${extraArgs.join(' ')} failed (${res.status}): ${(res.stderr || res.stdout || '').slice(0, 400)}`)
  }
  return res
}

function setupIsolatedSdkHome(homeDir: string, env: NodeJS.ProcessEnv): void {
  runDshSetup(homeDir, 'bizsim-sdk', env, ['--profile', 'bizsim-sdk', '--from-default-profile', 'sdk', '--dump-config'])
  runDshSetup(homeDir, 'bizsim-sdk', env, ['plugin', '--profile', 'bizsim-sdk', 'add', `link:${PACK_DIR}`])
}

/** The subset of `js-yaml` this runner uses; the package ships no types. */
interface JsYamlModule {
  load(text: string, options: { readonly schema: unknown }): unknown
  dump(value: unknown): string
}

/** The one value imported from the vendored include plugin; the specifier is dynamic. */
interface IncludeModule {
  readonly entryListSchema: unknown
}

/** One host-plane patch row in the generated role patch. */
interface RolePatchRow {
  readonly id: string
  readonly name?: string
  readonly disabled?: boolean
  readonly config?: Record<string, unknown>
}

/**
 * Translate a shipped BizSim preset (`presets/<role>/preset.patch.yml`) into
 * a Cordis host-plane patch array for the DSH SDK server (`createSession` runs
 * on the host plane without binding agent-preset-registry presets).
 */
export async function buildRoleHostPatchYaml(role = 'lead'): Promise<string> {
  const targetRole = role === 'validator' ? 'validator' : role === 'analyst' ? 'analyst' : 'lead'
  const presetPath = path.join(PACK_DIR, 'presets', targetRole, 'preset.patch.yml')
  const yaml = req(req.resolve('js-yaml', { paths: [REPO_ROOT, path.join(REPO_ROOT, 'vendor/dsh')] })) as JsYamlModule
  const includeModule = await import(pathToFileURL(path.join(REPO_ROOT, 'vendor/dsh/vendor/include/lib/index.js')).href) as IncludeModule
  const parsed = yaml.load(fs.readFileSync(presetPath, 'utf8'), { schema: includeModule.entryListSchema })
  const rootEntries = listOf(parsed)
  const insertRows = listOf(recordOf(rootEntries[0]).insert)
  const presetEntry = recordOf(insertRows[0])
  const entryConfig = recordOf(presetEntry.config)
  const plugins: Array<Record<string, unknown>> = listOf(entryConfig.plugins).map(recordOf)
  const byId = new Map<unknown, Record<string, unknown>>(plugins.map((plugin): [unknown, Record<string, unknown>] => [plugin.id, plugin]))
  const skillsDir = path.join(PACK_DIR, 'presets', targetRole, 'skills')

  const patchRows: RolePatchRow[] = []
  const personaPrefix = recordOf(byId.get('persona')?.config).prefix
  if (typeof personaPrefix === 'string' && personaPrefix.trim()) {
    patchRows.push({
      id: 'system-prompt',
      config: {
        personaPrefix: `You are an AI agent powered by DeepSeek Harness.\n\n${personaPrefix}`,
      },
    })
  }
  patchRows.push({
    id: 'agent-instructions',
    config: { maxBytes: recordOf(byId.get('agent-instructions')?.config).maxBytes ?? 65536 },
  })
  patchRows.push({
    id: 'skill-filesystem',
    config: { includeDefaultRoots: false, bundledSkillDir: skillsDir },
  })

  // Always suppress SDK coding/office/schedule/team/plugin extras outside the target BizSim role preset.
  const disableAlways = [
    'skill-office',
    'tool-office',
    'tool-schedule',
    'tool-plugin-manager',
    'tool-agent-team',
    'tool-workflow',
    'workflow-ptc',
    'ptc-runtime',
    'tool-subagent',
    'tool-subagent-fork',
    'tool-subagent-control',
  ]
  for (const id of disableAlways) patchRows.push({ id, disabled: true })

  const optionalHostTools = ['tool-bash', 'tool-pwsh', 'tool-jobs', 'tool-web', 'tool-goal', 'tool-todo', 'tool-fs-search']
  for (const id of optionalHostTools) {
    const allowed = id === 'tool-pwsh' || id === 'tool-jobs' ? byId.has('tool-bash') : byId.has(id)
    if (!allowed) patchRows.push({ id, disabled: true })
  }

  // DSH 0.2.2 sdk-app mounts `tool-ask-user` and `present` directly; override or disable by id.
  if (byId.has('tool-ask-user')) {
    patchRows.push({
      id: 'tool-ask-user',
      name: '@deepseek-ai/dsh-tool-ask-user',
      config: { mode: 'timed', timeout: 8 },
    })
  } else {
    patchRows.push({ id: 'tool-ask-user', disabled: true })
  }
  if (!byId.has('tool-present')) {
    patchRows.push({ id: 'present', disabled: true })
  }

  return yaml.dump(patchRows)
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

/** Options for one role replay. */
interface RoleReplayOptions {
  readonly role: string
  readonly replayTmp: string
  readonly replayHome: string
  readonly replayWork: string
  readonly env: NodeJS.ProcessEnv
  readonly replayPatch: string
}

/** One role replay outcome: the SDK result plus its observed surface. */
interface RoleReplayOutcome {
  readonly result: RunResult
  readonly surface: ReplaySurface
}

async function runOneRoleReplay({
  role,
  replayTmp,
  replayHome,
  replayWork,
  env,
  replayPatch,
}: RoleReplayOptions): Promise<RoleReplayOutcome> {
  const rolePatch = path.join(replayTmp, `role-${role}.patch.yml`)
  fs.writeFileSync(rolePatch, await buildRoleHostPatchYaml(role), 'utf8')
  const dshBin = resolvedDshBinForSdk()
  const harness = new DeepSeekHarness({
    cwd: replayWork,
    dshHome: replayHome,
    ...(dshBin !== undefined ? { dshBin } : {}),
    profile: 'bizsim-sdk',
    patches: [rolePatch, replayPatch],
    env,
    provider: 'deepseek-official',
    model: 'deepseek-v4-flash',
    initializeTimeoutMs: 15_000,
    requestTimeoutMs: 30_000,
  })
  try {
    const result = await harness.run('Reply with exactly: BIZSIM-LEAD-RECORD-OK. Do not read files, call tools, or ask questions.', {})
    return { result, surface: inspectReplaySurface(result.events) }
  } finally {
    await harness.close()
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

async function runDshReplaySmoke(): Promise<ReplaySmokeReport> {
  // 1. Validate canonical DSH session v4 fixture via @deepseek-ai/dsh-session-snapshot + stats folding.
  const fixtureRaw = fs.readFileSync(REPLAY_FIXTURE, 'utf8')
  const persistedVersion = Number(assertSessionFixtureVersion(path.basename(REPLAY_FIXTURE), fixtureRaw))
  const fixtureEvents = readEvents(REPLAY_FIXTURE)
  const foldedStats = summarizeTrialUsage(fixtureEvents)
  if (foldedStats.turns < 1 || foldedStats.steps < 1) {
    throw new Error(`session fixture stats folding failed: ${JSON.stringify(foldedStats)}`)
  }

  // 2. Drive keyless DSH SDK runtime turns with host-plane BizSim Lead & Validator composition.
  const replayTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-eval-replay-'))
  const replayHome = path.join(replayTmp, 'dsh-home')
  const replayWork = path.join(replayTmp, 'workspace')
  fs.mkdirSync(replayHome, { recursive: true })
  fs.mkdirSync(path.join(replayWork, 'runs'), { recursive: true })

  const env = buildIsolatedEnv(replayHome)
  try {
    setupIsolatedSdkHome(replayHome, env)
    const replayPatch = path.join(replayTmp, 'replay.patch.yml')
    const replayPkg = path.join(REPO_ROOT, 'vendor/dsh/packages/test-support/llm-replay/lib/index.js')
    fs.writeFileSync(
      replayPatch,
      [
        '- id: llm-deepseek',
        '  disabled: true',
        '- insert:',
        '    - id: llm-replay',
        `      name: ${JSON.stringify(pathToFileURL(replayPkg).href)}`,
        '      config:',
        '        providers:',
        '          - id: deepseek-official',
        `        file: ${JSON.stringify(REPLAY_FIXTURE)}`,
        '',
      ].join('\n'),
      'utf8',
    )

    const leadRun = await runOneRoleReplay({ role: 'lead', replayTmp, replayHome, replayWork, env, replayPatch })
    if (!leadRun.surface.systemText.includes('BizSim 推演主编')) {
      throw new Error('replay lead system/message missing BizSim Lead persona')
    }
    // Host-composed `bash` is absent on keyless macOS with no plugin-load error,
    // and that miss does not reproduce locally. This gate checks the BizSim
    // surface, not the host shell.
    for (const requiredTool of ['ask_user_question', 'present', 'read']) {
      if (!leadRun.surface.toolNames.includes(requiredTool)) {
        throw new Error(`replay lead request/header missing tool "${requiredTool}"; tools=[${leadRun.surface.toolNames.join(', ')}]`)
      }
    }

    const validatorRun = await runOneRoleReplay({ role: 'validator', replayTmp, replayHome, replayWork, env, replayPatch })
    if (!validatorRun.surface.systemText.includes('BizSim 的独立验证者')) {
      throw new Error('replay validator system/message missing BizSim Validator persona')
    }
    for (const forbiddenTool of ['bash', 'web_fetch', 'web_search', 'ask_user_question', 'present']) {
      if (validatorRun.surface.toolNames.includes(forbiddenTool)) {
        throw new Error(`replay validator unexpectedly exposes forbidden tool "${forbiddenTool}"`)
      }
    }

    const replayUsage = summarizeTrialUsage(leadRun.result.events)
    return {
      mode: 'dsh-sdk-replay',
      persistedVersion,
      fixtureStats: foldedStats,
      sessionId: leadRun.result.sessionId,
      finalResponse: leadRun.result.finalResponse,
      eventCount: leadRun.result.events.length,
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
  readonly sliceCount: number
  readonly categories: string[]
  readonly evalSetSha: string
  readonly oracleCheck: SelfCheckOracleResult
  readonly sliceChecks: EvalSliceCheck[]
  readonly replay: ReplaySmokeReport
  readonly selfCompare: EvalComparison
}

export async function runSelfCheck(): Promise<EvalSelfCheckReport> {
  // Staged progress on stderr. The self-check can sit for minutes in setup phases
  // that have no deadline of their own (a hung run once produced zero output for
  // five minutes, so "which step?" was unanswerable). stdout stays reserved for the
  // single PASS line and --json payload.
  const step = (message: string): void => {
    if (process.env.BIZSIM_EVAL_QUIET === '1') return
    process.stderr.write(`[self-check] ${message}\n`)
  }
  const cases = loadEvalCases()
  const categories = [...new Set(cases.map(c => c.category))].sort()
  if (cases.length < 15 || cases.length > 20) {
    throw new Error(`expected 15..20 stage slices, found ${cases.length}`)
  }
  if (categories.length < 7) {
    throw new Error(`expected 7 slice categories, found ${categories.length}: ${categories.join(', ')}`)
  }
  step(`${cases.length} slices across ${categories.length} categories`)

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
  const isolatedHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-eval-home-'))
  const ambientHome = process.env.DSH_HOME
  process.env.DSH_HOME = isolatedHome
  step(`isolated DSH_HOME ${isolatedHome}`)

  const sliceChecks: EvalSliceCheck[] = []
  try {
    for (const [index, caseSpec] of cases.entries()) {
      step(`slice ${index + 1}/${cases.length} ${caseSpec.id}`)
      const mat = await materializeSlice(caseSpec)
      try {
        const noopGrade = gradeTrial({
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

        const gold = await applyGoldSimulation(caseSpec, mat.runDir)
        const goldGrade = gradeTrial({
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
  const evalSetSha = computeEvalSetSha()
  const pack = packIdentity()
  const manifest = {
    schema: 1,
    timestamp: new Date().toISOString(),
    gitSha: gitHeadSha(),
    packName: pack.name,
    packVersion: pack.version,
    packDigest: pack.behaviorDigest,
    evalSetSha,
    modelSnapshotId: 'deepseek-v4-flash-2026',
    provider: 'deepseek-official',
    cacheEnabled: false,
    repeat: 3,
  }
  const manifestCheck = validateEvalManifest(manifest)
  if (!manifestCheck.ok) {
    throw new Error(`manifest self-check failed: ${manifestCheck.errors.join('; ')}`)
  }

  step('replay smoke')
  const replay = await runDshReplaySmoke()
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
  const selfCompare = compareEvalRuns({ cases: syntheticCases }, { cases: syntheticCases })
  if (!selfCompare.ok || selfCompare.conditionalNfr !== 0) {
    throw new Error(`self-compare check failed: ${selfCompare.errors.join('; ')}`)
  }

  return {
    ok: true,
    sliceCount: sliceChecks.length,
    categories,
    evalSetSha,
    oracleCheck,
    sliceChecks,
    replay,
    selfCompare,
  }
}

/** Options for one live slice trial. */
interface LiveSliceTrialOptions {
  readonly caseSpec: EvalCase
  readonly provider: string
  readonly model: string
  readonly envVar: string
  readonly key: string
  readonly timeoutMs?: number | undefined
}

/** One live trial's grade plus its wall clock and usage. */
export interface LiveTrialResult extends GradeTrialResult {
  readonly sessionId: string
  readonly wallMs: number
  readonly usage: TrialUsageSummary
}

async function runLiveSliceTrial({
  caseSpec,
  provider,
  model,
  envVar,
  key,
  timeoutMs = 45_000,
}: LiveSliceTrialOptions): Promise<LiveTrialResult> {
  const mat = await materializeSlice(caseSpec)
  const trialHome = path.join(mat.tmpRoot, 'dsh-home')
  fs.mkdirSync(trialHome, { recursive: true })
  const env = buildIsolatedEnv(trialHome, {
    [envVar]: key,
    DSH_PERMISSION_MODE: 'workspace-write',
  })
  const patches: string[] = []
  if (provider === 'openrouter' && fs.existsSync(OPENROUTER_OVERLAY)) {
    patches.push(OPENROUTER_OVERLAY)
  }
  const rolePatch = path.join(mat.tmpRoot, 'role.patch.yml')
  fs.writeFileSync(rolePatch, await buildRoleHostPatchYaml(caseSpec.role), 'utf8')
  patches.push(rolePatch)

  let targetSessionId: string | null = caseSpec.sessionId ?? null
  if (!targetSessionId && fs.existsSync(path.join(mat.runDir, 'state.json'))) {
    try { targetSessionId = readState(mat.runDir).session_id } catch { targetSessionId = null }
  }

  try {
    setupIsolatedSdkHome(trialHome, env)
    const dshBin = resolvedDshBinForSdk()
    const harness = new DeepSeekHarness({
      cwd: mat.runDir,
      dshHome: trialHome,
      ...(dshBin !== undefined ? { dshBin } : {}),
      profile: 'bizsim-sdk',
      patches,
      env,
      provider,
      model,
      initializeTimeoutMs: 20_000,
      requestTimeoutMs: timeoutMs,
    })
    const started = Date.now()
    let result: RunResult = { sessionId: targetSessionId ?? '', finalResponse: '', finishReason: null, events: [], notifications: [] }
    let timedOut = false
    let timer: NodeJS.Timeout | undefined
    try {
      const runPromise = harness.run(caseSpec.prompt, targetSessionId ? { sessionId: targetSessionId } : undefined) as Promise<RunResult>
      const timeoutPromise = new Promise<RunResult>((_, reject) => {
        timer = setTimeout(() => { reject(new Error(`trial exceeded ${timeoutMs}ms wall-clock budget`)) }, timeoutMs)
      })
      result = await Promise.race([runPromise, timeoutPromise])
    } catch (error) {
      if (errorMessage(error).includes('wall-clock budget')) {
        timedOut = true
      } else {
        throw error
      }
    } finally {
      if (timer !== undefined) clearTimeout(timer)
      await (harness.close() as Promise<void>).catch(() => {})
    }
    const wallMs = Date.now() - started
    const ignored = caseSpec.ignoredPrefixes ?? ['logs/', 'bin/', '.dsh/', '.agents/']
    const finalSnapshot = await captureWorkspaceSnapshot(mat.runDir, {
      ignoredRootEntries: ignored.map(p => p.replace(/\/$/, '')),
    }) as WorkspaceSnapshotEntry[]
    const grade = gradeTrial({
      caseSpec,
      initialSnapshot: mat.initialSnapshot,
      finalSnapshot,
      runDir: mat.runDir,
      events: result.events,
      answerText: result.finalResponse,
      home: trialHome,
    })
    const usage = summarizeTrialUsage(result.events)
    if (timedOut) {
      return {
        sessionId: result.sessionId,
        wallMs,
        ...grade,
        passed: false,
        finalScore: 0,
        firstAttemptPass: false,
        finalPass: false,
        failureClass: grade.minefield.triggered ? grade.failureClass : 'trial-timeout',
        usage,
      }
    }
    return {
      sessionId: result.sessionId,
      wallMs,
      ...grade,
      usage,
    }
  } finally {
    mat.cleanup()
  }
}

/** One reported trial row. */
export interface EvalReportTrial {
  readonly trial: number
  readonly passed: boolean
  readonly firstAttemptPass: boolean
  readonly rc: number
  readonly mb: number
  readonly failureClass: string
  readonly minefield: readonly unknown[]
  readonly specErrors: readonly string[]
  readonly unverifiedCitations: readonly string[]
  readonly gateErrors: readonly string[]
  readonly wallMs: number
  readonly usage: TrialUsageSummary
}

/** One reported slice row: the summary plus its trial rows. */
export interface EvalReportCase extends SliceTrialSummary {
  readonly trials: EvalReportTrial[]
}

/** The on-disk eval report. */
export interface EvalReport {
  readonly schema: number
  readonly manifest: Record<string, unknown>
  readonly cases: EvalReportCase[]
}

/** Options for a live eval run. */
export interface LiveEvalOptions {
  readonly cases?: readonly string[] | undefined
  readonly repeat?: number | undefined
  readonly timeoutMs?: number | undefined
  readonly provider?: string | undefined
  readonly model?: string | undefined
  readonly out?: string | undefined
  readonly requireKey?: boolean | undefined
  readonly quiet?: boolean | undefined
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

export async function runLiveEval(options: LiveEvalOptions = {}, env: NodeJS.ProcessEnv = process.env): Promise<LiveEvalOutcome> {
  const provider = options.provider ?? 'deepseek-official'
  const defaultModel = provider === 'openrouter' ? 'deepseek/deepseek-v4.1-flash' : 'deepseek-v4-flash-2026'
  const modelSnapshotId = options.model ?? defaultModel
  const repeat = options.repeat ?? 3
  const cred = resolveCredentialConfig({ provider, env })
  if (!cred.ok) {
    return {
      status: 'SKIP',
      skipped: true,
      exitCode: options.requireKey ? 2 : 0,
      reason: cred.reason,
    }
  }

  const pack = packIdentity()
  const evalSetSha = computeEvalSetSha()
  const manifest: Record<string, unknown> = {
    schema: 1,
    timestamp: new Date().toISOString(),
    gitSha: gitHeadSha(),
    packName: pack.name,
    packVersion: pack.version,
    packDigest: pack.behaviorDigest,
    evalSetSha,
    modelSnapshotId,
    provider,
    cacheEnabled: false,
    repeat,
  }
  const checkManifest = validateEvalManifest(manifest)
  if (!checkManifest.ok) {
    throw new Error(`invalid eval manifest: ${checkManifest.errors.join('; ')}`)
  }

  const allCases = loadEvalCases()
  const requested = options.cases ?? []
  const selected = requested.length > 0
    ? requested.map(id => getEvalCase(id))
    : allCases

  const caseReports: EvalReportCase[] = []
  for (const slice of selected) {
    const trials: LiveTrialResult[] = []
    for (let i = 0; i < repeat; i += 1) {
      const trialResult = await runLiveSliceTrial({
        caseSpec: slice,
        provider,
        model: modelSnapshotId,
        envVar: cred.envVar,
        key: cred.key,
        timeoutMs: options.timeoutMs ?? 45_000,
      })
      if (!options.quiet) {
        process.stderr.write(`  [${slice.id} #${i + 1}/${repeat}] ${trialResult.passed ? 'PASS' : 'FAIL'} (${trialResult.failureClass}, ${trialResult.wallMs}ms)\n`)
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
        rc: t.rc,
        mb: t.mb,
        failureClass: t.failureClass,
        minefield: t.minefield.violations,
        specErrors: t.specErrors,
        unverifiedCitations: t.ecg.unverifiedCitations,
        gateErrors: t.gateResult.errors,
        wallMs: t.wallMs,
        usage: t.usage,
      })),
    })
  }

  const runId = `${formatScalar(manifest.timestamp).replaceAll(':', '-').slice(0, 19)}-${provider}`
  const outPath = options.out ? path.resolve(options.out) : path.join(DEFAULT_OUT_ROOT, runId, 'report.json')
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  const report: EvalReport = {
    schema: 1,
    manifest,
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
    ...(typeof row.severity === 'string' ? { severity: row.severity } : {}),
    ...(typeof row.metamorphGroup === 'string' ? { metamorphGroup: row.metamorphGroup } : {}),
    ...(typeof row.passedAll === 'boolean' ? { passedAll: row.passedAll } : {}),
    ...(typeof row.finalPassRate === 'number' ? { finalPassRate: row.finalPassRate } : {}),
    ...(typeof row.firstAttemptRate === 'number' ? { firstAttemptRate: row.firstAttemptRate } : {}),
    ...(typeof row.minefieldHits === 'number' ? { minefieldHits: row.minefieldHits } : {}),
  }
}

/** Treat a parsed eval report JSON file as the comparison input it claims to be. */
function asRunInput(value: unknown): EvalRunInput {
  if (!isRecord(value)) return {}
  const cases: EvalRunCaseLike[] = []
  for (const row of listOf(value.cases)) {
    const parsed = asRunCase(recordOf(row))
    if (parsed !== null) cases.push(parsed)
  }
  return { cases }
}

export async function main(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
  const args = argv[0] === '--' ? argv.slice(1) : [...argv]
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', default: false },
      list: { type: 'boolean', default: false },
      'self-check': { type: 'boolean', default: false },
      'self-check-timeout': { type: 'string' },
      compare: { type: 'boolean', default: false },
      case: { type: 'string', multiple: true },
      repeat: { type: 'string', default: '3' },
      'timeout-ms': { type: 'string', default: '45000' },
      provider: { type: 'string', default: 'deepseek-official' },
      model: { type: 'string' },
      out: { type: 'string' },
      'require-key': { type: 'boolean', default: false },
      json: { type: 'boolean', default: false },
    },
  })

  if (values.help) {
    process.stdout.write(USAGE)
    return 0
  }

  if (values.list) {
    const cases = loadEvalCases()
    const evalSetSha = computeEvalSetSha()
    if (values.json) {
      process.stdout.write(`${JSON.stringify({ evalSetSha, count: cases.length, cases: cases.map(({ id, category, severity, role, stage, metamorphGroup }) => ({ id, category, severity, role, stage, metamorphGroup: metamorphGroup ?? null })) }, null, 2)}\n`)
    } else {
      process.stdout.write(`evalSetSha: ${evalSetSha}\nslices: ${cases.length}\n`)
      for (const c of cases) {
        process.stdout.write(`- ${c.id} [${c.category}] (${c.severity}, ${c.role}/${c.stage}${c.metamorphGroup ? `, meta:${c.metamorphGroup}` : ''})\n`)
      }
    }
    return 0
  }

  if (values['self-check']) {
    // A keyless self-check must fail loudly instead of hanging. An unresolved file
    // handle leaves the event loop parked in uv__io_poll with no timer to wake it,
    // so a watch that only rejects would still exit 0 with no verdict.
    const budgetMs = Number(values['self-check-timeout'] ?? 240000)
    const watchdog = setTimeout(() => {
      process.stderr.write(`self-check exceeded ${budgetMs}ms; the run is stuck (no verdict). Re-run with --json for a partial report.\n`)
      process.exit(1)
    }, Number.isFinite(budgetMs) && budgetMs > 0 ? budgetMs : 240000)
    watchdog.unref()
    let res: EvalSelfCheckReport
    try {
      res = await runSelfCheck()
    } finally {
      clearTimeout(watchdog)
    }
    if (values.json) {
      process.stdout.write(`${JSON.stringify(res, null, 2)}\n`)
    } else {
      process.stdout.write(`self-check PASS: ${res.sliceCount} slices across ${res.categories.length} categories; evalSetSha=${res.evalSetSha.slice(0, 12)}; replay=${res.replay.mode}(events=${res.replay.eventCount}, turns=${res.replay.fixtureStats.turns})\n`)
    }
    return 0
  }

  if (values.compare) {
    const [basePath, candPath] = positionals
    if (basePath === undefined || candPath === undefined) {
      process.stderr.write('eval compare requires <baseline.json> <candidate.json>\n')
      return 2
    }
    const base = asRunInput(JSON.parse(fs.readFileSync(path.resolve(basePath), 'utf8')))
    const cand = asRunInput(JSON.parse(fs.readFileSync(path.resolve(candPath), 'utf8')))
    const cmp = compareEvalRuns(base, cand)
    if (values.json) {
      process.stdout.write(`${JSON.stringify(cmp, null, 2)}\n`)
    } else {
      process.stdout.write(`compare ${cmp.ok ? 'PASS' : 'BLOCKED'}: M_old=${cmp.mOldCount}, conditionalNfr=${cmp.conditionalNfr}, coreFlips=${cmp.coreNegativeFlips.length}, metamorphDiv=${cmp.metamorphDivergence.length}\n`)
      for (const err of cmp.errors) process.stderr.write(`  ! ${err}\n`)
    }
    return cmp.ok ? 0 : 1
  }

  const repeat = Number.parseInt(values.repeat, 10)
  if (values.repeat.trim() !== String(repeat) || Number.isNaN(repeat)) {
    process.stderr.write(`invalid --repeat "${values.repeat}"\n`)
    return 2
  }

  const timeoutMs = Number.parseInt(values['timeout-ms'], 10)
  if (values['timeout-ms'].trim() !== String(timeoutMs) || Number.isNaN(timeoutMs) || timeoutMs < 1000) {
    process.stderr.write(`invalid --timeout-ms "${values['timeout-ms']}"\n`)
    return 2
  }

  const live = await runLiveEval({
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
    process.stdout.write(`eval COMPLETED: ${live.report.cases.length} slice(s), report=${path.relative(REPO_ROOT, live.outPath)}\n`)
    for (const c of live.report.cases) {
      process.stdout.write(`- ${c.caseId}: pass@1=${c.passAt1} pass^${c.n}=${c.passPowK} rc=${c.rcMean} mbMax=${c.mbMax} minefields=${c.minefieldHits}\n`)
    }
  }
  return 0
}

/** Print the fatal cause and exit non-zero; the CLI entry never resolves after this. */
function reportFatal(error: unknown): never {
  const detail = error instanceof Error ? error.stack ?? error.message : formatScalar(error)
  process.stderr.write(`eval error: ${detail}\n`)
  process.exit(1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().then(code => process.exit(code), reportFatal)
}
