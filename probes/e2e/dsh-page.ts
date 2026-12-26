#!/usr/bin/env node
/**
 * P3a real DSH page gate: a fresh, isolated DSH home + synthetic case + sanitized
 * session fixture, then page-replay opens the real Decision tab and the Start
 * (Cases) entry. No model and no credentials are used.
 *
 *   tsx probes/e2e/dsh-page.ts --dsh-bin /path/to/dsh [--out runtime/e2e/dsh-page/replay.png]
 *
 * Requires the npm `dsh` binary and Chrome. This is intentionally not part of
 * `pnpm test`; `pnpm test:page` is the model-free client-document gate.
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { errorCode, errorMessage, git } from '../../checks/gates/lib.ts'
import { freshRun, writeAssessment, writeBasis, writeFinal, writeScenarios } from '../../tests/helpers/run.ts'
import { readSessionText } from '../../packages/bizsim-pack/src/lib/session-log.ts'
import { resolveInstalledDshBin } from '../../checks/release/smoke-run.ts'
import { PAGE_EVIDENCE_PATH, PAGE_EVIDENCE_VERSION, computePageUiDigest } from '../../checks/release/page-evidence.ts'
import { readJsonOrNull } from '../../tools/lib/json.ts'
import { allocateFreePorts, flag, optionalFlag } from './shared.ts'

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))

/** One parsed JSON object, read field by field. */
type JsonRecord = Record<string, unknown>

/** The page-replay report this wrapper reads back. */
interface ReplayReport {
  ok?: boolean
  surface?: string
  found?: boolean
  sessionClicked?: boolean
  decisionClicked?: boolean
  startClicked?: boolean
  startTab?: string
  startMarker?: string
  screenshot?: string | null
  briefVisibleBeforeDismiss?: boolean
  exceptions?: unknown[]
  sseWarnings?: unknown[]
  bootWarnings?: unknown[]
  error?: string | null
}

/** One recorded row of the sanitized session cache fixture. */
interface CacheRow {
  val?: unknown
}

/** The sanitized session cache fixture, restricted to the rows this wrapper rewrites. */
interface SessionCacheTemplate {
  record: {
    identity: { cwd?: unknown; [key: string]: unknown }
    rows: {
      workingDirectory: CacheRow
      title: CacheRow
      titleInput?: { val?: { first?: { text?: string } | null } | null } | null
      agentPreset?: CacheRow | null
      [key: string]: unknown
    }
  }
}

const freshRunTyped = freshRun as (options?: { type?: string }) => string
const writeBasisTyped = writeBasis
const writeScenariosTyped = writeScenarios
const writeAssessmentTyped = writeAssessment
const writeFinalTyped = writeFinal

function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

const dshBin = flag('--dsh-bin', process.env.DSH_BIN || resolveInstalledDshBin(process.env, ROOT) || '')
const out = path.resolve(flag('--out', 'runtime/e2e/dsh-page/replay.png'))
const evidenceFile = path.resolve(optionalFlag('--evidence') ?? path.join(ROOT, PAGE_EVIDENCE_PATH))
const keep = process.argv.includes('--keep')
const explicitHome = optionalFlag('--dsh-home')
const explicitWorkspace = optionalFlag('--workspace')
const signedIn = process.argv.includes('--signed-in')
if (!dshBin) throw new Error('--dsh-bin is required when dsh is not on PATH (pass --dsh-bin /abs/path/to/dsh or set DSH_BIN)')
if (!path.isAbsolute(dshBin) || !fs.existsSync(dshBin)) {
  const hint = dshBin === 'dsh'
    // `source tools/dev/env.sh` defines `dsh` as a shell function, so passing
    // `command -v dsh` yields the bare word `dsh`; omit `--dsh-bin` to auto-discover PATH.
    ? ' (`command -v dsh` returned the dev shell function; omit `--dsh-bin` to resolve from PATH or pass an absolute path)'
    : ''
  throw new Error(`--dsh-bin must be an existing absolute path: ${dshBin}${hint}`)
}

