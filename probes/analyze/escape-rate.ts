#!/usr/bin/env node
/**
 * Read-only defect escape attribution analyzer over `_backlog/_archive/bugs/`
 * and active `_backlog/bugs/`.
 *
 *   node probes/analyze/escape-rate.ts [--days <N>] [--now YYYY-MM-DD] [--json]
 *
 * This is a `show` report, not a repository gate: it writes nothing to disk and
 * exits 0 unless CLI arguments are malformed.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { exitOnEpipe } from './cli-io.ts'
import { errorMessage, formatScalar, localDate, repoRoot } from '../../checks/gates/lib.ts'
import { assignLane } from '../../checks/test/lanes.ts'
import {
  parseHeader, permanentRegression, permanentRegressionFiles, section, type PermanentRegression,
} from '../../tools/backlog/card.ts'
import {
  emptyEscapeBucket,
  mergeEscapeBuckets,
  readBacklogEscapeStats,
  type EscapeBucketCounts,
} from '../../tools/backlog/archive-ledger.ts'
import { parseFrontmatter } from '../../tools/backlog/frontmatter.ts'

const DEFAULT_DAYS = 30
const SEVERITY_ORDER = ['P0', 'P1', 'P2', 'P3', 'unknown']
const FAMILY_LEDGER_REL = 'probes/analyze/defect-families.json'

/** One family's hand-maintained ledger row. */
export interface FamilyDef {
  label?: string
  owner?: string
  asset?: string
  status?: string
}

/** Loaded static defect-family ledger (`probes/analyze/defect-families.json`). */
export interface FamilyLedger {
  families: Record<string, FamilyDef>
  bugs: Record<string, string>
}

/** One bug card, reduced to the fields the escape analysis needs. */
export interface BugRecord {
  id: string
  archived: boolean
  status: string
  severity: string
  opened: string | null
  fix: string
  family: string
  hasShouldRed: boolean
  barrier: string
  hasPermanentRegression: boolean
  lane: string
  regressionFile: string | null
  regressionPrefix: string | null
  mentionsMutant: boolean
}

interface FamilySummary {
  family: string
  label: string
  count: number
  openCount: number
  owner: string
  asset: string
  status: string
}

interface CliIo {
  stdout: { write(text: string): unknown }
  stderr: { write(text: string): unknown }
}

interface EscapeCliOptions {
  json: boolean
  help: boolean
  families: boolean
  days: number
  now: string
}

/** Load static defect-family mapping from `probes/analyze/defect-families.json`. */
export function loadFamilyLedger(root: string): FamilyLedger {
  const file = path.join(root, FAMILY_LEDGER_REL)
  if (!fs.existsSync(file)) return { families: {}, bugs: {} }
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as { families?: unknown; bugs?: unknown }
  const families = typeof parsed.families === 'object' && parsed.families !== null
    ? parsed.families as Record<string, FamilyDef>
    : {}
  const bugs = typeof parsed.bugs === 'object' && parsed.bugs !== null
    ? parsed.bugs as Record<string, string>
    : {}
  return { families, bugs }
}

function resolveFamily(raw: unknown, bugId: string, ledger: FamilyLedger): string {
  const value = formatScalar(raw).replaceAll('`', '').trim()
  if (value && !/^<.*>$/.test(value) && !['none', 'unassigned', 'null'].includes(value.toLowerCase())) {
    return value
  }
  const key = bugId.match(/^(BUG-\d+)/)?.[1]
  if (key && typeof ledger.bugs[key] === 'string' && ledger.bugs[key].trim()) {
    return ledger.bugs[key].trim()
  }
  return 'unmapped'
}

function normalizeSeverity(raw: unknown): string {
  const value = formatScalar(raw).trim().toUpperCase()
  if (value === 'P0' || value === 'P1' || value === 'P2' || value === 'P3') return value
  return 'unknown'
}

function normalizeDate(raw: unknown): string | null {
  const match = formatScalar(raw).match(/\b(\d{4}-\d{2}-\d{2})\b/)
  return match ? (match[1] ?? null) : null
}

