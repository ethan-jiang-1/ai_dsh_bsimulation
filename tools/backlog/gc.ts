#!/usr/bin/env node
/**
 * Deterministic pool-differentiated garbage collector for `_backlog/_archive/`.
 *
 *   pnpm backlog:gc [--dry-run | --apply] [--pool bugs|issues|research|all]
 *                   [--include-research] [--keep-bugs N] [--keep-issues N]
 *                   [--keep-research-days N] [--now YYYY-MM-DD] [--json]
 *
 * Defaults to `--dry-run`. Pruned records are sealed into `_backlog/_archive/ledger.json`
 * (`epochs[]`, `coveredRedirects`, `watermark`, deriving `prunedIds` in memory) and
 * `_backlog/_archive/escape-stats.json` before `git rm`.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { carrierFiles, forEachMarkdownLink } from '../../checks/gates/docs-links.ts'
import { errorMessage, localDate, repoRoot } from '../../checks/gates/lib.ts'
import { defaultCliIo, executeCli, type CliIo } from '../lib/cli-flags.ts'
import { extractRedirectHits, readRedirectOlds } from '../../checks/gates/surface.ts'
import { addBugRecordToBucket, loadFamilyLedger, parseBugRecord } from '../../probes/analyze/escape-rate.ts'
import { loadClassLedger, recordSealedRoundDates, resolveClass } from './defect-class.ts'
import {
  BACKLOG_ESCAPE_STATS_REL,
  ESCAPE_BUCKET_RETENTION_DAYS,
  backlogArchiveCapacityStats,
  compressBugIntervals,
  createEmptyBacklogLedger,
  createEmptyEscapeStats,
  derivePrunedIds,
  emptyEscapeBucket,
  extractBugNumber,
  foldExpiredBuckets,
  isoDayDiff,
  maxBugIntervalId,
  normalizeBugIntervals,
  readBacklogEscapeStatsStrict,
  readBacklogLedgerStrict,
  writeBacklogEscapeStats,
  writeBacklogLedger,
  type BacklogArchiveLedger,
  type BacklogEscapeStats,
  type BacklogLedgerEpoch,
  type PrunedResearchSummary,
} from './archive-ledger.ts'

export type GcPool = 'bugs' | 'issues' | 'research' | 'all'
type ConcretePool = 'bugs' | 'issues' | 'research'

export interface BacklogGcOptions {
  apply?: boolean
  pool?: GcPool
  includeResearch?: boolean
  keepBugs?: number
  keepIssues?: number
  keepResearchDays?: number
  now?: string
  json?: boolean
  help?: boolean
}

export interface GcCandidate {
  pool: ConcretePool
  key: string
  id: string
  rel: string
  abs: string
  filesRel: string[]
  bugNumber: number | null
  archivedDate: string | null
}

export interface GcSkippedItem {
  pool: ConcretePool
  id: string
  rel: string
  reason: string
}

export interface GcPrunedItem {
  pool: ConcretePool
  id: string
  rel: string
  bugNumber: number | null
  archivedDate: string | null
}

export interface BacklogGcResult {
  mode: 'dry-run' | 'apply'
  now: string
  pool: GcPool
  epochId: string | null
  parentSha: string | null
  pruned: GcPrunedItem[]
  skipped: GcSkippedItem[]
  notices: string[]
  before: ReturnType<typeof backlogArchiveCapacityStats>
  after: ReturnType<typeof backlogArchiveCapacityStats>
}

interface ParsedCliOptions extends Required<Omit<BacklogGcOptions, 'apply'>> {
  apply: boolean
}

const VALID_POOLS: readonly GcPool[] = ['bugs', 'issues', 'research', 'all']
const INLINE_ARCHIVE_RE = /`((?:\.\.\/)*_backlog\/(?:_archive\/)?(bugs|issues|research)\/([^`\s#)]+))`/g
const STEM_TOKEN_RE = /\b(?:BUG-\d+-[A-Za-z0-9._-]+|\d{4}-\d{2}-\d{2}-[A-Za-z0-9._-]+|bizsim-harness-gap)\b/g
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function toPosix(relPath: string): string {
  return relPath.split(path.sep).join('/')
}

function isValidIsoDate(val: string): boolean {
  if (!ISO_DATE_RE.test(val)) return false
  const ms = Date.parse(`${val}T00:00:00Z`)
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === val
}

function parseNonNegInt(raw: string | undefined, flagName: string): number {
  const num = Number(raw)
  if (!raw || !Number.isInteger(num) || num < 0) {
    throw new Error(`${flagName} must be a non-negative integer`)
  }
  return num
}

/** Parse CLI flags for `pnpm backlog:gc`. */
export function parseArgs(argv: readonly string[]): ParsedCliOptions {
  const normalized = argv[0] === '--' ? argv.slice(1) : argv
  const out: ParsedCliOptions = {
    apply: false,
    pool: 'all',
    includeResearch: false,
    keepBugs: 60,
    keepIssues: 30,
    keepResearchDays: 30,
    now: localDate(),
    json: false,
    help: false,
  }
  for (let i = 0; i < normalized.length; i += 1) {
    const arg = normalized[i] ?? ''
    if (arg === '--') continue
    if (arg === '--apply') out.apply = true
    else if (arg === '--dry-run') out.apply = false
    else if (arg === '--include-research') out.includeResearch = true
    else if (arg === '--json') out.json = true
    else if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--pool') {
      const val = (normalized[i + 1] ?? '') as GcPool
      if (!VALID_POOLS.includes(val)) throw new Error(`--pool must be one of ${VALID_POOLS.join('|')}`)
      out.pool = val
      i += 1
    } else if (arg === '--keep-bugs') {
      out.keepBugs = parseNonNegInt(normalized[i + 1], '--keep-bugs')
      i += 1
    } else if (arg === '--keep-issues') {
      out.keepIssues = parseNonNegInt(normalized[i + 1], '--keep-issues')
      i += 1
    } else if (arg === '--keep-research-days') {
      out.keepResearchDays = parseNonNegInt(normalized[i + 1], '--keep-research-days')
      i += 1
    } else if (arg === '--now') {
      const val = normalized[i + 1] ?? ''
      if (!isValidIsoDate(val)) throw new Error('--now must be a valid YYYY-MM-DD calendar date')
      out.now = val
      i += 1
    } else {
      throw new Error(`unknown argument: ${arg}`)
    }
  }
  return out
}