const SETUP = path.join(ROOT, 'packages/bizsim-pack/scripts/bsim/cli.mjs')
const CACHE_TEMPLATE = path.join(ROOT, 'tests/fixtures/page/session-cache.json')
const LOG_TEMPLATE = path.join(ROOT, 'tests/fixtures/page/session.v4.jsonl.zstd')
const PLACEHOLDER = '/fixture/case-fixture'
const SESSION_ID = 'session-p3a'
const SESSION_TITLE = 'P3A-FIXTURE session'

function run(command: string, args: string[], options: { env?: NodeJS.ProcessEnv } = {}): void {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', timeout: 180000, ...options })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${path.basename(command)} ${args.join(' ')} failed (${result.status})\n${result.stdout}\n${result.stderr}`)
  }
}

/** The observed host version, or null when the binary cannot report one. */
function dshVersionOf(bin: string): string | null {
  const result = spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 60_000 })
  return result.status === 0 && typeof result.stdout === 'string' ? result.stdout.trim() : null
}

/** The source state a release observation must bind to. */
function sourceState(): { commit: string | null; packDirty: boolean; uiDigest: string | null } {
  try {
    return {
      commit: git(ROOT, ['rev-parse', 'HEAD']),
      packDirty: git(ROOT, ['status', '--porcelain', '--', 'packages/bizsim-pack']).length > 0,
      uiDigest: computePageUiDigest(ROOT),
    }
  } catch {
    return { commit: null, packDirty: true, uiDigest: null }
  }
}

function dshProjectKey(cwd: string): string {
  let readable = ''
  let separatorRun = false
  for (let i = 0; i < cwd.length; i += 1) {
    const code = cwd.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch === '/' || ch === '\\' || ch === ':') {
      if (!separatorRun) readable += '-'
      separatorRun = true
    } else if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) {
      readable += ch
      separatorRun = false
    } else {
      readable += `~${code.toString(16).toUpperCase().padStart(4, '0')}`
      separatorRun = false
    }
  }
  const slug = readable.replace(/^-+/, '') || 'root'
  return `--${slug.slice(0, 251)}--`
}

