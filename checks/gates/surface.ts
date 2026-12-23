/**
 * The maintenance-surface contract is a promise about the tree (CHARTER §3).
 */
import fs from 'node:fs'
import path from 'node:path'
import { errorCode, exists, git, globFiles, splitLedgerRow, walk } from './lib.ts'
import { BACKLOG_LEDGER_REL, readBacklogLedger } from '../../tools/backlog/archive-ledger.ts'
import { OPENSPEC_LEDGER_REL, readOpenspecLedger } from '../../tools/openspec/archive-ledger.ts'

export const ROOT_FACES: Record<string, string> = { checks: 'judge', probes: 'show', tools: 'operate' }
export const CONTRACT_FILE = 'docs/engineering/surfaces.md'
export const REDIRECT_FILE = 'docs/reference/surface-redirects.md'

/**
 * Scripts renamed `.mjs` -> `.ts` in place (same directory, same stem). Each
 * entry is also a redirect row in `docs/reference/surface-redirects.md`; the
 * two lists are checked against each other so a rename cannot be registered in
 * only one place.
 */
const MIGRATED_IN_PLACE: readonly string[] = [
  'probes/analyze/archive.mjs',
  'probes/analyze/dev-incident.mjs',
  'probes/analyze/escape-rate.mjs',
  'probes/analyze/rejected.mjs',
  'probes/analyze/trajectory.mjs',
  'probes/e2e/cdp-harness.mjs',
  'probes/e2e/cockpit-shot.mjs',
  'probes/e2e/consistency.mjs',
  'probes/e2e/decision-signedin.mjs',
  'probes/e2e/dom-replay.mjs',
  'probes/e2e/dsh-page.mjs',
  'probes/e2e/inspector-dump.mjs',
  'probes/e2e/journey.mjs',
  'probes/e2e/page-replay.mjs',
  'probes/e2e/preflight.mjs',
  'probes/e2e/report.mjs',
  'probes/e2e/session.mjs',
  'tools/backlog/card.mjs',
  'tools/dev/acceptance-setup.mjs',
  'tools/dev/lib/dev-instance.mjs',
  'tools/dev/runtime-clean.mjs',
  'tools/backlog/move.mjs',
  'tools/backlog/new.mjs',
  'tools/backlog/prove-red.mjs',
  'tools/openspec/archive-change.mjs',
  'tools/openspec/archive-index.mjs',
  'tools/openspec/map-guard.mjs',
  'tools/openspec/new-change.mjs',
  'tools/build/client.mjs',
  'tools/release/export-dist.mjs',
  'tools/release/handoff.mjs',
  'tools/release/manual-facts.mjs',
  'tools/release/market-index.mjs',
  'tools/evidence/project-session.mjs',
  'tools/evidence/surface.mjs',
  'checks/gates/baseline-guard.mjs',
  'checks/gates/language-discipline.mjs',
  'checks/gates/root.mjs',
  'checks/gates/verify-plugin-entry-exports.mjs',
  'checks/release/boot-page.mjs',
  'checks/release/handoff.mjs',
  'checks/release/single-writer.mjs',
  'checks/release/tag-archive.mjs',
  'checks/release/tag-artifact.mjs',
  'checks/release/tag-manifest.mjs',
  'checks/gates/archive-status.mjs',
  'checks/gates/complexity.mjs',
  'checks/gates/dev-isolation.mjs',
  'checks/gates/dev-parity.mjs',
  'checks/gates/doc-maps.mjs',
  'checks/gates/docs-links.mjs',
  'checks/gates/document-only.mjs',
  'checks/gates/host-boundary.mjs',
  'checks/gates/hygiene.mjs',
  'checks/gates/index.mjs',
  'checks/gates/lib.mjs',
  'checks/gates/openspec.mjs',
  'checks/gates/pack.mjs',
  'checks/gates/process.mjs',
  'checks/gates/product-files.mjs',
  'checks/gates/readme-limitations.mjs',
  'checks/gates/rejected.mjs',
  'checks/gates/release.mjs',
  'checks/gates/research.mjs',
  'checks/gates/static-shapes.mjs',
  'checks/gates/surface.mjs',
  'checks/gates/terms.mjs',
  'checks/gates/vendor.mjs',
  'checks/gates/verify-client-domain-graph.mjs',
  'checks/gates/verify-no-unknown-casts.mjs',
  'checks/gates/workspace.mjs',
  'checks/mutants/run.mjs',
  'checks/quality/baseline-guard.mjs',
  'checks/quality/coverage-gate.mjs',
  'checks/release/artifact-manifest.mjs',
  'checks/release/artifact.mjs',
  'checks/release/home-canary-smoke.mjs',
  'checks/release/install.mjs',
  'checks/release/preflight.mjs',
  'checks/release/profile-smoke.mjs',
  'checks/release/smoke-run.mjs',
  'checks/release/tag-smoke.mjs',
  'checks/release/upgrade-smoke.mjs',
  'checks/release/windows-canary.mjs',
  'checks/report/junit.mjs',
  'checks/terms.mjs',
  'checks/test/home.mjs',
  'checks/test/lanes.mjs',
  'checks/test/preload.mjs',
  'checks/test/run-whole-client.mjs',
  'checks/test/run.mjs',
  'checks/verify/coverage.mjs',
  'checks/verify/openspec.mjs',
  'checks/verify/typecheck.mjs',
  'checks/verify/verify.mjs',
  'probes/eval/run.mjs',
  'probes/eval/stats.mjs',
  'probes/session/follow-probe.mjs',
  'probes/session/lead-turn-probe.mjs',
  'probes/session/session-trace-probe.mjs',
]