function listFilesUnder(root: string, dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) listFilesUnder(root, full, out)
    else if (entry.isFile()) out.push(toPosix(path.relative(root, full)))
  }
}

function walkMarkdown(dir: string, out: string[], skipDirs: ReadonlySet<string> = new Set()): void {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue
      walkMarkdown(path.join(dir, entry.name), out, skipDirs)
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push(path.join(dir, entry.name))
    }
  }
}

function candidateKeyForTarget(root: string, absTarget: string): string | null {
  const rel = toPosix(path.relative(root, absTarget))
  if (!rel.startsWith('_backlog/_archive/')) return null
  const rest = rel.slice('_backlog/_archive/'.length)
  const parts = rest.split('/')
  const pool = parts[0]
  if (pool === 'bugs' && parts.length === 2 && parts[1] && parts[1] !== 'README.md' && parts[1].endsWith('.md')) {
    return `bugs/${parts[1]}`
  }
  if (pool === 'issues' && parts.length === 2 && parts[1] && parts[1] !== 'README.md' && parts[1].endsWith('.md')) {
    return `issues/${parts[1]}`
  }
  if (pool === 'research' && parts.length >= 2 && parts[1] && parts[1] !== 'README.md') {
    return `research/${parts[1]}`
  }
  return null
}

function candidateKeyFromArchiveToken(pool: string, rest: string): string | null {
  const clean = rest.split('/')[0]?.trim() ?? ''
  if (!clean || clean === 'README.md') return null
  if (pool === 'bugs') return `bugs/${clean.endsWith('.md') ? clean : `${clean}.md`}`
  if (pool === 'issues') return `issues/${clean.endsWith('.md') ? clean : `${clean}.md`}`
  if (pool === 'research') return `research/${clean}`
  return null
}

function collectGitignoredPins(root: string, candidates: readonly GcCandidate[]): Map<string, string> {
  const pins = new Map<string, string>()
  if (candidates.length === 0 || !fs.existsSync(path.join(root, '.git'))) return pins
  const raw = runGit(root, ['status', '--ignored', '--porcelain', '-z', '--', '_backlog/_archive'])
  for (const entry of raw.split('\0')) {
    if (!entry.startsWith('!! ')) continue
    const rel = entry.slice(3).replaceAll('\\', '/').replace(/\/$/, '')
    if (!rel || path.posix.basename(rel).startsWith('.')) continue
    const key = candidateKeyForTarget(root, path.join(root, rel))
    if (key && !pins.has(key)) {
      pins.set(key, `contains gitignored local artifact ${rel} not in git HEAD`)
    }
  }
  return pins
}