function dayDiff(fromIso: string, toIso: string): number | null {
  const a = Date.parse(`${fromIso}T00:00:00Z`)
  const b = Date.parse(`${toIso}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  return Math.floor((b - a) / 86_400_000)
}

const LANE_PRIORITY = ['wholeClient', 'entry', 'mutant', 'e2e', 'checks', 'spec', 'other', 'direct', 'untagged']

function classifyFileLane(file: unknown): string {
  const normalized = formatScalar(file).replaceAll('\\', '/').replace(/^\.\//, '')
  if (!normalized) return 'untagged'
  if (/\.vitest\.ts$/i.test(normalized)) return 'wholeClient'
  if (normalized === 'probes/e2e/dom-replay.ts') return 'entry'
  const assigned = assignLane(normalized)
  if (assigned.lane) return assigned.lane.id
  if (/^checks\/mutants\//.test(normalized)) return 'mutant'
  return 'other'
}

function classifyLane(regression: PermanentRegression | null, files: string[] = []): string {
  const candidates: string[] = []
  if (regression?.direct) candidates.push('direct')
  else if (regression?.file) candidates.push(classifyFileLane(regression.file))
  for (const file of files) candidates.push(classifyFileLane(file))
  if (candidates.length === 0) return 'untagged'
  let best = 'untagged'
  let bestRank = LANE_PRIORITY.indexOf(best)
  for (const lane of candidates) {
    const rank = LANE_PRIORITY.indexOf(lane)
    if (rank >= 0 && rank < bestRank) {
      best = lane
      bestRank = rank
    }
  }
  return best
}

function regressionPrefix(regression: PermanentRegression | null): string | null {
  if (!regression || regression.direct || !regression.file) return null
  const parts = regression.file.replaceAll('\\', '/').replace(/^\.\//, '').split('/')
  if (parts.length >= 3 && parts[0] === 'tests' && parts[1] === 'lib') return parts.slice(0, 3).join('/')
  if (parts.length >= 2) return parts.slice(0, 2).join('/')
  return parts[0] || null
}

function classifyBarrier(shouldRedText: unknown): string {
  const text = formatScalar(shouldRedText).trim()
  if (!text) return 'unattributed'
  if (/symlink|escap|contain|realpath|路径|越界|符号链接/i.test(text)) return 'containment-and-fs'
  if (/cordis|inject|client|slot|ui|browser|dom|render|react|cockpit/i.test(text)) return 'client-and-host-ui'
  if (/gate|schema|grammar|parser|document|check:|validator|门禁|契约/i.test(text)) return 'gates-and-contracts'
  if (/cli|bsim|e2e|spawn|argv|exit|command/i.test(text)) return 'cli-and-e2e'
  if (/session|host|workspace|lock|race|async|并发|竞态|宿主/i.test(text)) return 'host-state-and-concurrency'
  return 'test-blindspot-other'
}

function hasNonEmptySection(text: string, name: string): boolean {
  const body = section(text, name)
  if (!body) return false
  return body.split('\n').some((line) => {
    const trimmed = line.trim().replace(/^[-*]\s*/, '')
    return Boolean(trimmed) && !/^<!--/.test(trimmed)
  })
}

/** Parse one active or archived bug card into its escape attribution record. */
export function parseBugRecord(filePath: string, archived: boolean, ledger: FamilyLedger = { families: {}, bugs: {} }): BugRecord {
  const text = fs.readFileSync(filePath, 'utf8')
  const parsed = parseFrontmatter(text)
  const legacy = parsed ? null : parseHeader(text)
  const status = (parsed?.data.status ?? legacy?.status ?? 'unknown').trim() || 'unknown'
  const severity = normalizeSeverity(parsed?.data.severity ?? legacy?.severity)
  const legacyDiscovered = legacy ? text.match(/发现:\s*([^|\n]+)/)?.[1] : null
  const opened = normalizeDate(parsed?.data.opened ?? legacy?.created ?? legacyDiscovered)
  const fix = (parsed?.data.fix ?? legacy?.fix ?? 'none').replaceAll('`', '').trim() || 'none'
  const shouldRed = section(text, '本该红的检查')
  const hasShouldRed = hasNonEmptySection(text, '本该红的检查')
  const regression = permanentRegression(text)
  const regressionFiles = permanentRegressionFiles(text)
  const lane = classifyLane(regression, regressionFiles)
  const mentionsMutant = /\bM\d+\b|checks\/mutants|backlog:prove-red/i.test(text)
  const id = path.basename(filePath, '.md')
  const family = resolveFamily(parsed?.data.family, id, ledger)
  return {
    id,
    archived,
    status,
    severity,
    opened,
    fix,
    family,
    hasShouldRed,
    barrier: classifyBarrier(shouldRed),
    hasPermanentRegression: Boolean(regression && !regression.direct && regression.file),
    lane,
    regressionFile: regression && !regression.direct ? regression.file : null,
    regressionPrefix: regressionPrefix(regression),
    mentionsMutant,
  }
}

interface EscapeWindowSummary {
  total: number
  archived: number
  live: number
  p0p1: number
  p0p1SharePct: number
  bySeverity: Record<string, number>
  byStatus: Record<string, number>
  attribution: {
    withShouldRed: number
    shouldRedPct: number
    withPermanentRegression: number
    permanentRegressionPct: number
    withMutantOrProveRed: number
    mutantOrProveRedPct: number
  }
  lanes: Record<'spec' | 'e2e' | 'checks' | 'entry' | 'wholeClient' | 'mutant' | 'direct' | 'other' | 'untagged', number> & Record<string, number>
  barriers: Record<string, number>
  families: { mapped: number; unmapped: number; byFamily: FamilySummary[] }
  topPrefixes: Array<{ prefix: string; count: number; sharePct: number }>
  unattributedHigh: Array<{ id: string; severity: string; hasShouldRed: boolean; hasPermanentRegression: boolean }>
}

/** Add one parsed bug record into an incremental escape aggregation bucket. */
export function addBugRecordToBucket(bucket: EscapeBucketCounts, r: BugRecord): void {
  bucket.total += 1
  if (r.archived) bucket.archived += 1
  if (r.severity === 'P0' || r.severity === 'P1') bucket.p0p1 += 1
  bucket.bySeverity[r.severity] = (bucket.bySeverity[r.severity] ?? 0) + 1
  bucket.byStatus[r.status] = (bucket.byStatus[r.status] ?? 0) + 1
  if (r.hasShouldRed) bucket.withShouldRed += 1
  if (r.hasPermanentRegression) bucket.withPermanentRegression += 1
  if (r.mentionsMutant) bucket.withMutantOrProveRed += 1
  bucket.byLane[r.lane] = (bucket.byLane[r.lane] ?? 0) + 1
  bucket.byBarrier[r.barrier] = (bucket.byBarrier[r.barrier] ?? 0) + 1
  if (r.regressionPrefix) {
    bucket.byPrefix[r.regressionPrefix] = (bucket.byPrefix[r.regressionPrefix] ?? 0) + 1
  }
  if (r.family === 'unmapped') {
    bucket.familyUnmapped += 1
  } else {
    bucket.familyMapped += 1
    const existing = bucket.byFamily[r.family] ?? { count: 0, openCount: 0 }
    existing.count += 1
    if (r.status !== '已修' && r.status !== '不修') existing.openCount += 1
    if (r.regressionFile && (!existing.firstAsset || r.regressionFile < existing.firstAsset)) {
      existing.firstAsset = r.regressionFile
    }
    bucket.byFamily[r.family] = existing
  }
  if ((r.severity === 'P0' || r.severity === 'P1') && r.status === '已修' && (!r.hasShouldRed || !r.hasPermanentRegression)) {
    bucket.unattributedHigh.push({
      id: r.id,
      severity: r.severity,
      hasShouldRed: r.hasShouldRed,
      hasPermanentRegression: r.hasPermanentRegression,
    })
  }
}

function pct(part: number, total: number): number {
  if (!total) return 0
  return Number(((part / total) * 100).toFixed(1))
}

function summarizeBucket(bucket: EscapeBucketCounts, familyDefs: Record<string, FamilyDef> = {}): EscapeWindowSummary {
  const total = bucket.total
  const archived = bucket.archived
  const live = total - archived
  const bySeverity: Record<string, number> = {
    ...Object.fromEntries(SEVERITY_ORDER.map(k => [k, 0])),
    ...bucket.bySeverity,
  }
  const byLane: Record<'spec' | 'e2e' | 'checks' | 'entry' | 'wholeClient' | 'mutant' | 'direct' | 'other' | 'untagged', number> & Record<string, number> = {
    spec: 0, e2e: 0, checks: 0, entry: 0, wholeClient: 0, mutant: 0, direct: 0, other: 0, untagged: 0,
    ...bucket.byLane,
  }
  const byFamily: FamilySummary[] = Object.entries(bucket.byFamily)
    .map(([family, entry]) => {
      const def = familyDefs[family] ?? {}
      return {
        family,
        label: def.label ?? family,
        count: entry.count,
        openCount: entry.openCount,
        owner: def.owner ?? '-',
        asset: def.asset ?? (entry.firstAsset || '-'),
        status: def.status ?? 'live',
      }
    })
    .sort((a, b) => b.count - a.count || a.family.localeCompare(b.family))
  const topPrefixes = Object.entries(bucket.byPrefix)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([prefix, count]) => ({ prefix, count, sharePct: pct(count, total) }))

  return {
    total,
    archived,
    live,
    p0p1: bucket.p0p1,
    p0p1SharePct: pct(bucket.p0p1, total),
    bySeverity,
    byStatus: { ...bucket.byStatus },
    attribution: {
      withShouldRed: bucket.withShouldRed,
      shouldRedPct: pct(bucket.withShouldRed, total),
      withPermanentRegression: bucket.withPermanentRegression,
      permanentRegressionPct: pct(bucket.withPermanentRegression, total),
      withMutantOrProveRed: bucket.withMutantOrProveRed,
      mutantOrProveRedPct: pct(bucket.withMutantOrProveRed, total),
    },
    lanes: byLane,
    barriers: { ...bucket.byBarrier },
    families: {
      mapped: bucket.familyMapped,
      unmapped: bucket.familyUnmapped,
      byFamily,
    },
    topPrefixes,
    unattributedHigh: [...bucket.unattributedHigh].sort((a, b) => a.id.localeCompare(b.id)),
  }
}

