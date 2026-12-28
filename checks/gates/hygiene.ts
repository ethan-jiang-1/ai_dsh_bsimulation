import fs from 'node:fs'
import path from 'node:path'
import { exists, git, walk } from './lib.ts'

const LOCAL_DIRS = [
  /^runtime\//,
  /^runs\//,
  /^node_modules\//,
  /(^|\/)node_modules\//,
  /^coverage\//,
  /^_tmp\//,
  /^_cache\//,
  /^\.dsh\//,
  /^\.agents\//,
  /^\.pi\//,
  /^\.pnpm-store/,
]

const BUILD_OUTPUT = [
  /\.(log|tgz|tsbuildinfo)$/,
  /^packages\/[^/]+\/lib\//,
  /^packages\/bizsim-pack\/client\/client\.js$/,
]

const SECRETS = [
  /^\.env(\.|$)/,
  /(^|\/)\.credentials\.yaml$/,
  /\.(pem|key|p12)$/,
]

const EVIDENCE_BINARY = [
  /^_backlog\/.*\/evidence\/.*\.(log|json)$/,
  /^_backlog\/.*\/evidence\/.*\.snapshot\.md$/,
]

const IMAGE = /\.(png|jpe?g|webp|gif|pdf|svg)$/
const IMAGE_ALLOWED = [
  /^snapshots\/visual\//,
  /^docs\/assets\//,
  /^_backlog\//,
  /^packages\/bizsim-pack\/icon\.svg$/,
]
const BINARY_DATA = /\.(pdf|xlsx?|docx?|pptx?|zip|tar|gz|zst|sqlite|db|bin|dmg|exe)$/
const INGEST_FIXTURE_ALLOWED = /^tests\/fixtures\/ingest\/[^/]+\.(pdf|docx|pptx)$/
const MAX_INGEST_FIXTURE_TOTAL_BYTES = 150 * 1024
const ROUND_TEST_BASENAME_RE = /^round\d+-/
const ROUND_TEST_ALLOWLIST = new Set([
  'tests/checks/analyze/round8-defect-class-truth.test.ts',
  'tests/checks/dev/round8-closeout-proof-truth.test.ts',
  'tests/checks/eval/round8-eval-report-truth.test.ts',
  'tests/checks/gates/round8-pack-gate-truth.test.ts',
  'tests/checks/gates/round8-rule-enforcement.test.ts',
  'tests/cli/round7-cli-truth.e2e.ts',
  'tests/hitl/round1-host-guard-boundary.spec.ts',
  'tests/hitl/round8-shell-guard.spec.ts',
  'tests/hitl/round9-harness-audit.spec.ts',
  'tests/lib/cockpit/round2-projection-truth.spec.ts',
  'tests/lib/cockpit/round7-cockpit-and-client.spec.ts',
  'tests/lib/cockpit/round8-cockpit-truth.spec.ts',
  'tests/lib/gates/round1-artifact-grammar-gates.spec.ts',
  'tests/lib/gates/round2-brief-roundtrip.spec.ts',
  'tests/lib/gates/round2-gate-totality.spec.ts',
  'tests/lib/gates/round4-field-semantics.spec.ts',
  'tests/lib/gates/round7-gates-and-unit.spec.ts',
  'tests/lib/gates/round8-state-gates-truth.spec.ts',
  'tests/lib/host/round2-takeover-journal.spec.ts',
  'tests/lib/host/round7-host-fences.spec.ts',
  'tests/lib/method/round1-numeric-truth.spec.ts',
  'tests/lib/run/round1-cli-deployment-trace.e2e.ts',
  'tests/lib/run/round1-protocol-evidence.spec.ts',
  'tests/lib/run/round1-untrusted-input-containment.e2e.ts',
  'tests/lib/run/round2-containment-residuals.spec.ts',
  'tests/lib/run/round2-parser-budgets.e2e.ts',
  'tests/lib/run/round2-question-roundtrip.spec.ts',
  'tests/lib/run/round2-read-containment.spec.ts',
  'tests/lib/run/round2-rerun-transaction.spec.ts',
  'tests/lib/run/round2-writer-roundtrip.spec.ts',
  'tests/lib/run/round8-ingest-truth.spec.ts',
])