function collectPinReasons(
  root: string,
  candidates: readonly GcCandidate[],
): Map<string, string> {
  const pins = collectGitignoredPins(root, candidates)
  const stemToKeys = new Map<string, string[]>()
  for (const cand of candidates) {
    const existing = stemToKeys.get(cand.id) ?? []
    existing.push(cand.key)
    stemToKeys.set(cand.id, existing)
  }

  const addPin = (key: string | null, reason: string): void => {
    if (key && !pins.has(key)) pins.set(key, reason)
  }

  for (const file of carrierFiles(root)) {
    const rel = toPosix(path.relative(root, file))
    if (rel.startsWith('_backlog/_archive/') || rel.startsWith('openspec/changes/archive/')) continue
    const text = fs.readFileSync(file, 'utf8')
    forEachMarkdownLink(text, (rawTarget) => {
      if (!rawTarget) return
      const resolved = path.resolve(path.dirname(file), rawTarget)
      addPin(candidateKeyForTarget(root, resolved), `referenced by live link in ${rel}`)
    }, false)
    for (const match of text.matchAll(INLINE_ARCHIVE_RE)) {
      const token = match[1] ?? ''
      const pool = match[2] ?? ''
      const rest = match[3] ?? ''
      if (token.startsWith('_backlog/_archive/')) {
        addPin(candidateKeyFromArchiveToken(pool, rest), `referenced by live inline path in ${rel}`)
      } else {
        const resolved = path.resolve(path.dirname(file), token)
        addPin(candidateKeyForTarget(root, resolved), `referenced by live inline path in ${rel}`)
      }
    }
  }

  const activeFiles: string[] = []
  walkMarkdown(path.join(root, '_backlog/issues'), activeFiles)
  walkMarkdown(path.join(root, '_backlog/bugs'), activeFiles)
  walkMarkdown(path.join(root, '_backlog/research'), activeFiles)
  walkMarkdown(path.join(root, 'openspec/changes'), activeFiles, new Set(['archive']))

  for (const file of activeFiles) {
    const rel = toPosix(path.relative(root, file))
    const text = fs.readFileSync(file, 'utf8')
    for (const match of text.matchAll(INLINE_ARCHIVE_RE)) {
      const pool = match[2] ?? ''
      const rest = match[3] ?? ''
      addPin(candidateKeyFromArchiveToken(pool, rest), `referenced by active card/change ${rel}`)
    }
    for (const match of text.matchAll(STEM_TOKEN_RE)) {
      const keys = stemToKeys.get(match[0])
      if (!keys) continue
      for (const key of keys) {
        addPin(key, `referenced by active card/change ${rel}`)
      }
    }
  }

  return pins
}

function selectBugCandidates(root: string, keepBugs: number): GcCandidate[] {
  const dir = path.join(root, '_backlog/_archive/bugs')
  if (!fs.existsSync(dir)) return []
  const files = fs.readdirSync(dir)
    .filter(name => name.endsWith('.md') && name !== 'README.md')
  files.sort((a, b) => {
    const aNum = extractBugNumber(a)
    const bNum = extractBugNumber(b)
    if (aNum !== null && bNum !== null) return bNum - aNum || b.localeCompare(a)
    if (aNum !== null) return -1
    if (bNum !== null) return 1
    return b.localeCompare(a)
  })
  return files.slice(keepBugs).map((name): GcCandidate => ({
    pool: 'bugs',
    key: `bugs/${name}`,
    id: name.slice(0, -3),
    rel: `_backlog/_archive/bugs/${name}`,
    abs: path.join(dir, name),
    filesRel: [`_backlog/_archive/bugs/${name}`],
    bugNumber: extractBugNumber(name),
    archivedDate: null,
  }))
}

