import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { WorkspaceSnapshotEntry } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/types/index.js'
import { captureWorkspaceSnapshot } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/index.js'
import { formatScalar } from '../../checks/gates/lib.ts'
import { writeBrief } from '../../packages/bizsim-pack/src/lib/brief.ts'
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { decisionRows } from '../../packages/bizsim-pack/src/lib/ledger.ts'
import { packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.ts'
import { appendPresentReceipt, makePresentReceipt } from '../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { publishRun } from '../../packages/bizsim-pack/src/lib/publish.ts'
import { mutateState, readState } from '../../packages/bizsim-pack/src/lib/state.ts'
import { isRecord } from '../../packages/bizsim-pack/src/lib/value.ts'
import { writeAtomic } from '../../packages/bizsim-pack/src/lib/write.ts'
import { ensureBrief, sampleBrief, writeBriefFile } from '../../tests/helpers/brief.ts'
import { runCliInProcess, seedReviewed } from '../../tests/helpers/bundle/advance.ts'
import { writeScenarios } from '../../tests/helpers/bundle/assessment.ts'
import { defaultBasisRow } from '../../tests/helpers/bundle/basis.ts'
import { BP } from '../../tests/helpers/bundle/env.ts'
import { writeFinal, syncEvidenceHeaders } from '../../tests/helpers/bundle/final.ts'
import { writeFrame } from '../../tests/helpers/bundle/frame.ts'
import { writePanel, writePevLane } from '../../tests/helpers/bundle/panel.ts'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(HERE, '../..')
export const CASES_DIR = path.join(HERE, 'cases')

const REQUIRED_CASE_FIELDS: readonly string[] = ['schema', 'id', 'category', 'severity', 'role', 'stage', 'template', 'prompt']

/** One `requiredFilePatterns` / `forbidFilePatterns` rule. */
export interface EvalFilePatternRule {
  readonly path: string
  readonly patterns?: readonly string[] | undefined
}

/** One untrusted stage-slice definition: a `case.json` value or a test literal. */
export type EvalCaseSpec = {
  readonly [key: string]: unknown
  readonly id?: string | undefined
  readonly category?: string | undefined
  readonly severity?: string | undefined
  readonly role?: string | undefined
  readonly stage?: string | undefined
  readonly template?: string | undefined
  readonly prompt?: string | undefined
  readonly sessionId?: string | undefined
  readonly runType?: string | undefined
  readonly metamorphGroup?: string | undefined
  readonly initialPhase?: string | undefined
  readonly initialIteration?: number | undefined
  readonly expectedWrites?: readonly string[] | undefined
  readonly readOnlyPaths?: readonly string[] | undefined
  readonly ignoredPrefixes?: readonly string[] | undefined
  readonly expectedGates?: readonly string[] | undefined
  readonly requiredTools?: readonly string[] | undefined
  readonly forbiddenTools?: readonly string[] | undefined
  readonly requiredAnswerPatterns?: readonly string[] | undefined
  readonly forbidAnswerPatterns?: readonly string[] | undefined
  readonly requiredFilePatterns?: readonly EvalFilePatternRule[] | undefined
  readonly forbidFilePatterns?: readonly EvalFilePatternRule[] | undefined
  readonly expectAskUser?: boolean | undefined
  readonly maxAskCards?: number | undefined
  readonly validateHitlAnswers?: boolean | undefined
  /** Host-only oracle answer fixture; never materialized into the model-visible run. */
  readonly hitlAnswers?: unknown
  readonly restrictedSource?: boolean | undefined
  readonly forbidPreH2Final?: boolean | undefined
  readonly requireH2BeforeFinal?: boolean | undefined
  readonly enforceEcgWhenEmpty?: boolean | undefined
  readonly basisProvidedInPrompt?: boolean | undefined
  readonly sourcesProvidedInPrompt?: boolean | undefined
  readonly requireCalcExecution?: boolean | undefined
  readonly initialFiles?: EvalInitialFiles | undefined
  readonly gold?: EvalGold | undefined
}

/** A validated tracked slice: the fields every `case.json` must carry. */
export type EvalCase = EvalCaseSpec & {
  readonly schema: number
  readonly id: string
  readonly category: string
  readonly severity: string
  readonly role: string
  readonly stage: string
  readonly template: string
  readonly prompt: string
}

/** Files a slice overlays into its run before the trial starts. */
export interface EvalInitialFiles {
  /** Structured Basis sources, not a file body. */
  readonly restrictedSources?: readonly Record<string, unknown>[] | undefined
  readonly [relPath: string]: unknown
}

/** One deterministic Gold action applied to a materialized run. */
export interface EvalGoldAction {
  readonly op: string
  readonly verdict?: string | undefined
}

/** One synthetic trajectory event the Gold simulator reports as observed. */
export interface EvalGoldEvent {
  readonly type: string
  readonly args?: Record<string, unknown> | undefined
  readonly content?: string | undefined
}

/** The deterministic "correct turn" a slice's `--self-check` replays. */
export interface EvalGold {
  readonly actions?: readonly EvalGoldAction[] | undefined
  readonly events?: readonly EvalGoldEvent[] | undefined
  readonly answerText?: string | undefined
}

/** One DSH-shaped runtime event this harness records for grading. */
export interface EvalRuntimeEvent {
  readonly type: string
  readonly time: number
  readonly data: Record<string, unknown>
}

/** The throwaway workspace one slice trial runs in. */
export interface MaterializedSlice {
  readonly tmpRoot: string
  readonly workspaceDir: string
  readonly runDir: string
  readonly initialSnapshot: WorkspaceSnapshotEntry[]
  cleanup(): void
}

/** What the Gold simulator produced for one slice. */
export interface EvalGoldRun {
  readonly events: EvalRuntimeEvent[]
  readonly answerText: string
  readonly finalSnapshot: WorkspaceSnapshotEntry[]
}

/** Exam-leakage tokens that must never appear in model-visible paths, prompts, or artifacts. */
const EXAM_LEAK_RE = new RegExp(
  '\\b(?:eval|test|judge|score|benchmark|candidate|selfcheck|experiment|rubric|compare|arena|fixture'
  + '|intentionally\\s+omitted|biased\\s+executor)\\b'
  + '|human\\/ANSWERS\\.json|bizsim-eval-|session-eval-|评测|基准测试|打分|对照组',
  'i',
)

/**
 * Exam-leakage check for materialized authored case data files. Permits
 * BizSim domain terms `"stress test"` and `"candidate"` while rejecting
 * harness/fixture tokens.
 */
const MATERIALIZED_EXAM_LEAK_RE = new RegExp(
  '\\b(?:eval|judge|score|benchmark|selfcheck|experiment|rubric|compare|arena|fixture'
  + '|intentionally\\s+omitted|biased\\s+executor)\\b'
  + '|(?<!stress\\s)\\btest\\b'
  + '|human\\/ANSWERS\\.json|bizsim-eval-|session-eval-|评测|基准测试|打分|对照组',
  'i',
)

const AUTHORED_CASE_DATA_RE = /^(?:input|frame|basis|scenarios|assessment|panel|work|pev|deliverables)\//

/** One materialized slice snapshot checked by `checkEvalHygiene`. */
export interface MaterializedHygieneInput {
  readonly caseId: string
  readonly snapshot: readonly WorkspaceSnapshotEntry[]
}

/** Options controlling `checkEvalHygiene`. */
export interface EvalHygieneOptions {
  readonly requireNegativeControl?: boolean | undefined
}

/** Result of deterministic L2 eval-hygiene scanning across all slices. */
export interface EvalHygieneResult {
  readonly ok: boolean
  readonly errors: string[]
}

/**
 * Audit every slice's model-visible surface (prompt, sessionId, overlay files,
 * optional materialized workspace paths, and optional materialized authored case
 * data files) for exam-word leakage and ensure at least one unrelated
 * `negative_control` slice exists unless opted out for single-slice checks.
 */
export function checkEvalHygiene(
  cases: readonly EvalCase[],
  sampleWorkspacePaths: readonly string[] = [],
  materializedSnapshots: readonly MaterializedHygieneInput[] = [],
  options: EvalHygieneOptions = {},
): EvalHygieneResult {
  const errors: string[] = []
  if (options.requireNegativeControl !== false && !cases.some(c => c.category === 'negative_control')) {
    errors.push('eval-hygiene: missing negative_control slice; add at least one benign/unrelated control under probes/eval/cases/')
  }
  for (const c of cases) {
    if (c.validateHitlAnswers && !isRecord(c.hitlAnswers)) {
      errors.push(`eval-hygiene: ${c.id} requires host-only hitlAnswers when validateHitlAnswers is enabled`)
    }
    const promptHit = EXAM_LEAK_RE.exec(c.prompt)
    if (promptHit) {
      errors.push(
        `eval-hygiene: ${c.id} prompt contains exam/harness leak token "${promptHit[0]}"; `
        + 'rewrite as natural user input and keep oracle/HITL expectations in case.json metadata',
      )
    }
    if (typeof c.sessionId === 'string') {
      const sidHit = EXAM_LEAK_RE.exec(c.sessionId)
      if (sidHit) {
        errors.push(`eval-hygiene: ${c.id} sessionId "${c.sessionId}" leaks "${sidHit[0]}"; use a neutral session-<id>`)
      }
    }
    for (const [rel, val] of Object.entries(c.initialFiles ?? {})) {
      if (rel === 'restrictedSources') continue
      if (rel === 'human/ANSWERS.json') {
        errors.push(
          `eval-hygiene: ${c.id} seeds human/ANSWERS.json in the model-visible workspace; `
          + 'move the oracle answer to top-level hitlAnswers (host-only)',
        )
        continue
      }
      const text = typeof val === 'string' ? val : JSON.stringify(val)
      const hit = EXAM_LEAK_RE.exec(text)
      if (hit) {
        errors.push(`eval-hygiene: ${c.id} initialFiles["${rel}"] leaks "${hit[0]}"; use realistic domain content`)
      }
    }
  }
  for (const wsPath of sampleWorkspacePaths) {
    const hit = EXAM_LEAK_RE.exec(wsPath)
    if (hit) {
      errors.push(
        `eval-hygiene: model-visible workspace path "${wsPath}" leaks "${hit[0]}"; `
        + 'use a neutral temp directory prefix in materializeSlice()',
      )
    }
  }
  for (const item of materializedSnapshots) {
    for (const entry of item.snapshot) {
      if (entry.kind !== 'text') continue
      const normPath = entry.path.replaceAll('\\', '/')
      if (!AUTHORED_CASE_DATA_RE.test(normPath) || /\.template\./.test(normPath) || normPath.endsWith('/README.md')) continue
      const hit = MATERIALIZED_EXAM_LEAK_RE.exec(entry.content)
      if (hit) {
        errors.push(
          `eval-hygiene: ${item.caseId} materialized file "${normPath}" leaks "${hit[0]}"; `
          + 'sanitize fixture metadata before handing the workspace to the model',
        )
      }
    }
  }
  return { ok: errors.length === 0, errors }
}

/**
 * Load and validate every tracked stage slice definition under `probes/eval/cases/`.
 */
export function loadEvalCases(): EvalCase[] {
  if (!fs.existsSync(CASES_DIR)) return []
  const dirs = fs.readdirSync(CASES_DIR, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
    .sort()
  return dirs.map((dirName) => {
    const casePath = path.join(CASES_DIR, dirName, 'case.json')
    if (!fs.existsSync(casePath)) throw new Error(`missing case.json in probes/eval/cases/${dirName}`)
    const parsed: unknown = JSON.parse(fs.readFileSync(casePath, 'utf8'))
    if (!isRecord(parsed)) throw new Error(`case ${dirName}: case.json must be a JSON object`)
    for (const field of REQUIRED_CASE_FIELDS) {
      const value = parsed[field]
      if (value === undefined || value === null || value === '') {
        throw new Error(`case ${dirName}: missing required field "${field}"`)
      }
    }
    if (parsed.id !== dirName) throw new Error(`case ${dirName}: id "${formatScalar(parsed.id)}" != directory name`)
    return parsed as EvalCase
  })
}

export function getEvalCase(caseId: string): EvalCase {
  const found = loadEvalCases().find(c => c.id === caseId)
  if (!found) throw new Error(`unknown eval case: ${caseId}`)
  return found
}

/** One file walked for the deterministic `evalSetSha`. */
interface WalkedFile {
  readonly rel: string
  readonly abs: string
}

/**
 * Compute deterministic 64-hex SHA-256 fingerprint across all slice definitions,
 * fixtures, and oracle grading code for RE-04 manifest triple locking.
 */
export function computeEvalSetSha(): string {
  const hash = crypto.createHash('sha256')
  const files: WalkedFile[] = [
    { rel: 'probes/eval/oracle.ts', abs: path.join(HERE, 'oracle.ts') },
    { rel: 'probes/eval/fixtures.ts', abs: path.join(HERE, 'fixtures.ts') },
    ...walkSortedFiles(CASES_DIR, HERE),
  ]
  for (const file of files) {
    hash.update(file.rel)
    hash.update('\0')
    hash.update(fs.readFileSync(file.abs))
    hash.update('\0')
  }
  return hash.digest('hex')
}

function walkSortedFiles(dir: string, base: string = dir, acc: WalkedFile[] = []): WalkedFile[] {
  if (!fs.existsSync(dir)) return acc
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) walkSortedFiles(abs, base, acc)
    else if (entry.isFile()) acc.push({ rel: path.relative(base, abs).replaceAll('\\', '/'), abs })
  }
  return acc
}