export const RETIRED_PREFIXES: string[] = [
  'dev/',
  'checks/audit/',
  'checks/backlog/',
  'checks/openspec/',
  'checks/build/',
  'checks/evidence/',
  'checks/gates/ledger-routing.mjs',
  'checks/types/',
  'checks/test/whole-client.vitest.config.ts',
  'checks/release/export-dist.mjs',
  'checks/release/market-index.mjs',
  'checks/release/manual-facts.mjs',
  'probes/cdp/',
  'probes/session/preset-mount-probe.mjs',
  'checks/test/census.mjs',
  'checks/test/census.ts',
  'checks/test/suite-census.json',
  'checks/quality/plugin-entry-exports.baseline.json',
  'checks/quality/client-domain-graph.baseline.json',
  'checks/quality/mjs-legacy-baseline.json',
  ...MIGRATED_IN_PLACE,
]

export const RETIRED_TARGETS: Record<string, string> = {
  'checks/release/export-dist.mjs': 'tools/release/export-dist.ts',
  'checks/release/market-index.mjs': 'tools/release/market-index.ts',
  'checks/release/manual-facts.mjs': 'tools/release/manual-facts.ts',
  ...Object.fromEntries(MIGRATED_IN_PLACE.map(oldPath => [oldPath, `${oldPath.slice(0, -4)}.ts`])),
}

const FROZEN_ROOTS = ['openspec/changes/archive', '_backlog/_archive']
const ARCHIVE_LEDGER_PATHS: Readonly<Record<string, string>> = {
  'openspec/changes/archive': OPENSPEC_LEDGER_REL,
  '_backlog/_archive': BACKLOG_LEDGER_REL,
}
const FIRST_SCREEN_LINES = 12
const NOT_A_FACE = '非面'
const SEPARATOR = /^:?-{3,}:?$/

const trimSlash = (value: string): string => value.replace(/\/$/, '')
const pathCell = (cell: string | undefined): string => trimSlash((cell ?? '').replaceAll('`', '').trim())
const faceCell = (cell: string | undefined): string => (cell ?? '').replaceAll('`', '').replaceAll('*', '').trim()

function readText(root: string, rel: string): { text?: string; error?: string } {
  const file = path.join(root, rel)
  try {
    if (!fs.statSync(file).isFile()) return { error: `${rel}: not a regular file` }
    return { text: fs.readFileSync(file, 'utf8') }
  } catch (error) {
    return { error: `${rel}: unreadable (${errorCode(error) ?? 'unknown'})` }
  }
}