function selectIssueCandidates(root: string, keepIssues: number): GcCandidate[] {
  const dir = path.join(root, '_backlog/_archive/issues')
  if (!fs.existsSync(dir)) return []
  const files = fs.readdirSync(dir)
    .filter(name => name.endsWith('.md') && name !== 'README.md')
    .sort((a, b) => b.localeCompare(a))
  return files.slice(keepIssues).map((name): GcCandidate => ({
    pool: 'issues',
    key: `issues/${name}`,
    id: name.slice(0, -3),
    rel: `_backlog/_archive/issues/${name}`,
    abs: path.join(dir, name),
    filesRel: [`_backlog/_archive/issues/${name}`],
    bugNumber: null,
    archivedDate: null,
  }))
}

function parseResearchDatesFromIndex(indexText: string): Map<string, string> {
  const dates = new Map<string, string>()
  for (const line of indexText.split('\n')) {
    if (!line.trim().startsWith('|')) continue
    const linkMatch = /\]\(([A-Za-z0-9._-]+)\/(?:README\.md)?\)/.exec(line)
    if (!linkMatch?.[1]) continue
    const cells = line.split('|').map(cell => cell.trim()).filter((_, idx, arr) => idx > 0 && idx < arr.length - 1)
    const lastCell = cells.at(-1) ?? ''
    if (ISO_DATE_RE.test(lastCell)) dates.set(linkMatch[1], lastCell)
  }
  return dates
}

function resolveResearchArchivedDate(slug: string, readmeText: string | null, indexDates: Map<string, string>): string | null {
  if (readmeText) {
    const match = /^>\s*归档：\s*(\d{4}-\d{2}-\d{2})/m.exec(readmeText)
    if (match?.[1] && isValidIsoDate(match[1])) return match[1]
  }
  const idxDate = indexDates.get(slug)
  if (idxDate && isValidIsoDate(idxDate)) return idxDate
  const prefix = /^(\d{4}-\d{2}-\d{2})-/.exec(slug)?.[1] ?? null
  return prefix && isValidIsoDate(prefix) ? prefix : null
}

function selectResearchCandidates(root: string, keepResearchDays: number, now: string): GcCandidate[] {
  const dir = path.join(root, '_backlog/_archive/research')
  if (!fs.existsSync(dir)) return []
  const indexFile = path.join(dir, 'README.md')
  const indexDates = fs.existsSync(indexFile)
    ? parseResearchDatesFromIndex(fs.readFileSync(indexFile, 'utf8'))
    : new Map<string, string>()

  const slugs = fs.readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith('.'))
    .map(entry => entry.name)
    .sort()

  const candidates: GcCandidate[] = []
  for (const slug of slugs) {
    const threadDir = path.join(dir, slug)
    const readmePath = path.join(threadDir, 'README.md')
    const readmeText = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, 'utf8') : null
    const archivedDate = resolveResearchArchivedDate(slug, readmeText, indexDates)
    if (!archivedDate) continue
    const diff = isoDayDiff(archivedDate, now)
    if (diff === null || diff <= keepResearchDays) continue
    const filesRel: string[] = []
    listFilesUnder(root, threadDir, filesRel)
    candidates.push({
      pool: 'research',
      key: `research/${slug}`,
      id: slug,
      rel: `_backlog/_archive/research/${slug}`,
      abs: threadDir,
      filesRel: filesRel.sort(),
      bugNumber: null,
      archivedDate,
    })
  }
  return candidates
}