function writeSession(home: string, project: string, caseDir: string): void {
  const cache = JSON.parse(fs.readFileSync(CACHE_TEMPLATE, 'utf8').replaceAll(PLACEHOLDER, caseDir)) as SessionCacheTemplate
  cache.record.identity.cwd = project
  cache.record.rows.workingDirectory.val = caseDir
  cache.record.rows.title.val = SESSION_TITLE
  const first = cache.record.rows.titleInput?.val?.first
  if (first) first.text = SESSION_TITLE
  if (cache.record.rows.agentPreset) cache.record.rows.agentPreset.val = 'lead'
  const cacheDir = path.join(home, 'storages/session_projcache/sessions')
  fs.mkdirSync(cacheDir, { recursive: true })
  fs.writeFileSync(path.join(cacheDir, `${SESSION_ID}.json`), `${JSON.stringify(cache, null, 2)}\n`)

  const log = readSessionText(LOG_TEMPLATE).replaceAll(PLACEHOLDER, caseDir).trimEnd()
  const [headerText, ...body] = log.split('\n')
  if (headerText === undefined || headerText === '') throw new Error(`session fixture ${LOG_TEMPLATE} has no header line`)
  const header = JSON.parse(headerText) as JsonRecord
  header.cwd = project
  const lastLine = body.at(-1)
  const last = lastLine === undefined ? {} : JSON.parse(lastLine) as JsonRecord
  body.push(JSON.stringify({
    type: 'workspace-root/change',
    seq: readNumber(last.seq, -1) + 1,
    time: Date.now(),
    data: { cwd: caseDir },
  }))
  const group = path.join(home, 'sessions', dshProjectKey(project), SESSION_ID)
  fs.mkdirSync(group, { recursive: true })
  const frames = [zlib.zstdCompressSync(Buffer.from(`${JSON.stringify(header)}\n`))]
  frames.push(zlib.zstdCompressSync(Buffer.from(`${body.join('\n')}\n`)))
  fs.writeFileSync(path.join(group, 'session.v4.jsonl.zstd'), Buffer.concat(frames))

  const workspace = {
    unit: { name: 'workspace', version: 2 },
    global: { initialized: true, workspaceIds: ['fixture-workspace-0001'], archivedSessionIds: [], pinnedSessionIds: [] },
    tables: {
      workspaces: {
        'fixture-workspace-0001': {
          path: project,
          title: path.basename(project),
          sessionIds: [SESSION_ID],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
    },
  }
  fs.mkdirSync(path.join(home, 'storages'), { recursive: true })
  fs.writeFileSync(path.join(home, 'storages/workspace.json'), `${JSON.stringify(workspace, null, 2)}\n`)
}

async function main(): Promise<void> {
  const source = sourceState()
  // A crashed run must not leave the previous passing record behind. Discard it
  // only after the argument checks above have passed: a bad invocation should
  // explain itself before it touches the last valid evidence.
  fs.rmSync(evidenceFile, { force: true })
  const temporaryRoot = !explicitHome
  const tmpRoot = path.join(ROOT, 'runtime/tmp')
  if (temporaryRoot) fs.mkdirSync(tmpRoot, { recursive: true })
  const root = explicitHome ? path.dirname(path.resolve(explicitHome)) : fs.mkdtempSync(path.join(tmpRoot, 'p3a-'))
  const home = explicitHome ? path.resolve(explicitHome) : path.join(root, 'home')
  const project = explicitWorkspace ? path.resolve(explicitWorkspace) : path.join(root, 'cases')
  const caseDir = path.join(project, 'runs', 'case-fixture')
  fs.mkdirSync(path.dirname(caseDir), { recursive: true })
  fs.rmSync(caseDir, { recursive: true, force: true })

  let temporaryRootCleaned = false
  const cleanupTemporaryRoot = (): void => {
    if (temporaryRootCleaned) return
    temporaryRootCleaned = true
    if (!temporaryRoot || keep) return
    // A failure must not leave a copied credential home behind. The report and
    // screenshot live beside --out, not in this temporary root.
    try {
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 12, retryDelay: 100 })
    } catch (error) {
      process.stderr.write(`dsh-page: left ${path.relative(ROOT, root)} behind (${errorCode(error) ?? errorMessage(error)}); remove it by hand\n`)
    }
  }
  // Early throws (bad profile/add/setup) must clean too, not only the success path.
  process.once('exit', cleanupTemporaryRoot)

  if (!explicitHome) {
    const env = { ...process.env, DSH_HOME: home, BSIM_INHERIT_CREDENTIALS: '0' }
    run(dshBin, ['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], { env })
    run(dshBin, ['plugin', '--profile', 'bizsim', 'add', `link:${path.join(ROOT, 'packages/bizsim-pack')}`], { env })
    run(process.execPath, [SETUP, 'setup', '--home', home, '--workspace', project, '--dsh', dshBin, '--json'], { env })
  } else if (!fs.existsSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack'))) {
    throw new Error(`--dsh-home ${home} has no bizsim profile with dsh-bizsim-pack installed`)
  }
  const runDir = freshRunTyped({ type: 'decision_review' })
  writeBasisTyped(runDir)
  writeScenariosTyped(runDir)
  writeAssessmentTyped(runDir)
  writeFinalTyped(runDir)
  fs.cpSync(runDir, caseDir, { recursive: true })
  if (!signedIn) writeSession(home, project, caseDir)

  const [freePort, freeCdpPort] = await allocateFreePorts(2)
  const port = String(freePort)
  const cdpPort = String(freeCdpPort)
  // A stale report from an earlier run must never satisfy this run's checks.
  // Remove the latest file first; page-replay writes a dated copy as well, so
  // nothing durable is lost.
  const reportFile = path.join(path.dirname(out), 'report.json')
  fs.rmSync(reportFile, { force: true })
  const startedAt = Date.now()
  const replay = spawnSync(process.execPath, [
    '--import', 'tsx/esm',
    path.join(ROOT, 'probes/e2e/page-replay.ts'),
    '--dsh-home', home,
    '--dsh-bin', dshBin,
    '--no-overlays',
    '--profile', 'bizsim',
    '--workspace', project,
    '--bind-run', caseDir,
    '--bind-recent',
    // Do not click the replayed fixture session: it has no live agent, so the
    // bind route refuses it (400) and the Decision view renders the empty state.
    // The page's own live session is the one that can carry the binding, and it
    // is what a user sees; `--bind-recent` binds it and the panel then shows the
    // case document. Clicking the dead fixture would prove only the empty state.
    '--no-session-click',
    '--new-session',
    // The brief document carries a localized Full Decision Brief link in its body.
    '--expect', '完整决策简报|Full Decision Brief|FINAL',
    '--out', out,
    '--port', port,
    '--cdp-port', cdpPort,
  ], { cwd: ROOT, encoding: 'utf8', timeout: 180000, env: { ...process.env, BSIM_INHERIT_CREDENTIALS: '0' } })
  let report: ReplayReport | null = null
  let staleReport = false
  try {
    const text = fs.readFileSync(reportFile, 'utf8')
    const stat = fs.statSync(reportFile)
    staleReport = stat.mtimeMs < startedAt - 1000
    report = staleReport ? null : JSON.parse(text) as ReplayReport
  } catch { /* keep null */ }
  const checks = {
    exit: replay.status === 0,
    report: Boolean(report),
    fresh: !staleReport,
    surface: report?.surface === 'document',
    found: report?.found === true,
    session: report?.sessionClicked === true,
    decision: report?.decisionClicked === true,
    start: report !== null && report.startClicked === true && typeof report.startTab === 'string'
      && report.startTab.length > 0 && typeof report.startMarker === 'string' && report.startMarker.length > 0,
    screenshot: Boolean(report?.screenshot && fs.existsSync(path.join(ROOT, report.screenshot)))
      // The picture must be a picture of the brief. The probe photographs before
      // a best-effort dialog dismissal, so this records the state at capture
      // time — a shot taken while the document was gone is not page evidence.
      && report?.briefVisibleBeforeDismiss !== false,
    noPageErrors: Array.isArray(report?.exceptions) && report.exceptions.length === 0,
    noSseWarnings: Array.isArray(report?.sseWarnings) && report.sseWarnings.length === 0,
    noBootWarnings: Array.isArray(report?.bootWarnings) && report.bootWarnings.length === 0,
  }
  const vendor = readJsonOrNull(path.join(ROOT, 'vendor/MANIFEST.json'), (value: unknown) => value as { tag?: unknown })
  const summary = {
    version: PAGE_EVIDENCE_VERSION,
    ok: Object.values(checks).every(Boolean),
    mode: 'dsh-page',
    host: {
      baseline: typeof vendor?.tag === 'string' ? vendor.tag : null,
      version: dshVersionOf(dshBin),
      dsh: dshBin,
    },
    source,
    evidence: path.relative(ROOT, evidenceFile),
    startedAt: new Date(startedAt).toISOString(),
    finishedAt: new Date().toISOString(),
    root: path.relative(ROOT, root),
    case: path.relative(ROOT, caseDir),
    report: path.relative(ROOT, reportFile),
    screenshot: report?.screenshot ?? null,
    checks,
    error: report?.error
      ?? (staleReport ? 'report.json is older than this run; the page never wrote one' : null)
      ?? (replay.status === 0 ? null : replay.stderr.slice(-500)),
  }
  // Keep a dated copy of the summary too: two wrappers in one directory must
  // not leave a single overwritable verdict for a human to trust.
  const summaryFile = path.join(path.dirname(out), 'dsh-page-report.json')
  fs.mkdirSync(path.dirname(summaryFile), { recursive: true })
  fs.writeFileSync(summaryFile, `${JSON.stringify(summary, null, 2)}\n`)
  fs.mkdirSync(path.dirname(evidenceFile), { recursive: true })
  fs.writeFileSync(evidenceFile, `${JSON.stringify(summary, null, 2)}\n`)
  const datedDir = path.join(path.dirname(out), 'dsh-page-reports')
  fs.mkdirSync(datedDir, { recursive: true })
  fs.writeFileSync(
    path.join(datedDir, `${summary.startedAt.replace(/[:.]/g, '-')}.json`),
    `${JSON.stringify(summary, null, 2)}\n`,
  )
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
  cleanupTemporaryRoot()
  if (!summary.ok) {
    process.stderr.write(`dsh-page: ${summary.error ?? 'see checks'}\n`)
    process.exitCode = 1
  }
}

await main()