const TEXT = /\.(md|mjs|js|ts|tsx|css|json|jsonl|ya?ml|sh|txt)$/
const CODE_FILE = /\.(mjs|js|ts|tsx|sh)$/
const HOME_PATH = /\/Users\/[A-Za-z0-9._-]+\/|\/home\/[A-Za-z0-9._-]+\/|[A-Za-z]:\\Users\\/
const SESSION_ID = /session-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/
const MAX_TRACKED_BYTES = 1024 * 1024
const VALID_SLOT_CLASSES = new Set([
  'persistent', 'workspace', 'session', 'rolling', 'evidence', 'task', 'disposable', 'archive',
])

export interface RuntimeSlotEntry {
  name: string
  isDir: boolean
  slotClass: string
  owner: string
  retention: string
}

export function parseRuntimeSlots(text: string | null | undefined): { slots: Map<string, RuntimeSlotEntry>; errors: string[] } {
  const lines = (text ?? '').split('\n')
  const start = lines.findIndex(line => /^##\s+Runtime slot registry\s*$/i.test(line.trim()))
  if (start < 0) return { slots: new Map(), errors: ['docs/engineering/repo-hygiene.md missing "## Runtime slot registry"'] }

  const tableLines: string[] = []
  let inFence = false
  for (const raw of lines.slice(start + 1)) {
    const trimmed = raw.trim()
    if (/^(?:`{3,}|~{3,})/.test(trimmed)) { inFence = !inFence; continue }
    if (inFence) continue
    if (/^##\s+/.test(trimmed)) break
    if (trimmed.startsWith('|')) tableLines.push(trimmed)
    else if (tableLines.length > 0) break
  }
  if (tableLines.length < 3) return { slots: new Map(), errors: ['docs/engineering/repo-hygiene.md runtime slot table is empty or incomplete'] }

  const splitRow = (line: string): string[] => line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim())
  const header = splitRow(tableLines[0] ?? '')
  const delim = splitRow(tableLines[1] ?? '')
  const expectedHeader = ['Slot', 'Class', 'Owner', 'Retention']
  const headerValid = header.length === 4 && expectedHeader.every((col, idx) => header[idx] === col)
  if (!headerValid || delim.length !== 4 || !delim.every(c => /^:?-{3,}:?$/.test(c))) {
    return { slots: new Map(), errors: ['docs/engineering/repo-hygiene.md runtime slot table must have `| Slot | Class | Owner | Retention |`'] }
  }

  const slots = new Map<string, RuntimeSlotEntry>()
  const errors: string[] = []
  for (const rowLine of tableLines.slice(2)) {
    const cells = splitRow(rowLine)
    if (cells.length !== 4 || cells.some(c => c === '')) {
      errors.push(`docs/engineering/repo-hygiene.md runtime slot row malformed: ${rowLine}`)
      continue
    }
    const rawSlot = (cells[0] ?? '').replaceAll('`', '').trim()
    const isDir = rawSlot.endsWith('/')
    const name = rawSlot.replace(/\/+$/, '')
    const slotClass = (cells[1] ?? '').replaceAll('`', '').trim()
    if (!name || name.includes('/')) {
      errors.push(`docs/engineering/repo-hygiene.md invalid top-level runtime slot name: ${cells[0] ?? ''}`)
      continue
    }
    if (!VALID_SLOT_CLASSES.has(slotClass)) {
      errors.push(`docs/engineering/repo-hygiene.md runtime slot "${name}" has unknown class "${slotClass}"`)
      continue
    }
    if (slots.has(name)) {
      errors.push(`docs/engineering/repo-hygiene.md repeats runtime slot "${name}"`)
      continue
    }
    slots.set(name, { name, isDir, slotClass, owner: cells[2] ?? '', retention: cells[3] ?? '' })
  }
  if (slots.size === 0) errors.push('docs/engineering/repo-hygiene.md runtime slot table declared zero slots')
  return { slots, errors }
}

function scanTextForRuntimeSlots(rel: string, text: string | null | undefined, allowedSlots: Set<string>, errors: string[]): void {
  const lines = (text ?? '').split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    for (const match of line.matchAll(/(?:^|[^A-Za-z0-9_.-])runtime\/([A-Za-z0-9._-]+)/g)) {
      const slot = (match[1] ?? '').replace(/\.+$/, '')
      if (!slot || allowedSlots.has(slot)) continue
      errors.push(
        `${rel}:${i + 1}: unregistered runtime slot "${slot}" `
        + '(register in docs/engineering/repo-hygiene.md or use runtime/tmp/, runtime/cache/, runtime/workspaces/)',
      )
      break
    }
    if (rel.startsWith('probes/e2e/') && (
      /--chrome-profile[^\n]*runtime\/e2e\b/.test(line)
      || /['"]runtime\/e2e['"][^\n]*['"]chrome-/.test(line)
      || /\bruntime\/e2e\/(?:chrome|replay-chrome)/.test(line)
    )) {
      errors.push(`${rel}:${i + 1}: Chrome profiles must default under runtime/cache/chrome/, not runtime/e2e/`)
    }
  }
}

export function runtimeSlotViolations(root: string, allowedSlotsMap: ReadonlyMap<string, unknown> | ReadonlySet<string>): string[] {
  const allowedSlots = new Set<string>(allowedSlotsMap.keys())
  const errors: string[] = []
  for (const dir of ['tools', 'probes', 'checks'] as const) {
    const files = walk(path.join(root, dir)).filter(file => CODE_FILE.test(file))
    if (files.length === 0) {
      errors.push(`${dir}/: no code files found (a missing or empty scan root must fail, not pass)`)
      continue
    }
    for (const file of files) {
      const rel = path.relative(root, file).split(path.sep).join('/')
      scanTextForRuntimeSlots(rel, fs.readFileSync(file, 'utf8'), allowedSlots, errors)
    }
  }
  const pkgFile = path.join(root, 'package.json')
  if (exists(pkgFile)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8')) as { scripts?: Record<string, unknown> }
      for (const [name, script] of Object.entries(pkg.scripts ?? {})) {
        scanTextForRuntimeSlots(`package.json#scripts.${name}`, String(script), allowedSlots, errors)
      }
    } catch {
      // package.json parse error is already reported by checkHygiene
    }
  }
  return errors
}

export function hygieneViolations(
  files: readonly string[],
  { largeFiles = [], ingestFixtureBytes = 0 }: { largeFiles?: readonly string[]; ingestFixtureBytes?: number } = {},
): string[] {
  const errors: string[] = []
  for (const rel of files) {
    if (rel === 'vendor/dsh') continue
    if (LOCAL_DIRS.some(re => re.test(rel))) {
      errors.push(`${rel}: local runtime path must not be tracked`)
    }
    if (BUILD_OUTPUT.some(re => re.test(rel))) {
      errors.push(`${rel}: build artifact or log must not be tracked`)
    }
    if (SECRETS.some(re => re.test(rel))) {
      errors.push(`${rel}: local env or credential file must not be tracked`)
    }
    if (EVIDENCE_BINARY.some(re => re.test(rel))) {
      errors.push(`${rel}: observation evidence stays local (keep the Markdown measurements)`)
    } else if (IMAGE.test(rel) && !IMAGE_ALLOWED.some(re => re.test(rel)) && !INGEST_FIXTURE_ALLOWED.test(rel)) {
      errors.push(`${rel}: image outside snapshots/visual or docs/assets must stay local`)
    }
    if (BINARY_DATA.test(rel) && !INGEST_FIXTURE_ALLOWED.test(rel)) {
      errors.push(`${rel}: binary or archived data must stay local`)
    }
    if (rel.startsWith('tests/') && ROUND_TEST_BASENAME_RE.test(path.posix.basename(rel)) && !ROUND_TEST_ALLOWLIST.has(rel)) {
      errors.push(`${rel}: new round<N>-* test file forbidden (R-063); add regression tests to the owning domain-contract suite`)
    }
  }
  if (ingestFixtureBytes > MAX_INGEST_FIXTURE_TOTAL_BYTES) {
    errors.push(`tests/fixtures/ingest: binary golden corpus (${ingestFixtureBytes} B) exceeds 150 KiB budget`)
  }
  for (const rel of largeFiles) {
    errors.push(`${rel}: tracked file over 1 MiB; keep bulk data local`)
  }
  return errors
}

export function localMarkdownLinks(rel: string, text: string): string[] {
  const out: string[] = []
  const re = /\]\(([^)]+)\)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(text))) {
    const target = (match[1] ?? '').split('#')[0] ?? ''
    if (!target || /^(https?:|mailto:)/.test(target) || target.includes('{{')) continue
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), target))
    if (/^(runs|runtime)\//.test(resolved)) out.push(resolved)
  }
  return out
}