function runGit(root: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function verifyCandidateGitCleanliness(root: string, prunable: readonly GcCandidate[]): string {
  let parentSha: string
  try {
    parentSha = runGit(root, ['rev-parse', '--verify', 'HEAD']).trim()
  } catch {
    throw new Error('git HEAD is missing; commit archive files before running backlog:gc --apply')
  }
  if (!/^[0-9a-f]{40}$/i.test(parentSha)) {
    throw new Error(`invalid git HEAD SHA: ${parentSha}`)
  }

  const dirtyOut = execFileSync('git', ['status', '--porcelain', '-z', '--', '_backlog/_archive'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const dirtyPaths = new Set<string>()
  for (const entry of dirtyOut.split('\0')) {
    if (!entry) continue
    const fileRel = entry.slice(3).replaceAll('\\', '/')
    if (fileRel) dirtyPaths.add(fileRel)
  }

  const headTreeOut = runGit(root, ['ls-tree', '-r', '--name-only', 'HEAD', '--', '_backlog/_archive'])
  const trackedHead = new Set(headTreeOut.split(/\r?\n/).map(s => s.trim()).filter(Boolean))

  const problems: string[] = []
  for (const cand of prunable) {
    if (cand.filesRel.length === 0 && dirtyPaths.has(cand.rel)) {
      problems.push(`${cand.rel}: dirty candidate directory`)
      continue
    }
    for (const fileRel of cand.filesRel) {
      if (dirtyPaths.has(fileRel)) {
        problems.push(`${fileRel}: modified or untracked in git status`)
      } else if (!trackedHead.has(fileRel)) {
        problems.push(`${fileRel}: not committed in git HEAD`)
      }
    }
  }
  if (problems.length > 0) {
    throw new Error(`refusing backlog:gc --apply on uncommitted archive files: ${problems.slice(0, 5).join('; ')}`)
  }
  return parentSha
}

function extractResearchConclusion(root: string, slug: string): string {
  const readmePath = path.join(root, '_backlog/_archive/research', slug, 'README.md')
  if (!fs.existsSync(readmePath)) return slug
  const text = fs.readFileSync(readmePath, 'utf8')
  const rawConclusion = /^>\s*结论：\s*(.+)/m.exec(text)?.[1]
    ?? /^#\s+(.+)/m.exec(text)?.[1]
    ?? slug
  const sanitized = rawConclusion
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/\|/g, '/')
    .replace(/\s+/g, ' ')
    .trim()
  return sanitized.length > 120 ? `${sanitized.slice(0, 117)}...` : sanitized
}

function sanitizeCrossLinksInLine(line: string, allPrunedSlugs: ReadonlySet<string>): string {
  return line.replace(/\[([^\]]+)\]\(([A-Za-z0-9._-]+)\/(?:README\.md)?\)/g, (full, label: string, slug: string) => {
    if (!allPrunedSlugs.has(slug)) return full
    const cleanLabel = label.replace(/\/$/, '')
    return cleanLabel === slug ? `\`${slug}\`` : `\`${slug}\`（${cleanLabel}）`
  })
}

function updateArchiveResearchReadme(
  root: string,
  newSummaries: readonly PrunedResearchSummary[],
  allPrunedSlugs: ReadonlySet<string>,
  parentSha: string,
): void {
  const file = path.join(root, '_backlog/_archive/research/README.md')
  if (!fs.existsSync(file)) return
  const raw = fs.readFileSync(file, 'utf8')

  const coldHeadingIdx = raw.search(/^## 冷史摘要/m)
  const maintHeadingIdx = raw.search(/^## 维护/m)
  const bodyEndIdx = coldHeadingIdx >= 0 ? coldHeadingIdx : (maintHeadingIdx >= 0 ? maintHeadingIdx : raw.length)
  const hotBody = raw.slice(0, bodyEndIdx).trimEnd()

  const existingCold = new Map<string, { slug: string; archived: string; conclusion: string; anchor: string }>()
  if (coldHeadingIdx >= 0) {
    const coldEnd = maintHeadingIdx > coldHeadingIdx ? maintHeadingIdx : raw.length
    const coldSection = raw.slice(coldHeadingIdx, coldEnd)
    for (const line of coldSection.split('\n')) {
      if (!line.trim().startsWith('|')) continue
      const cells = line.split('|').map(c => c.trim()).filter((_, idx, arr) => idx > 0 && idx < arr.length - 1)
      if (cells.length < 4) continue
      const slug = (cells[0] ?? '').replaceAll('`', '').trim()
      if (!slug || slug === '题名' || /^-+$/.test(slug)) continue
      existingCold.set(slug, {
        slug,
        archived: cells[1] ?? '—',
        conclusion: cells[2] ?? '',
        anchor: cells[3] ?? '',
      })
    }
  }
  const shortSha = `\`${parentSha.slice(0, 7)}\``
  for (const item of newSummaries) {
    existingCold.set(item.slug, {
      slug: item.slug,
      archived: item.archived ?? '—',
      conclusion: item.conclusion,
      anchor: shortSha,
    })
  }

  const outLines: string[] = []
  let activeHeadingIdx = -1
  let seenSeparator = false
  let sectionRows = 0

  const flushHeadingCount = (): void => {
    if (activeHeadingIdx < 0 || !seenSeparator) return
    const heading = outLines[activeHeadingIdx] ?? ''
    const updated = heading.replace(/(（|\()\d+(）|\))$/, `（${sectionRows}）`)
    outLines[activeHeadingIdx] = updated
  }

  for (const line of hotBody.split('\n')) {
    if (/^##\s+/.test(line)) {
      flushHeadingCount()
      activeHeadingIdx = outLines.length
      seenSeparator = false
      sectionRows = 0
      outLines.push(line)
      continue
    }
    if (line.trim().startsWith('|')) {
      if (/^\|(?:\s*:?-{3,}:?\s*\|)+\s*$/.test(line.trim())) {
        seenSeparator = true
        outLines.push(line)
        continue
      }
      if (seenSeparator) {
        const firstCell = line.split('|')[1] ?? ''
        const linkMatch = /\]\(([A-Za-z0-9._-]+)\/(?:README\.md)?\)/.exec(firstCell)
        if (linkMatch?.[1] && allPrunedSlugs.has(linkMatch[1])) {
          continue
        }
        sectionRows += 1
        outLines.push(sanitizeCrossLinksInLine(line, allPrunedSlugs))
        continue
      }
    }
    outLines.push(line)
  }
  flushHeadingCount()

  const sortedCold = [...existingCold.values()].sort((a, b) =>
    b.archived.localeCompare(a.archived) || a.slug.localeCompare(b.slug))
  const coldLines = [
    '## 冷史摘要',
    '',
    '下列研究已超出热窗，原文封存 Git 历史，请用 `pnpm backlog:history <slug>` 还原；此表刻意不挂相对路径链接，只作索引提示。',
    '',
    '| 题名 | 归档 | 结论摘要 | 锚点 |',
    '|---|---|---|---|',
    ...sortedCold.map(row => `| \`${row.slug}\` | ${row.archived} | ${row.conclusion} | ${row.anchor} |`),
  ]

  const parts = [outLines.join('\n').trimEnd(), coldLines.join('\n')]
  if (maintHeadingIdx >= 0) {
    parts.push(raw.slice(maintHeadingIdx).trimEnd())
  }
  fs.writeFileSync(file, `${parts.join('\n\n')}\n`, 'utf8')
}

function nextEpochId(ledger: BacklogArchiveLedger, now: string): string {
  let maxSeq = 0
  for (const ep of ledger.epochs) {
    if (ep.date !== now) continue
    const match = /-(\d+)$/.exec(ep.id)
    const seq = match?.[1] ? Number(match[1]) : 0
    if (Number.isInteger(seq) && seq > maxSeq) maxSeq = seq
  }
  return `${now}-${String(maxSeq + 1).padStart(2, '0')}`
}

function applyGcToLedger(
  root: string,
  ledger: BacklogArchiveLedger,
  escapeStats: BacklogEscapeStats,
  prunable: readonly GcCandidate[],
  parentSha: string,
  now: string,
): {
  updatedLedger: BacklogArchiveLedger
  updatedEscapeStats: BacklogEscapeStats
  sealedRoundDates: Map<string, Set<string>>
  touchedBugs: boolean
  epoch: BacklogLedgerEpoch
  researchSummaries: PrunedResearchSummary[]
} {
  const familyLedger = loadFamilyLedger(root)
  const redirectOlds = readRedirectOlds(root)
  const redirectSet = new Set(ledger.coveredRedirects)

  const bugCandidates = prunable
    .filter(c => c.pool === 'bugs')
    .sort((a, b) => a.rel.localeCompare(b.rel))
  const bugNumbers: number[] = []
  const legacyBugs: string[] = []
  const classLedger = loadClassLedger(root)
  const sealedRoundDates = new Map<string, Set<string>>()

  for (const cand of bugCandidates) {
    const record = parseBugRecord(cand.abs, true, familyLedger)
    if (record.opened && isValidIsoDate(record.opened)) {
      const slug = resolveClass(cand.id, record.family, classLedger)
      if (slug !== 'unmapped' && classLedger.families[slug]) {
        const set = sealedRoundDates.get(slug) ?? new Set<string>()
        set.add(record.opened)
        sealedRoundDates.set(slug, set)
      }
    }
    const diff = record.opened ? isoDayDiff(record.opened, now) : null
    if (!record.opened || (diff !== null && diff > ESCAPE_BUCKET_RETENTION_DAYS)) {
      addBugRecordToBucket(escapeStats.historicalRollup, record)
    } else {
      const bucket = escapeStats.recentDailyBuckets[record.opened] ?? emptyEscapeBucket()
      addBugRecordToBucket(bucket, record)
      escapeStats.recentDailyBuckets[record.opened] = bucket
    }
    if (cand.bugNumber !== null) bugNumbers.push(cand.bugNumber)
    else legacyBugs.push(cand.id)
  }

  for (const cand of prunable) {
    for (const fileRel of cand.filesRel) {
      if (!fileRel.endsWith('.md')) continue
      const text = fs.readFileSync(path.join(root, fileRel), 'utf8')
      for (const hit of extractRedirectHits(text, redirectOlds)) {
        redirectSet.add(hit)
      }
    }
  }

  const issueIds = prunable.filter(c => c.pool === 'issues').map(c => c.id).sort()
  const researchSummaries: PrunedResearchSummary[] = prunable
    .filter(c => c.pool === 'research')
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(c => ({
      slug: c.id,
      archived: c.archivedDate,
      conclusion: extractResearchConclusion(root, c.id),
    }))

  const updatedEscapeStats = foldExpiredBuckets(escapeStats, now, ESCAPE_BUCKET_RETENTION_DAYS)
  const epochBugIntervals = compressBugIntervals(bugNumbers)
  const epoch: BacklogLedgerEpoch = {
    id: nextEpochId(ledger, now),
    date: now,
    parentSha,
    counts: {
      bugs: bugCandidates.length,
      issues: issueIds.length,
      research: researchSummaries.length,
    },
    bugs: epochBugIntervals,
    ...(legacyBugs.length > 0 ? { legacyBugs: [...legacyBugs].sort() } : {}),
    issues: issueIds,
    research: researchSummaries.map(r => r.slug),
  }
  const epochs = [...ledger.epochs, epoch]
  const prunedIds = derivePrunedIds(epochs)

  const updatedLedger: BacklogArchiveLedger = {
    schema: 1,
    watermark: {
      nextBugIdFloor: Math.max(ledger.watermark.nextBugIdFloor, maxBugIntervalId(normalizeBugIntervals(prunedIds.bugs))),
    },
    coveredRedirects: [...redirectSet].sort(),
    epochs,
    prunedIds,
  }

  return {
    updatedLedger,
    updatedEscapeStats,
    sealedRoundDates,
    touchedBugs: bugCandidates.length > 0,
    epoch,
    researchSummaries,
  }
}

function removePrunedCandidates(root: string, prunable: readonly GcCandidate[]): void {
  const hasGit = fs.existsSync(path.join(root, '.git'))
  if (hasGit) {
    const tracked = prunable.flatMap(cand => cand.filesRel)
    const chunkSize = 100
    for (let i = 0; i < tracked.length; i += chunkSize) {
      const chunk = tracked.slice(i, i + chunkSize)
      if (chunk.length > 0) runGit(root, ['rm', '-q', '-f', '--', ...chunk])
    }
  }
  for (const cand of prunable) {
    fs.rmSync(cand.abs, { recursive: true, force: true })
  }
}

/** Execute backlog archive GC (dry-run by default; atomic ledger seal + deletion with `--apply`). */
export function runBacklogGc(root: string = repoRoot(), opts: BacklogGcOptions = {}): BacklogGcResult {
  const apply = Boolean(opts.apply)
  const pool = opts.pool ?? 'all'
  const includeResearch = Boolean(opts.includeResearch)
  const keepBugs = opts.keepBugs ?? 60
  const keepIssues = opts.keepIssues ?? 30
  const keepResearchDays = opts.keepResearchDays ?? 30
  const now = opts.now ?? localDate()

  if (!isValidIsoDate(now)) throw new Error(`invalid --now date: ${now}`)
  const existingLedger = readBacklogLedgerStrict(root) ?? createEmptyBacklogLedger()
  const existingEscapeStats = readBacklogEscapeStatsStrict(root) ?? createEmptyEscapeStats()
  const before = backlogArchiveCapacityStats(root)
  const notices: string[] = []
  const candidates: GcCandidate[] = []

  if (pool === 'all' || pool === 'bugs') {
    candidates.push(...selectBugCandidates(root, keepBugs))
  }
  if (pool === 'all' || pool === 'issues') {
    candidates.push(...selectIssueCandidates(root, keepIssues))
  }
  if (pool === 'all' || pool === 'research') {
    if (includeResearch) {
      candidates.push(...selectResearchCandidates(root, keepResearchDays, now))
    } else {
      notices.push('research pool skipped (pass --include-research to prune archived research threads)')
    }
  }

  const pinReasons = collectPinReasons(root, candidates)
  const prunable: GcCandidate[] = []
  const skipped: GcSkippedItem[] = []
  for (const cand of candidates) {
    const reason = pinReasons.get(cand.key)
    if (reason) {
      skipped.push({ pool: cand.pool, id: cand.id, rel: cand.rel, reason })
    } else {
      prunable.push(cand)
    }
  }

  if (!apply || prunable.length === 0) {
    return {
      mode: apply ? 'apply' : 'dry-run',
      now,
      pool,
      epochId: null,
      parentSha: null,
      pruned: prunable.map(c => ({
        pool: c.pool,
        id: c.id,
        rel: c.rel,
        bugNumber: c.bugNumber,
        archivedDate: c.archivedDate,
      })),
      skipped,
      notices,
      before,
      after: before,
    }
  }

  const parentSha = verifyCandidateGitCleanliness(root, prunable)
  const {
    updatedLedger,
    updatedEscapeStats,
    sealedRoundDates,
    touchedBugs,
    epoch,
    researchSummaries,
  } = applyGcToLedger(root, existingLedger, existingEscapeStats, prunable, parentSha, now)

  writeBacklogLedger(root, updatedLedger)
  if (touchedBugs || fs.existsSync(path.join(root, BACKLOG_ESCAPE_STATS_REL))) {
    writeBacklogEscapeStats(root, updatedEscapeStats)
  }
  if (sealedRoundDates.size > 0) {
    recordSealedRoundDates(root, sealedRoundDates)
  }
  if (researchSummaries.length > 0) {
    updateArchiveResearchReadme(root, researchSummaries, new Set(updatedLedger.prunedIds.research), parentSha)
  }

  removePrunedCandidates(root, prunable)

  return {
    mode: 'apply',
    now,
    pool,
    epochId: epoch.id,
    parentSha,
    pruned: prunable.map(c => ({
      pool: c.pool,
      id: c.id,
      rel: c.rel,
      bugNumber: c.bugNumber,
      archivedDate: c.archivedDate,
    })),
    skipped,
    notices,
    before,
    after: backlogArchiveCapacityStats(root),
  }
}

function formatTextReport(result: BacklogGcResult): string {
  const byPool = { bugs: 0, issues: 0, research: 0 }
  for (const item of result.pruned) byPool[item.pool] += 1
  const lines = [
    `backlog:gc (${result.mode}) — pool=${result.pool}, now=${result.now}`,
    `  candidates=${result.pruned.length + result.skipped.length} pruned=${result.pruned.length} (bugs=${byPool.bugs} issues=${byPool.issues} research=${byPool.research}) skipped=${result.skipped.length}`,
    `  archive files: ${result.before.totalFiles} -> ${result.after.totalFiles} (bugs=${result.after.bugs} issues=${result.after.issues} research=${result.after.researchThreads}/${result.after.researchFiles}f)`,
  ]
  if (result.epochId && result.parentSha) {
    lines.push(`  epoch: ${result.epochId} parentSha=${result.parentSha}`)
  }
  for (const notice of result.notices) {
    lines.push(`  notice: ${notice}`)
  }
  for (const skip of result.skipped) {
    lines.push(`  skip [${skip.pool}] ${skip.id}: ${skip.reason}`)
  }
  return `${lines.join('\n')}\n`
}

const USAGE = [
  'usage: pnpm backlog:gc [--dry-run | --apply] [--pool bugs|issues|research|all]',
  '[--include-research] [--keep-bugs 60] [--keep-issues 30] [--keep-research-days 30] [--now YYYY-MM-DD] [--json]',
].join(' ')

export function runCli(
  argv: string[] = process.argv.slice(2),
  io: CliIo = defaultCliIo(),
  root: string = repoRoot(),
): number {
  return executeCli(
    'backlog:gc',
    USAGE,
    argv,
    io,
    parseArgs,
    (opts) => {
      const result = runBacklogGc(root, opts)
      io.stdout.write(opts.json ? `${JSON.stringify(result, null, 2)}\n` : formatTextReport(result))
      return 0
    },
    errorMessage,
  )
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  process.exit(runCli())
}