/**
 * Scan `_backlog/_archive/bugs/`, `_backlog/bugs/`, and `_backlog/_archive/escape-stats.json`
 * read-only and compute severity, escaped-barrier, defect-family, and regression-lane distributions.
 */
export function analyzeBugEscapes(
  root: string = repoRoot(),
  { days = DEFAULT_DAYS, now = localDate() }: { days?: number; now?: string } = {},
) {
  const ledger = loadFamilyLedger(root)
  const coldEscape = readBacklogEscapeStats(root)
  let allBucket = coldEscape ? mergeEscapeBuckets(emptyEscapeBucket(), coldEscape.historicalRollup) : emptyEscapeBucket()
  let recentBucket = emptyEscapeBucket()

  if (coldEscape) {
    for (const date of Object.keys(coldEscape.recentDailyBuckets).sort()) {
      const dayBucket = coldEscape.recentDailyBuckets[date]
      if (!dayBucket) continue
      allBucket = mergeEscapeBuckets(allBucket, dayBucket)
      const diff = dayDiff(date, now)
      if (diff !== null && diff >= 0 && diff <= days) {
        recentBucket = mergeEscapeBuckets(recentBucket, dayBucket)
      }
    }
  }

  const pools: Array<readonly [string, boolean]> = [['_backlog/_archive/bugs', true], ['_backlog/bugs', false]]
  for (const [rel, archived] of pools) {
    const dir = path.join(root, rel)
    if (!fs.existsSync(dir)) continue
    for (const name of fs.readdirSync(dir).sort()) {
      if (!name.endsWith('.md') || name === 'README.md') continue
      const record = parseBugRecord(path.join(dir, name), archived, ledger)
      addBugRecordToBucket(allBucket, record)
      if (record.opened) {
        const diff = dayDiff(record.opened, now)
        if (diff !== null && diff >= 0 && diff <= days) {
          addBugRecordToBucket(recentBucket, record)
        }
      }
    }
  }

  return {
    schema: 'bizsim-escape-rate/1',
    now,
    windowDays: days,
    all: summarizeBucket(allBucket, ledger.families),
    recent: summarizeBucket(recentBucket, ledger.families),
  }
}