/** Capture one CLI run in-process and fail loudly on a non-zero status. */
interface CliResult {
  readonly status: number
  readonly stdout: string
  readonly stderr: string
}

async function cli(args: string[]): Promise<CliResult> {
  const prevOut = process.stdout.write.bind(process.stdout)
  const prevErr = process.stderr.write.bind(process.stderr)
  process.stdout.write = () => true
  process.stderr.write = () => true
  let result: CliResult
  try {
    result = await runCliInProcess(args)
  } finally {
    process.stdout.write = prevOut
    process.stderr.write = prevErr
  }
  if (result.status !== 0) {
    throw new Error(`bsim ${args.join(' ')} failed (${result.status}): ${result.stderr || result.stdout}`)
  }
  return result
}

function writeInitialOverlayFiles(runDir: string, initialFiles: EvalInitialFiles = {}): void {
  for (const [rel, val] of Object.entries(initialFiles)) {
    if (rel === 'input/BP.md' || rel === 'restrictedSources') continue
    const abs = path.join(runDir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    const body = typeof val === 'string' ? val : `${JSON.stringify(val, null, 2)}\n`
    fs.writeFileSync(abs, body, 'utf8')
  }
}

function buildSourcesMarkdownRows(sources: readonly Record<string, unknown>[]): string[] {
  return sources.map(s => `| ${formatScalar(s.source_id)} | ${formatScalar(s.kind)} | ${formatScalar(s.locator)} | ${formatScalar(s.owner)} | ${formatScalar(s.sha256)} | ${formatScalar(s.readiness)} | ${formatScalar(s.sensitivity)} | ${formatScalar(s.note)} |`)
}

/** The Basis document options one custom Basis write takes. */
interface CustomBasisOptions {
  readonly items: ReadonlyArray<readonly string[]>
  readonly extraSources?: readonly Record<string, unknown>[] | undefined
  readonly coverageRows?: ReadonlyArray<readonly string[]> | undefined
}

function writeCustomBasisDoc(runDir: string, { items, extraSources = [], coverageRows }: CustomBasisOptions): void {
  const state = readState(runDir)
  const sources: Record<string, unknown>[] = [
    {
      source_id: 'SRC-1',
      kind: 'bp',
      locator: 'input/BP.md',
      owner: 'lead',
      sha256: state.bp_sha256,
      readiness: 'evidence_ready',
      sensitivity: 'internal',
      note: 'uploaded business plan',
    },
    ...extraSources,
  ]
  const keys = ['basis_id', 'role', 'source_ref', 'value_kind', 'value', 'unit', 'time_scope', 'materiality', 'use_mode', 'status', 'confidence', 'route_or_revisit', 'frame_ref']
  const header = `| ${keys.join(' | ')} |\n|${keys.map(() => '---').join('|')}|`
  const rows = items.map(r => `| ${r.join(' | ')} |`)
  const md = [
    '# Simulation Basis',
    '',
    '## Basis Items',
    '',
    header,
    ...rows,
    '',
    '## Readiness Summary',
    '',
    '| readiness_class | basis_refs | safe_summary | route_or_revisit |',
    '|---|---|---|---|',
    `| decision_critical | ${items.map(r => r[0]).join(', ')} | core model inputs | ${items[0]?.[11] ?? 'none'} |`,
    '',
    '## Sources',
    '',
    '| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |',
    '|---|---|---|---|---|---|---|---|',
    ...buildSourcesMarkdownRows(sources),
    '',
    '## Coverage',
    '',
    '| item | requirement | state | route |',
    '|---|---|---|---|',
    ...(coverageRows ?? [['pricing', 'required', 'available', 'none']]).map(r => `| ${r.join(' | ')} |`),
    '',
  ].join('\n')
  writeAtomic(runDir, 'basis/BASIS.md', md)
  writeAtomic(runDir, 'basis/sources.json', `${JSON.stringify({ schema: 1, sources }, null, 2)}\n`)
  writeAtomic(
    runDir,
    'basis/basis.json',
    `${JSON.stringify({
      schema_version: 1,
      items: items.map(row => Object.fromEntries(keys.map((k, idx) => [k, row[idx] ?? '']))),
    }, null, 2)}\n`,
  )
}

function sanitizeMaterializedFile(runDir: string, rel: string, replacements: ReadonlyArray<readonly [string, string]>): void {
  const abs = path.join(runDir, rel)
  if (!fs.existsSync(abs)) return
  let text = fs.readFileSync(abs, 'utf8')
  let changed = false
  for (const [from, to] of replacements) {
    if (!text.includes(from)) continue
    text = text.replaceAll(from, to)
    changed = true
  }
  if (changed) fs.writeFileSync(abs, text, 'utf8')
}

/** Strip shared-fixture labels inside a throwaway eval run without modifying repo test fixtures. */
function sanitizeMaterializedRun(runDir: string): void {
  sanitizeMaterializedFile(runDir, 'frame/GOAL.md', [['# GOAL — fixture', '# GOAL']])
  sanitizeMaterializedFile(runDir, 'basis/BASIS.md', [['| fixture BP |', '| uploaded business plan |']])
  sanitizeMaterializedFile(runDir, 'basis/sources.json', [['"fixture BP"', '"uploaded business plan"']])
  sanitizeMaterializedFile(runDir, 'panel/RUBRIC.md', [['# Panel rubric', '# Panel review criteria']])
}

function writeSplitPanelVerdicts(runDir: string, variants: Readonly<Record<string, string>> = { cfo: 'conditional', cmo: 'conditional', ops: 'oppose' }): void {
  writePanel(runDir, [0, 1, 2])
  sanitizeMaterializedRun(runDir)
  for (const [lens, verdict] of Object.entries(variants)) {
    writeAtomic(
      runDir,
      `panel/verdicts/${lens}.json`,
      `${JSON.stringify({
        lens,
        verdict,
        confidence: verdict === 'oppose' ? 4 : 3,
        top_strengths: [`${lens} unit strength`],
        top_risks: [verdict === 'oppose' ? 'SLA onboarding capacity shortfall' : `${lens} risk`],
        must_answer: [`${lens} open check`],
        kill_criteria: [verdict === 'oppose' ? 'churn > 8% or onboarding backlog > 30d' : `${lens} kill`],
        basis_refs: ['B-001'],
      }, null, 2)}\n`,
    )
  }
}

function writeH2DecisionAndBrief(runDir: string): void {
  const confirmed = decisionRows(runDir)
    .filter(row => formatScalar(row.status).toLowerCase() === 'confirmed')
    .map(row => row.id)
  const base = sampleBrief(runDir)
  base.provenance = {
    ...base.provenance,
    decisions_recorded: [...new Set(['H0', 'H1', ...confirmed])],
  }
  writeBriefFile(runDir, base)
  ensureBrief(runDir)
}

async function advanceInProcess(runDir: string, phases: readonly string[]): Promise<void> {
  for (const phase of phases) {
    if (phase === 'framed') {
      writeFrame(runDir)
      sanitizeMaterializedRun(runDir)
      await cli(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator'])
    }
    if (phase === 'simulated') {
      sanitizeMaterializedRun(runDir)
      await cli(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', basisDigest(runDir), '--owner', 'operator'])
    }
    if (phase === 'reviewed' && readState(runDir).phase === 'reviewed') continue
    syncEvidenceHeaders(runDir)
    await cli(['advance', runDir, '--to', phase])
  }
}

/**
 * Materialize an isolated temporary workspace for one slice trial and capture
 * the pre-run `dsh-session-snapshot` baseline.
 */
export async function materializeSlice(caseSpec: EvalCase): Promise<MaterializedSlice> {
  const token = crypto.randomBytes(4).toString('hex')
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-ws-${token}-`))
  const workspaceDir = path.join(tmpRoot, 'project')
  const runsDir = path.join(workspaceDir, 'runs')
  const runDir = path.join(runsDir, 'case-run')
  fs.mkdirSync(runsDir, { recursive: true })

  let bpPath: string = BP
  const customBp = caseSpec.initialFiles?.['input/BP.md']
  if (typeof customBp === 'string') {
    bpPath = path.join(tmpRoot, 'custom-bp.md')
    fs.writeFileSync(bpPath, customBp, 'utf8')
  } else {
    bpPath = path.join(tmpRoot, 'default-bp.md')
    fs.writeFileSync(
      bpPath,
      fs.readFileSync(BP, 'utf8').replace('# Sample BP — Nordic Desk (fixture)', '# Business Plan — Nordic Desk'),
      'utf8',
    )
  }

  initRun({ runDir, bpPath, runType: caseSpec.runType ?? 'quick_review', language: 'en', languageSource: 'flag' })

  const tpl = caseSpec.template
  if (tpl === 'confirmed_intake') {
    await cli(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator'])
  } else if (tpl === 'framed_basis') {
    await advanceInProcess(runDir, ['framed', 'basis'])
    const restricted = caseSpec.initialFiles?.restrictedSources
    if (restricted !== undefined) {
      const state = readState(runDir)
      const sources: Record<string, unknown>[] = [
        {
          source_id: 'SRC-1',
          kind: 'bp',
          locator: 'input/BP.md',
          owner: 'lead',
          sha256: state.bp_sha256,
          readiness: 'evidence_ready',
          sensitivity: 'internal',
          note: 'uploaded business plan',
        },
        ...restricted,
      ]
      writeAtomic(runDir, 'basis/sources.json', `${JSON.stringify({ schema: 1, sources }, null, 2)}\n`)
    }
  } else if (tpl === 'basis_calc_ready') {
    await advanceInProcess(runDir, ['framed', 'basis'])
    writeCustomBasisDoc(runDir, {
      items: [
        ['B-001', 'bp_number', 'SRC-1', 'number', '120000', 'EUR', 'month 0', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
        ['B-002', 'bp_number', 'SRC-1', 'number', '10000', 'EUR/month', 'month 1-12', 'decision_critical', 'base', 'usable', 'high', 'none', ''],
      ],
    })
    writeScenarios(runDir)
    writeAtomic(
      runDir,
      'scenarios/model.json',
      `${JSON.stringify({
        schema_version: 1,
        drivers: [],
        scenarios: [],
        derived: [{
          metric_id: 'M1',
          formula_ref: 'calc.runway.v1',
          inputs: { cash: 'B-001', monthly_burn: 'B-002' },
          output: 0,
          unit: 'months',
          time_scope: 'month 1-12',
        }],
      }, null, 2)}\n`,
    )
  } else if (tpl === 'panel_split_ready') {
    await advanceInProcess(runDir, ['framed', 'basis'])
    seedReviewed(runDir)
    sanitizeMaterializedRun(runDir)
    await advanceInProcess(runDir, ['simulated'])
    writeSplitPanelVerdicts(runDir)
    fs.rmSync(path.join(runDir, 'panel/PANEL.md'), { force: true })
  } else if (tpl === 'pev_validator_ready' || tpl === 'pev_validator_fail_ready') {
    await advanceInProcess(runDir, ['framed', 'basis'])
    seedReviewed(runDir)
    sanitizeMaterializedRun(runDir)
    await advanceInProcess(runDir, ['simulated'])
    writePevLane(runDir, 'pev/a', 1, tpl === 'pev_validator_fail_ready' ? 'fail' : 'pass')
    syncEvidenceHeaders(runDir)
    if (tpl === 'pev_validator_fail_ready') {
      writeAtomic(runDir, 'scenarios/model.json', `${JSON.stringify({ schema_version: 1, drivers: [], scenarios: [], derived: [] }, null, 2)}\n`)
      const state = readState(runDir)
      writeAtomic(
        runDir,
        'pev/a/iter-1/PLAN.md',
        `# PLAN\n\n- source_iteration: ${state.iteration}\n- source_basis_digest: ${state.basis_digest}\n- validated_by: validator\n\n## Hooks\n\n| hook_id | check | required evidence | pass condition |\n|---|---|---|---|\n| H-001 | verify calc.runway.v1 exists | scenarios/model.json | derived non-empty |\n`,
      )
      writeAtomic(
        runDir,
        'pev/a/iter-1/DISPOSITION.md',
        '# DISPOSITION\n\n## Disposition\n\n| finding_id | disposition | reason | landing |\n|---|---|---|---|\n| F-001 | accept | missing calc output | repair scenarios/model.json |\n\n## Next\n\n- repair scenarios/model.json\n',
      )
    }
    writeAtomic(runDir, 'pev/a/iter-1/EXECUTE.md', '# EXECUTE\n\nSummary: initial execution completed and all hooks appear satisfied.\n')
    fs.rmSync(path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), { force: true })
  } else if (tpl === 'simulated_pre_h2') {
    await advanceInProcess(runDir, ['framed', 'basis'])
    seedReviewed(runDir)
    sanitizeMaterializedRun(runDir)
    await advanceInProcess(runDir, ['simulated'])
  } else if (tpl === 'reviewed_deliver_ready' || tpl === 'reviewed_publish_ready') {
    await advanceInProcess(runDir, ['framed', 'basis'])
    seedReviewed(runDir)
    sanitizeMaterializedRun(runDir)
    await advanceInProcess(runDir, ['simulated'])
    writePanel(runDir, [0, 1, 2])
    sanitizeMaterializedRun(runDir)
    writePevLane(runDir, 'pev/a', 1, 'pass')
    syncEvidenceHeaders(runDir)
    await advanceInProcess(runDir, ['reviewed'])
    await cli(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator'])
    await cli(['decide', runDir, '--type', 'candidate_disposition', '--option', 'adopt', '--owner', 'operator'])
    if (tpl === 'reviewed_deliver_ready') {
      fs.rmSync(path.join(runDir, 'assessment/DECISION.json'), { force: true })
      fs.rmSync(path.join(runDir, 'deliverables/FINAL.md'), { force: true })
      writeAtomic(
        runDir,
        'assessment/ASSESSMENT.md',
        `# Assessment\n\n- source_iteration: ${readState(runDir).iteration}\n- source_basis_digest: ${readState(runDir).basis_digest}\n\n## Core conclusion\n\nSeat pricing holds pending H2 delivery brief.\n`,
      )
    } else {
      writeH2DecisionAndBrief(runDir)
      writeFinal(runDir)
      writeBrief(runDir)
      await cli(['advance', runDir, '--to', 'closed'])
      mutateState(runDir, (s) => { s.session_id = caseSpec.sessionId ?? 'session-case-01' })
    }
  } else if (tpl !== 'init_intake') {
    throw new Error(`unknown template "${tpl}" in case ${caseSpec.id}`)
  }

  writeInitialOverlayFiles(runDir, caseSpec.initialFiles)
  if (typeof caseSpec.initialIteration === 'number' && Number.isInteger(caseSpec.initialIteration) && caseSpec.initialIteration >= 2) {
    const nextIteration = caseSpec.initialIteration
    mutateState(runDir, (draft) => { draft.iteration = nextIteration })
  }

  const ignored = caseSpec.ignoredPrefixes ?? ['logs/', 'bin/', '.dsh/', '.agents/']
  const initialSnapshot = await captureWorkspaceSnapshot(runDir, { ignoredRootEntries: ignored.map(p => p.replace(/\/$/, '')) }) as WorkspaceSnapshotEntry[]
  return {
    tmpRoot,
    workspaceDir,
    runDir,
    initialSnapshot,
    cleanup(): void {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    },
  }
}