export function sectionRows(text: string | null | undefined, heading: string): string[][] | null {
  const lines = (text ?? '').split('\n')
  let fenced = false
  let start = -1
  for (const [index, line] of lines.entries()) {
    if (/^\s*(?:```|~~~)/.test(line)) fenced = !fenced
    if (!fenced && line.trim() === `## ${heading}`) { start = index; break }
  }
  if (start < 0) return null
  const rows: string[][] = []
  fenced = false
  for (const line of lines.slice(start + 1)) {
    if (/^\s*(?:```|~~~)/.test(line)) { fenced = !fenced; continue }
    if (fenced) continue
    if (/^##\s/.test(line)) break
    if (!line.trim().startsWith('|')) {
      if (rows.length > 0) break
      continue
    }
    rows.push(splitLedgerRow(line))
  }
  if (rows.length < 2) return null
  const headerSep = rows[1]
  if (!headerSep || !headerSep.every(cell => SEPARATOR.test(cell))) return null
  return rows.slice(2)
}

function positioningErrors(rows: string[][] | null): string[] {
  if (rows === null) return [`${CONTRACT_FILE}: no '## Root positioning' table (heading, header and separator required)`]
  const errors: string[] = []
  const seen = new Map<string, string[]>()
  for (const cells of rows) {
    const r = pathCell(cells[0])
    if (!r) continue
    if (seen.has(r)) errors.push(`${CONTRACT_FILE}: duplicate positioning row for ${r}/`)
    seen.set(r, cells)
  }
  for (const [dir, face] of Object.entries(ROOT_FACES)) {
    const cells = seen.get(dir)
    if (!cells) {
      errors.push(`${CONTRACT_FILE}: positioning table does not name ${dir}/`)
      continue
    }
    if (faceCell(cells[1]) !== face) errors.push(`${CONTRACT_FILE}: ${dir}/ is declared '${faceCell(cells[1])}', expected '${face}'`)
    if (!faceCell(cells[2])) errors.push(`${CONTRACT_FILE}: ${dir}/ positioning has an empty Holds column`)
    if (!faceCell(cells[3])) errors.push(`${CONTRACT_FILE}: ${dir}/ positioning has an empty 'Must not hold' column`)
  }
  for (const dir of seen.keys()) {
    if (!ROOT_FACES[dir]) errors.push(`${CONTRACT_FILE}: positioning names ${dir}/, which is not a face root`)
  }
  return errors
}

function readmeErrors(root: string, positioning: string[][] | null): string[] {
  const errors: string[] = []
  for (const [dir, face] of Object.entries(ROOT_FACES)) {
    const rel = `${dir}/README.md`
    const read = readText(root, rel)
    if (read.error !== undefined || read.text === undefined) {
      errors.push(read.error ?? `${rel}: unreadable`)
      continue
    }
    const screen = read.text.split('\n').slice(0, FIRST_SCREEN_LINES).join('\n')
    const match = /^>\s*面：\s*([a-z]+)/m.exec(screen)
    if (!match?.[1]) {
      errors.push(`${rel}: first screen has no '> 面：' declaration`)
      continue
    }
    const declared = (positioning ?? []).find(cells => pathCell(cells[0]) === dir)
    const authority = declared ? faceCell(declared[1]) : face
    if (match[1] !== authority) errors.push(`${rel}: declares 面 '${match[1]}', contract says '${authority}'`)
    const plain = screen.replaceAll('*', '')
    if (!/(?<!不)装：/.test(plain)) errors.push(`${rel}: first screen does not say 装： (what it holds)`)
    if (!plain.includes('不装：')) errors.push(`${rel}: first screen does not say 不装： (what it refuses)`)
    if (!/\]\([^)]*surfaces\.md[^)]*\)/.test(screen)) errors.push(`${rel}: first screen does not link the surface contract`)
  }
  return errors
}

function diskGroups(root: string, dir: string): { groups?: string[]; error?: string } {
  const base = path.join(root, dir)
  try {
    if (!fs.statSync(base).isDirectory()) return { error: `${dir}/: not a directory` }
    return {
      groups: fs.readdirSync(base, { withFileTypes: true })
        .filter(entry => entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules')
        .map(entry => `${dir}/${entry.name}`)
        .sort(),
    }
  } catch (error) {
    return { error: `${dir}/: unreadable (${errorCode(error) ?? 'unknown'})` }
  }
}

export function exceptionCovers(row: string | undefined, group: string): boolean {
  const target = pathCell(row)
  const head = trimSlash(target.split('*')[0] ?? '')
  if (head === group || head.startsWith(`${group}/`)) return true
  return target.includes('*') && head !== '' && group.startsWith(`${head}/`)
}

export function isEntry(file: string): boolean {
  let fd: number | undefined
  try {
    fd = fs.openSync(file, 'r')
    const buffer = Buffer.alloc(2)
    return fs.readSync(fd, buffer, 0, 2, 0) === 2 && buffer[0] === 0x23 && buffer[1] === 0x21
  } catch {
    return false
  } finally {
    if (fd !== undefined) fs.closeSync(fd)
  }
}

function entryRowErrors(root: string, rows: string[][] | null): string[] {
  const errors: string[] = []
  for (const cells of rows ?? []) {
    const target = pathCell(cells[0])
    if (!target) {
      errors.push(`${CONTRACT_FILE}: an exception row has an empty path`)
      continue
    }
    const abs = path.join(root, target)
    if (target.includes('*')) {
      if (globFiles(abs).length === 0) errors.push(`${CONTRACT_FILE}: exception row ${target} matches no file`)
      continue
    }
    if (!exists(abs)) {
      errors.push(`${CONTRACT_FILE}: exception row ${target} does not resolve`)
      continue
    }
    if (fs.statSync(abs).isDirectory()) continue
    if (!isEntry(abs)) errors.push(`${CONTRACT_FILE}: exception row ${target} names a non-entry; a library or data file needs no row`)
  }
  return errors
}

function groupErrors(root: string, rows: string[][] | null, exceptionPaths: ReadonlyArray<string | undefined>): string[] {
  if (rows === null) return [`${CONTRACT_FILE}: no '## Groups' table (heading, header and separator required)`]
  const declared = new Map<string, string>()
  for (const cells of rows) {
    const group = pathCell(cells[0])
    if (group) declared.set(group, faceCell(cells[1]))
  }
  if (declared.size === 0) return [`${CONTRACT_FILE}: Groups table is empty; an empty classification proves nothing`]
  const errors: string[] = []
  for (const [dir, face] of Object.entries(ROOT_FACES)) {
    const found = diskGroups(root, dir)
    if (found.error !== undefined || !found.groups) {
      errors.push(found.error ?? `${dir}/: unreadable`)
      continue
    }
    for (const group of found.groups) {
      const got = declared.get(group)
      if (got === undefined) {
        errors.push(`${CONTRACT_FILE}: group ${group}/ is not classified in the Groups table`)
        continue
      }
      if (got === face) continue
      if (got !== NOT_A_FACE) {
        errors.push(`${group}/: declared '${got}' inside the ${face} root; one verb per directory`)
        continue
      }
      if (!exceptionPaths.some(row => exceptionCovers(row, group))) {
        errors.push(`${group}/: 非面 needs an exception row naming it`)
      }
    }
  }
  for (const group of declared.keys()) {
    const full = path.join(root, group)
    if (!exists(full) || !fs.statSync(full).isDirectory()) {
      errors.push(`${CONTRACT_FILE}: Groups table names ${group}/, which is not a directory`)
    }
  }
  return errors
}

function redirectPath(cell: string | undefined): string | null {
  const match = (cell ?? '').match(/`([^`]+)`/)
  return match?.[1] ? trimSlash(match[1].trim()) : null
}

function readPackageScripts(root: string): Record<string, unknown> {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { scripts?: Record<string, unknown> }
    return pkg.scripts ?? {}
  } catch {
    return {}
  }
}

function scriptClosure(root: string, script: string): Set<string> {
  const scripts = readPackageScripts(root)
  const command = typeof scripts[script] === 'string' ? scripts[script] : ''
  const queue = command
    .split(/&&|\|\|/)
    .map(part => part.trim())
    .map(part => /^(?:tsx|node(?:\s+--import\s+\S+)?)\s+(\S+\.(?:m?js|ts))/.exec(part)?.[1] ?? null)
    .filter((entry): entry is string => Boolean(entry))
    .map(entry => entry.replace(/^\.\//, ''))
  const seen = new Set<string>()
  while (queue.length > 0) {
    const rawRel = queue.shift()
    if (!rawRel) continue
    const rel = path.posix.normalize(rawRel)
    if (seen.has(rel)) continue
    seen.add(rel)
    let text = ''
    try {
      text = fs.readFileSync(path.join(root, rel), 'utf8')
    } catch {
      continue
    }
    for (const match of text.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)) {
      if (match[1]) queue.push(path.posix.join(path.posix.dirname(rel), match[1]))
    }
  }
  return seen
}

function redirectTargetErrors(
  root: string,
  from: string,
  cell: string | undefined,
  dirRow: boolean,
  groups: string[] | null,
  retiredTargets: Record<string, string> = RETIRED_TARGETS,
): string[] {
  const raw = cell ?? ''
  const match = raw.match(/`([^`]+)`/)
  const target = redirectPath(cell)
  const note = match ? raw.replace(match[0], '') : ''
  if (!target) return []
  const abs = path.join(root, target)
  if (!exists(abs)) return []
  const stat = fs.statSync(abs)
  if (dirRow && !stat.isDirectory()) {
    return [`${from}/ redirects to a file; a directory row needs a directory`]
  }
  if (dirRow) {
    const targetPath = trimSlash(target)
    if (groups !== null && !groups.some(group => targetPath === group || targetPath.startsWith(`${group}/`))) {
      return [`${from}/ redirects to ${target}, which is not a declared surface group; a directory row names the product`]
    }
    return []
  }
  if (!stat.isFile()) return [`${from} redirects to a directory; a file row needs a file`]
  const isSameBasename = path.basename(from) === path.basename(target)
  const isSameStemMigration = from.endsWith('.mjs')
    && target.endsWith('.ts')
    && from.slice(0, -4) === target.slice(0, -3)
  if (isSameBasename || isSameStemMigration) {
    const declared = retiredTargets[from]
    const named = path.posix.normalize(target).replace(/^\.\//, '')
    if (!declared) {
      return [`${from} keeps its name, but the gate declares no current product; add it to RETIRED_TARGETS`]
    }
    if (declared !== named) {
      return [`${from} redirects to ${target}, which is not its declared current product (${declared})`]
    }
    return []
  }
  if (!/\b(retired|replaced)\b/i.test(note)) {
    return [`${from} redirects to ${target}, which does not keep its name; declare it retired/replaced and name the successor command`]
  }
  const script = note.match(/`pnpm\s+([A-Za-z0-9:_-]+)`/)?.[1] ?? null
  if (!script) return [`${from} declares a replacement but names no \`pnpm <script>\``]
  const scripts = readPackageScripts(root)
  if (!scripts[script]) return [`${from} names \`pnpm ${script}\`, which package.json does not define`]
  const targetRel = path.relative(root, abs).split(path.sep).join('/')
  if (!scriptClosure(root, script).has(targetRel)) {
    return [`${from} names \`pnpm ${script}\`, but that script does not run ${target}`]
  }
  return []
}

function redirectErrors(
  root: string,
  rows: string[][] | null,
  groups: string[] | null,
  retiredPrefixes: readonly string[] = RETIRED_PREFIXES,
  retiredTargets: Record<string, string> = RETIRED_TARGETS,
): string[] {
  if (rows === null) return [`${REDIRECT_FILE}: no '## Redirects' table (heading, header and separator required)`]
  const errors: string[] = []
  const olds: string[] = []
  for (const cells of rows) {
    const from = pathCell(cells[0])
    if (!from || !pathCell(cells[1])) {
      errors.push(`${REDIRECT_FILE}: a redirect row has an empty column`)
      continue
    }
    olds.push(from)
    if (exists(path.join(root, from))) errors.push(`${REDIRECT_FILE}: ${from} still exists; it is not retired`)
    const to = redirectPath(cells[1])
    if (!to) {
      errors.push(`${REDIRECT_FILE}: ${from}'s current path is not a backticked path`)
      continue
    }
    if (!exists(path.join(root, to))) errors.push(`${REDIRECT_FILE}: ${from} redirects to ${to}, which does not exist`)
    const dirRow = retiredPrefixes.some(prefix => prefix.endsWith('/') && trimSlash(prefix) === from)
    for (const error of redirectTargetErrors(root, from, cells[1], dirRow, groups, retiredTargets)) {
      errors.push(`${REDIRECT_FILE}: ${error}`)
    }
  }
  const rowSet = new Set(olds)
  const gateSet = new Set(retiredPrefixes.map(trimSlash))
  for (const prefix of gateSet) {
    if (!olds.some(old => old === prefix || old.startsWith(`${prefix}/`))) {
      errors.push(`${REDIRECT_FILE}: no row leads to retired ${prefix} (gate input)`)
    }
  }
  for (const old of rowSet) {
    if (![...gateSet].some(prefix => old === prefix || old.startsWith(`${prefix}/`))) {
      errors.push(`checks/gates/surface.ts: RETIRED_PREFIXES does not list ${old} from the redirect table`)
    }
  }
  for (const key of Object.keys(retiredTargets)) {
    if (!gateSet.has(key)) {
      errors.push(`checks/gates/surface.ts: RETIRED_TARGETS lists ${key}, which is not a retired prefix in the ledger`)
    }
  }
  return errors
}

const OLDER_DRIFT = new Set([
  'tools/sync-vendor.mjs',
  'tools/check-openspec-version.mjs',
  'tools/export-dist.mjs',
  'probes/e2e/workspace-session.mjs',
  'checks/gates/terminology.mjs',
  'tools/lib/',
])

function everTracked(root: string, rel: string): boolean {
  if (!exists(path.join(root, '.git'))) return true
  try {
    if (git(root, ['rev-parse', '--is-shallow-repository']).trim() === 'true') return true
    return git(root, ['log', '--all', '--format=%H', '-n', '1', '--', rel]) !== ''
  } catch {
    return true
  }
}

const FILE_TOKEN = /`((?:checks|probes|tools|dev)\/[A-Za-z0-9_./-]+\.[a-z]{2,5})`/g
const DIR_TOKEN = /`((?:checks|probes|tools|dev)\/[A-Za-z0-9_./-]*\/)`/g

function readArchiveLedgerCovered(root: string, rel: string): { present: boolean; tokens: string[] } {
  const ledgerRel = ARCHIVE_LEDGER_PATHS[rel]
  if (ledgerRel === BACKLOG_LEDGER_REL) {
    const ledger = readBacklogLedger(root)
    return ledger ? { present: true, tokens: ledger.coveredRedirects } : { present: false, tokens: [] }
  }
  if (ledgerRel === OPENSPEC_LEDGER_REL) {
    const ledger = readOpenspecLedger(root)
    return ledger ? { present: true, tokens: ledger.coveredRedirects } : { present: false, tokens: [] }
  }
  return { present: false, tokens: [] }
}

/**
 * Extract unique backticked retired face paths in `text` that match `redirectOlds`.
 */
export function extractRedirectHits(text: string, redirectOlds: readonly string[]): string[] {
  const hits = new Set<string>()
  for (const re of [FILE_TOKEN, DIR_TOKEN]) {
    for (const match of text.matchAll(re)) {
      const tok = match[1]
      if (tok && redirectOlds.some(old => tok === old || tok.startsWith(`${old}/`))) {
        hits.add(tok)
      }
    }
  }
  return [...hits].sort()
}

/**
 * Read retired path prefixes declared in `docs/reference/surface-redirects.md`.
 */
export function readRedirectOlds(root: string): string[] {
  const redirects = readText(root, REDIRECT_FILE)
  if (redirects.error !== undefined || redirects.text === undefined) return []
  const rows = sectionRows(redirects.text, 'Redirects')
  return (rows ?? []).map(cells => pathCell(cells[0])).filter(Boolean)
}

function frozenTokens(root: string): { errors: string[]; tokens: Map<string, string> } {
  const errors: string[] = []
  const files: string[] = []
  const tokens = new Map<string, string>()
  for (const rel of FROZEN_ROOTS) {
    const found: string[] = []
    walk(path.join(root, rel), found)
    const markdown = found.filter(file => file.endsWith('.md'))
    const ledgerInfo = readArchiveLedgerCovered(root, rel)
    if (markdown.length === 0 && !ledgerInfo.present) {
      errors.push(`${rel}: no frozen Markdown found; the redirect ledger cannot be checked against nothing`)
      continue
    }
    files.push(...markdown)
    const ledgerRel = ARCHIVE_LEDGER_PATHS[rel]
    if (ledgerInfo.present && ledgerRel) {
      for (const tok of ledgerInfo.tokens) {
        if (tok && !tokens.has(tok)) tokens.set(tok, ledgerRel)
      }
    }
  }
  for (const file of files) {
    let text: string
    try {
      text = fs.readFileSync(file, 'utf8')
    } catch (error) {
      errors.push(`${path.relative(root, file)}: unreadable (${errorCode(error) ?? 'unknown'})`)
      continue
    }
    for (const re of [FILE_TOKEN, DIR_TOKEN]) {
      for (const match of text.matchAll(re)) {
        const tok = match[1]
        if (tok && !tokens.has(tok)) tokens.set(tok, path.relative(root, file))
      }
    }
  }
  return { errors, tokens }
}

function ledgerUseErrors(root: string, rows: string[][] | null): { errors: string[]; warnings: string[] } {
  const { errors, tokens } = frozenTokens(root)
  const warnings: string[] = []
  const olds = (rows ?? []).map(cells => pathCell(cells[0])).filter(Boolean)
  const used = new Set<string>()
  for (const [token, where] of tokens) {
    if (exists(path.join(root, token))) continue
    const covering = olds.find(old => token === old || token.startsWith(`${old}/`))
    if (covering) {
      used.add(covering)
      continue
    }
    if (OLDER_DRIFT.has(token)) continue
    if (!everTracked(root, token)) continue
    errors.push(`${REDIRECT_FILE}: frozen ${where} names retired ${token}, which no row covers`)
  }
  for (const old of olds) {
    if (!used.has(old)) warnings.push(`${REDIRECT_FILE}: row ${old} has no frozen reference; confirm the move happened`)
  }
  return { errors, warnings }
}

export function checkSurface(
  root: string,
  {
    retiredPrefixes = RETIRED_PREFIXES,
    retiredTargets = RETIRED_TARGETS,
  }: { retiredPrefixes?: readonly string[]; retiredTargets?: Record<string, string> } = {},
): { ok: boolean; errors: string[]; warnings?: string[] } {
  const contract = readText(root, CONTRACT_FILE)
  if (contract.error !== undefined || contract.text === undefined) {
    return { ok: false, errors: [contract.error ?? `${CONTRACT_FILE}: unreadable`] }
  }
  const redirects = readText(root, REDIRECT_FILE)
  if (redirects.error !== undefined || redirects.text === undefined) {
    return { ok: false, errors: [redirects.error ?? `${REDIRECT_FILE}: unreadable`] }
  }
  const positioning = sectionRows(contract.text, 'Root positioning')
  const groups = sectionRows(contract.text, 'Groups')
  const exceptions = sectionRows(contract.text, 'Exceptions') ?? []
  const redirectRows = sectionRows(redirects.text, 'Redirects')
  const ledgerUse = ledgerUseErrors(root, redirectRows)
  const errors = [
    ...positioningErrors(positioning),
    ...readmeErrors(root, positioning),
    ...groupErrors(root, groups, exceptions.map(cells => cells[0])),
    ...entryRowErrors(root, exceptions),
    ...redirectErrors(
      root,
      redirectRows,
      groups === null ? null : groups.map(cells => trimSlash(pathCell(cells[0]))),
      retiredPrefixes,
      retiredTargets,
    ),
    ...ledgerUse.errors,
  ]
  return { ok: errors.length === 0, errors, warnings: ledgerUse.warnings }
}