function formatWindow(
  label: string,
  summary: EscapeWindowSummary,
  { showFamilies = false }: { showFamilies?: boolean } = {},
): string[] {
  const lines = [
    `## ${label}`,
    `- total: ${summary.total} (archived: ${summary.archived}, live: ${summary.live}) | P0/P1: ${summary.p0p1} (${summary.p0p1SharePct}%)`,
    `- severity: P0=${summary.bySeverity.P0} P1=${summary.bySeverity.P1} P2=${summary.bySeverity.P2} P3=${summary.bySeverity.P3} unknown=${summary.bySeverity.unknown}`,
    `- attribution: 本该红的检查=${summary.attribution.withShouldRed}/${summary.total} (${summary.attribution.shouldRedPct}%) | 永久回归=${summary.attribution.withPermanentRegression}/${summary.total} (${summary.attribution.permanentRegressionPct}%) | prove-red/mutant=${summary.attribution.withMutantOrProveRed}/${summary.total} (${summary.attribution.mutantOrProveRedPct}%)`,
    `- regression lanes: spec=${summary.lanes.spec} e2e=${summary.lanes.e2e} checks=${summary.lanes.checks} wholeClient=${summary.lanes.wholeClient} entry=${summary.lanes.entry} mutant=${summary.lanes.mutant} direct=${summary.lanes.direct} other=${summary.lanes.other} untagged=${summary.lanes.untagged}`,
  ]
  const barriers = Object.entries(summary.barriers)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k, v]) => `${k}=${v}`)
    .join(', ')
  if (barriers) lines.push(`- escaped barriers: ${barriers}`)
  if (showFamilies) {
    lines.push(`- defect families: mapped=${summary.families.mapped} unmapped=${summary.families.unmapped}`)
    for (const f of summary.families.byFamily) {
      lines.push(`  - ${f.family}: count=${f.count} open=${f.openCount} status=${f.status} owner=${f.owner} asset=${f.asset}`)
    }
  }
  if (summary.topPrefixes.length > 0) {
    lines.push(`- top target suites: ${summary.topPrefixes.map(p => `${p.prefix}:${p.count}`).join(', ')}`)
  }
  lines.push(`- fixed P0/P1 missing attribution: ${summary.unattributedHigh.length}`)
  return lines
}