export function checkHygiene(root: string): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const guide = path.join(root, 'docs/engineering/repo-hygiene.md')
  if (!exists(guide)) {
    errors.push('missing docs/engineering/repo-hygiene.md')
  } else {
    const parsed = parseRuntimeSlots(fs.readFileSync(guide, 'utf8'))
    errors.push(...parsed.errors)
    if (parsed.slots.size > 0 && ['tools', 'probes', 'checks'].some(d => exists(path.join(root, d)))) {
      errors.push(...runtimeSlotViolations(root, parsed.slots))
    }
  }
  const agents = path.join(root, 'AGENTS.md')
  if (!exists(agents) || !fs.readFileSync(agents, 'utf8').includes('Portable by default')) {
    errors.push('AGENTS.md missing "Portable by default" rule')
  }
  const attrs = path.join(root, '.gitattributes')
  if (!exists(attrs)) {
    errors.push('missing .gitattributes (line endings must be pinned)')
  } else {
    const text = fs.readFileSync(attrs, 'utf8')
    if (!text.includes('text=auto')) errors.push('.gitattributes must set text=auto')
    if (!text.includes('*.sh text eol=lf')) errors.push('.gitattributes must pin *.sh to LF')
  }
  const pkgFile = path.join(root, 'package.json')
  if (!exists(pkgFile)) {
    errors.push('missing package.json')
  } else {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8')) as { engines?: { node?: unknown }; packageManager?: unknown }
      if (!pkg.engines?.node) errors.push('package.json missing engines.node')
      if (!pkg.packageManager) errors.push('package.json missing packageManager')
    } catch {
      errors.push('package.json is not valid JSON')
    }
  }

  // The repository root is not a workspace: a `case-*` directory here means a
  // run was created in the wrong place (or a probe leaked its fixture). Runs
  // live under a project's `runs/`, which is gitignored.
  const strayRuns = fs.readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && /^case-/.test(entry.name))
    .map(entry => entry.name)
    .sort()
  if (strayRuns.length > 0) {
    errors.push(`repository root contains run directories (${strayRuns.join(', ')}); runs belong under a project's runs/`)
  }
  // `runs/` at the root is the same failure as a `case-*` directory: a session
  // resolved the repository as its workspace. The dev run set is
  // runtime/default-bsim-workspace/runs/; a product workspace is a project.
  if (fs.existsSync(path.join(root, 'runs'))) {
    errors.push('repository root contains runs/; the repo root is not a workspace (use runtime/default-bsim-workspace or a project workspace)')
  }

  if (exists(path.join(root, 'checks/test/suite-census.json'))) {
    errors.push('checks/test/suite-census.json is retired; remove it')
  }

  if (!exists(path.join(root, '.git'))) {
    return { ok: errors.length === 0, errors, warnings: ['no .git; tracked-file scan skipped'] }
  }

  const files = git(root, ['-c', 'core.quotePath=false', 'ls-files', '-z']).split('\0').filter(Boolean)
  const largeFiles: string[] = []
  let ingestFixtureBytes = 0
  for (const rel of files) {
    const file = path.join(root, rel)
    let stat: fs.Stats
    try {
      stat = fs.statSync(file)
    } catch {
      continue
    }
    if (!stat.isFile()) continue
    if (INGEST_FIXTURE_ALLOWED.test(rel)) ingestFixtureBytes += stat.size
    if (stat.size <= MAX_TRACKED_BYTES) continue
    if (rel === 'pnpm-lock.yaml') continue
    largeFiles.push(rel)
  }
  errors.push(...hygieneViolations(files, { largeFiles, ingestFixtureBytes }))

  for (const rel of files) {
    if (rel === 'pnpm-lock.yaml' || !TEXT.test(rel)) continue
    const file = path.join(root, rel)
    let text: string
    try {
      if (fs.statSync(file).size > 512 * 1024) continue
      text = fs.readFileSync(file, 'utf8')
    } catch {
      continue
    }
    const lines = text.split('\n')
    const homeLine = lines.findIndex(line => HOME_PATH.test(line))
    if (homeLine >= 0) errors.push(`${rel}:${homeLine + 1}: absolute home path in tracked text`)
    const sessionLine = lines.findIndex(line => SESSION_ID.test(line))
    if (sessionLine >= 0) warnings.push(`${rel}:${sessionLine + 1}: session id in tracked text (use a placeholder)`)
    if (rel.endsWith('.sh') && text.includes('\r')) {
      errors.push(`${rel}: CRLF line endings; .gitattributes must keep scripts LF`)
    }
    if (rel.endsWith('.md')) {
      for (const target of localMarkdownLinks(rel, text)) {
        errors.push(`${rel}: link into local ${target.split('/')[0] ?? ''}/ data (use code text)`)
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings }
}