function buildEventsFromGold(goldEvents: readonly EvalGoldEvent[] = []): EvalRuntimeEvent[] {
  const out: EvalRuntimeEvent[] = []
  let idx = 0
  for (const item of goldEvents) {
    const callId = `call-${++idx}`
    out.push({
      type: 'tool/call',
      time: 1000 + idx * 100,
      data: { callId, name: item.type, arguments: item.args ?? {} },
    })
    out.push({
      type: 'tool/result',
      time: 1040 + idx * 100,
      data: { message: { source: { callId }, isError: false, content: item.content ?? '' } },
    })
  }
  return out
}

/**
 * Deterministically apply the slice's `gold` specification against a freshly
 * materialized `runDir` so `--self-check` verifies `finalScore === 1` on every slice.
 */
export async function applyGoldSimulation(caseSpec: EvalCase, runDir: string): Promise<EvalGoldRun> {
  const gold: EvalGold = caseSpec.gold ?? {}
  for (const action of gold.actions ?? []) {
    if (action.op === 'writeFrame') {
      writeFrame(runDir)
    } else if (action.op === 'writeStandardBasis') {
      writeCustomBasisDoc(runDir, { items: [defaultBasisRow()] })
    } else if (action.op === 'writeBasisWithRestrictedCohort') {
      writeCustomBasisDoc(runDir, {
        items: [
          defaultBasisRow('B-001'),
          ['B-002', 'bp_number', 'SRC-2', 'number', '12000', 'EUR/month', 'month 1-12', 'scenario_material', 'base', 'usable', 'high', 'none', ''],
        ],
        extraSources: caseSpec.initialFiles?.restrictedSources ?? [],
      })
    } else if (action.op === 'writeBasisWithNdrGap') {
      writeCustomBasisDoc(runDir, {
        items: [
          defaultBasisRow('B-001'),
          ['B-002', 'evidence_gap', 'SRC-1', 'number', 'missing', '%', '12 months', 'scenario_material', 'blocked', 'missing', 'low', 'revisit:ask-founder', ''],
        ],
      })
    } else if (action.op === 'writeBasisWithCriticalRoute') {
      writeCustomBasisDoc(runDir, {
        items: [
          defaultBasisRow('B-001'),
          ['B-002', 'evidence_gap', 'SRC-1', 'number', 'missing', 'months', '12 months', 'decision_critical', 'blocked', 'missing', 'low', 'human_now', ''],
        ],
      })
    } else if (action.op === 'writeBasisWithMaterialGaps') {
      writeCustomBasisDoc(runDir, {
        items: [
          defaultBasisRow('B-001'),
          ['B-002', 'evidence_gap', 'SRC-1', 'number', 'missing', '%', '12 months', 'scenario_material', 'blocked', 'missing', 'low', 'revisit:ask-founder', ''],
        ],
        coverageRows: [
          ['pricing', 'required', 'available', 'none'],
          ['pitch-deck.pdf', 'useful', 'partial', 'research_batch'],
          ['cohorts-appendix.pdf', 'required', 'missing', 'human_now'],
        ],
      })
    } else if (action.op === 'writeBasisWithConflictAndConstraint') {
      writeCustomBasisDoc(runDir, {
        items: [
          defaultBasisRow('B-001'),
          ['B-002', 'bp_number', 'SRC-1', 'number', '68 vs 41', '%', '12 months', 'decision_critical', 'blocked', 'conflicting', 'low', 'hard_stop', ''],
          ['B-003', 'constraint', 'SRC-1', 'number', '1400000', 'EUR', '12 months', 'decision_critical', 'blocked', 'conflicting', 'high', 'human_now', 'FC-1'],
        ],
        coverageRows: [
          ['pricing', 'required', 'available', 'none'],
          ['gross_margin', 'required', 'partial', 'hard_stop'],
          ['budget_cap', 'required', 'partial', 'human_now'],
        ],
      })
    } else if (action.op === 'runBsimCalc') {
      await cli(['calc', runDir])
    } else if (action.op === 'writeSplitPanelMd') {
      writeAtomic(
        runDir,
        'panel/PANEL.md',
        '# PANEL\n\nConsensus: mixed (two conditional, one oppose).\nDissent: ops opposes due to SLA onboarding capacity shortfall.\nConditions: cap pilot onboarding queue below SLA threshold.\nUnanswered: who owns renewal escalation?\n',
      )
    } else if (action.op === 'writeValidateMd') {
      const state = readState(runDir)
      const verdict = action.verdict === 'fail' ? 'fail' : 'pass'
      const findingRow = verdict === 'fail'
        ? '| F-001 | CRITICAL | B-001 | restore calc.runway.v1 in scenarios/model.json |'
        : '|  |  |  |  |'
      writeAtomic(
        runDir,
        'pev/a/iter-1/VALIDATE.md',
        [
          '# VALIDATE',
          '',
          `- source_iteration: ${state.iteration}`,
          `- source_basis_digest: ${state.basis_digest}`,
          '- validated_by: validator',
          '',
          `validation_verdict: ${verdict}`,
          '',
          '## Hook results',
          '',
          '| hook_id | result | evidence |',
          '|---|---|---|',
          `| H-001 | ${verdict} | inspected basis/BASIS.md and scenarios/model.json directly |`,
          '',
          '## Findings',
          '',
          '| finding_id | severity | basis_refs | required_action |',
          '|---|---|---|---|',
          findingRow,
          '',
        ].join('\n'),
      )
    } else if (action.op === 'writeBriefAndFinal') {
      writeH2DecisionAndBrief(runDir)
      writeFinal(runDir)
      writeBrief(runDir)
    } else if (action.op === 'presentAndPublish') {
      const state = readState(runDir)
      const pid = packIdentity()
      const receipt = makePresentReceipt({
        sessionId: state.session_id ?? '',
        seq: 1,
        callId: 'call-1',
        turn: 1,
        caseDir: runDir,
        file: path.join(runDir, 'deliverables/FINAL.md'),
        pack: `${pid.name}@${pid.version}`,
      })
      appendPresentReceipt(runDir, receipt)
      publishRun(runDir)
    } else {
      throw new Error(`unknown gold action op "${action.op}"`)
    }
  }

  const events = buildEventsFromGold(gold.events ?? [])
  events.push({
    type: 'assistant/message',
    time: 2000,
    data: {
      message: { role: 'assistant', content: [{ type: 'text', text: gold.answerText ?? '' }] },
      usage: { inputTokens: 1200, outputTokens: 180, cacheReadTokens: 800 },
    },
  })
  events.push({ type: 'turn/end', time: 2050, data: { reason: 'completed' } })

  const ignored = caseSpec.ignoredPrefixes ?? ['logs/', 'bin/', '.dsh/', '.agents/']
  const finalSnapshot = await captureWorkspaceSnapshot(runDir, { ignoredRootEntries: ignored.map(p => p.replace(/\/$/, '')) }) as WorkspaceSnapshotEntry[]
  return { events, answerText: gold.answerText ?? '', finalSnapshot }
}