/** Format human-readable defect escape attribution report. */
export function formatEscapeReport(
  report: ReturnType<typeof analyzeBugEscapes>,
  { showFamilies = false }: { showFamilies?: boolean } = {},
): string {
  const lines = [
    `# Defect Escape Attribution Ledger (as of ${report.now})`,
    '',
    ...formatWindow('All History', report.all, { showFamilies }),
    '',
    ...formatWindow(`Recent ${report.windowDays} Days`, report.recent, { showFamilies }),
  ]
  return `${lines.join('\n')}\n`
}

function parseCliArgs(argv: string[]): EscapeCliOptions {
  const normalized = argv[0] === '--' ? argv.slice(1) : argv
  const out: EscapeCliOptions = { json: false, help: false, families: false, days: DEFAULT_DAYS, now: localDate() }
  for (let i = 0; i < normalized.length; i += 1) {
    const arg = normalized[i] ?? ''
    if (arg === '--json') out.json = true
    else if (arg === '--families') out.families = true
    else if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--days') {
      const val = Number(normalized[i + 1])
      if (!Number.isInteger(val) || val < 1) throw new Error('--days must be a positive integer')
      out.days = val
      i += 1
    } else if (arg === '--now') {
      const val = normalized[i + 1] ?? ''
      const parsedMs = /^\d{4}-\d{2}-\d{2}$/.test(val) ? Date.parse(`${val}T00:00:00Z`) : NaN
      if (!Number.isFinite(parsedMs) || new Date(parsedMs).toISOString().slice(0, 10) !== val) {
        throw new Error('--now must be a valid YYYY-MM-DD calendar date')
      }
      out.now = val
      i += 1
    } else {
      throw new Error(`unknown argument: ${arg}`)
    }
  }
  return out
}

export function runCli(argv: string[] = process.argv.slice(2), io: CliIo = { stdout: process.stdout, stderr: process.stderr }): number {
  let opts: EscapeCliOptions
  try {
    opts = parseCliArgs(argv)
  } catch (error) {
    io.stderr.write(`escape-rate: ${errorMessage(error)}\n`)
    return 2
  }
  if (opts.help) {
    io.stdout.write('usage: node probes/analyze/escape-rate.ts [--days <N>] [--now YYYY-MM-DD] [--families] [--json]\n')
    return 0
  }
  const report = analyzeBugEscapes(repoRoot(), { days: opts.days, now: opts.now })
  io.stdout.write(opts.json ? `${JSON.stringify(report, null, 2)}\n` : formatEscapeReport(report, { showFamilies: opts.families }))
  return 0
}

process.stdout.on('error', exitOnEpipe)

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) process.exitCode = runCli()
