import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

/** Repo-relative path of the slim core backlog cold ledger. */
export const BACKLOG_LEDGER_REL = '_backlog/_archive/ledger.json'

/** Repo-relative path of the dedicated backlog escape-rate cold snapshot. */
export const BACKLOG_ESCAPE_STATS_REL = '_backlog/_archive/escape-stats.json'

/** Supported schema version for backlog archive JSON ledgers. */
export const BACKLOG_LEDGER_SCHEMA = 1

/** Rolling retention window (days) for daily escape buckets before folding into `historicalRollup`. */
export const ESCAPE_BUCKET_RETENTION_DAYS = 90

/** Non-blocking advisory threshold for `_backlog/_archive/` tracked/on-disk file count. */
export const BACKLOG_CAPACITY_ADVISORY_FILES = 250

/** Soft gate warning threshold for `_backlog/_archive/` file count (triggers when uncompacted). */
export const BACKLOG_CAPACITY_WARN_FILES = 350

/** Soft gate warning threshold for `_backlog/_archive/bugs/` count. */
export const BACKLOG_CAPACITY_WARN_BUGS = 120

/** Closed inclusive numeric BUG ID interval `[min, max]`. */
export type BugInterval = readonly [number, number]

/** Per-defect-family aggregate stored inside an escape-stats bucket. */
export interface EscapeBucketFamily {
  count: number
  openCount: number
  firstAsset?: string
}

/** High-severity fixed bug missing required attribution recorded for exact parity. */
export interface UnattributedHighEntry {
  id: string
  severity: string
  hasShouldRed: boolean
  hasPermanentRegression: boolean
}

/** Pre-aggregated escape-rate metrics for a day or historical rollup. */
export interface EscapeBucketCounts {
  total: number
  archived: number
  p0p1: number
  bySeverity: Record<string, number>
  byStatus: Record<string, number>
  withShouldRed: number
  withPermanentRegression: number
  withMutantOrProveRed: number
  byLane: Record<string, number>
  bySource: Record<string, number>
  byBarrier: Record<string, number>
  byPrefix: Record<string, number>
  familyMapped: number
  familyUnmapped: number
  byFamily: Record<string, EscapeBucketFamily>
  unattributedHigh: UnattributedHighEntry[]
}

/** Compact cold summary extracted when updating `_backlog/_archive/research/README.md`. */
export interface PrunedResearchSummary {
  slug: string
  archived: string | null
  conclusion: string
}

/** One atomic backlog GC batch anchored to a pre-cutover parent commit SHA. */
export interface BacklogLedgerEpoch {
  id: string
  date: string
  parentSha: string
  counts: {
    bugs: number
    issues: number
    research: number
  }
  bugs: BugInterval[]
  legacyBugs?: string[]
  issues: string[]
  research: string[]
}

/** Derived pruned-ID index synthesized from `epochs[]`. */
export interface DerivedPrunedIds {
  bugs: BugInterval[]
  legacyBugs?: string[]
  issues: string[]
  research: string[]
}

/** Complete schema v1 core backlog archive ledger (`prunedIds` derived from `epochs[]`). */
export interface BacklogArchiveLedger {
  schema: 1
  watermark: {
    nextBugIdFloor: number
  }
  coveredRedirects: string[]
  epochs: BacklogLedgerEpoch[]
  prunedIds: DerivedPrunedIds
}

/** Dedicated schema v1 cold escape-rate snapshot stored at `_backlog/_archive/escape-stats.json`. */
export interface BacklogEscapeStats {
  schema: 1
  historicalRollup: EscapeBucketCounts
  recentDailyBuckets: Record<string, EscapeBucketCounts>
}

/** On-disk file counts for `_backlog/_archive/`. */
export interface BacklogArchiveCapacityStats {
  totalFiles: number
  bugs: number
  issues: number
  researchThreads: number
  researchFiles: number
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const SHA40_RE = /^[0-9a-f]{40}$/i

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

/** Return an empty escape-rate aggregation bucket. */
export function emptyEscapeBucket(): EscapeBucketCounts {
  return {
    total: 0,
    archived: 0,
    p0p1: 0,
    bySeverity: {},
    byStatus: {},
    withShouldRed: 0,
    withPermanentRegression: 0,
    withMutantOrProveRed: 0,
    byLane: {},
    bySource: {},
    byBarrier: {},
    byPrefix: {},
    familyMapped: 0,
    familyUnmapped: 0,
    byFamily: {},
    unattributedHigh: [],
  }
}

function addNumberMap(target: Record<string, number>, source: Record<string, number>): void {
  for (const [key, value] of Object.entries(source)) {
    target[key] = (target[key] ?? 0) + value
  }
}

/** Merge `source` bucket counts into a deep copy of `base` (commutative `firstAsset` min). */
export function mergeEscapeBuckets(base: EscapeBucketCounts, source: EscapeBucketCounts): EscapeBucketCounts {
  const out: EscapeBucketCounts = {
    total: base.total + source.total,
    archived: base.archived + source.archived,
    p0p1: base.p0p1 + source.p0p1,
    bySeverity: { ...base.bySeverity },
    byStatus: { ...base.byStatus },
    withShouldRed: base.withShouldRed + source.withShouldRed,
    withPermanentRegression: base.withPermanentRegression + source.withPermanentRegression,
    withMutantOrProveRed: base.withMutantOrProveRed + source.withMutantOrProveRed,
    byLane: { ...base.byLane },
    bySource: { ...base.bySource },
    byBarrier: { ...base.byBarrier },
    byPrefix: { ...base.byPrefix },
    familyMapped: base.familyMapped + source.familyMapped,
    familyUnmapped: base.familyUnmapped + source.familyUnmapped,
    byFamily: {},
    unattributedHigh: [...base.unattributedHigh, ...source.unattributedHigh],
  }
  addNumberMap(out.bySeverity, source.bySeverity)
  addNumberMap(out.byStatus, source.byStatus)
  addNumberMap(out.byLane, source.byLane)
  addNumberMap(out.bySource, source.bySource)
  addNumberMap(out.byBarrier, source.byBarrier)
  addNumberMap(out.byPrefix, source.byPrefix)

  for (const [family, info] of Object.entries(base.byFamily)) {
    out.byFamily[family] = { ...info }
  }
  for (const [family, info] of Object.entries(source.byFamily)) {
    const existing = out.byFamily[family]
    if (!existing) {
      out.byFamily[family] = { ...info }
      continue
    }
    existing.count += info.count
    existing.openCount += info.openCount
    if (info.firstAsset && (!existing.firstAsset || info.firstAsset < existing.firstAsset)) {
      existing.firstAsset = info.firstAsset
    }
  }
  return out
}

/** Parse numeric BUG id (`BUG-123-slug` or `BUG-123`) while leaving non-numeric stems null. */
export function extractBugNumber(stemOrPath: string): number | null {
  const base = path.posix.basename(stemOrPath.replaceAll('\\', '/'), '.md')
  const match = /^BUG-(\d+)(?:-|$)/i.exec(base)
  if (!match?.[1]) return null
  const num = Number(match[1])
  return Number.isSafeInteger(num) && num >= 1 ? num : null
}

/** Compress sorted/unsorted bug numbers into sorted disjoint closed intervals. */
export function compressBugIntervals(numbers: readonly number[]): BugInterval[] {
  const unique = [...new Set(numbers.filter(n => Number.isInteger(n) && n >= 1))].sort((a, b) => a - b)
  const intervals: Array<[number, number]> = []
  for (const num of unique) {
    const last = intervals.at(-1)
    if (last && num <= last[1] + 1) {
      last[1] = Math.max(last[1], num)
    } else {
      intervals.push([num, num])
    }
  }
  return intervals
}

/** Merge and normalize closed integer intervals into sorted disjoint ranges. */
export function normalizeBugIntervals(intervals: readonly BugInterval[]): BugInterval[] {
  const sorted = intervals
    .filter(([lo, hi]) => Number.isInteger(lo) && Number.isInteger(hi) && lo >= 1 && lo <= hi)
    .map(([lo, hi]): [number, number] => [lo, hi])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const out: Array<[number, number]> = []
  for (const [lo, hi] of sorted) {
    const last = out.at(-1)
    if (last && lo <= last[1] + 1) {
      last[1] = Math.max(last[1], hi)
    } else {
      out.push([lo, hi])
    }
  }
  return out
}

/** Return true when `num` lies inside any interval of `intervals`. */
export function bugNumberInIntervals(num: number, intervals: readonly BugInterval[]): boolean {
  return intervals.some(([lo, hi]) => num >= lo && num <= hi)
}

function intervalsSubsetOf(subset: readonly BugInterval[], superset: readonly BugInterval[]): boolean {
  const normSub = normalizeBugIntervals(subset)
  const normSup = normalizeBugIntervals(superset)
  for (const [lo, hi] of normSub) {
    if (!normSup.some(([sLo, sHi]) => sLo <= lo && hi <= sHi)) return false
  }
  return true
}

/** Highest BUG id encoded in `intervals`, or 0 when empty. */
export function maxBugIntervalId(intervals: readonly BugInterval[]): number {
  let max = 0
  for (const [, hi] of intervals) {
    if (hi > max) max = hi
  }
  return max
}

/** Calendar day difference `(toIso - fromIso)` in days, or `null` on invalid date strings. */
export function isoDayDiff(fromIso: string, toIso: string): number | null {
  if (!ISO_DATE_RE.test(fromIso) || !ISO_DATE_RE.test(toIso)) return null
  const a = Date.parse(`${fromIso}T00:00:00Z`)
  const b = Date.parse(`${toIso}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null
  return Math.floor((b - a) / 86_400_000)
}

/** Derive cumulative pruned IDs cleanly from `epochs[]` so disk `ledger.json` never duplicates lists. */
export function derivePrunedIds(epochs: readonly BacklogLedgerEpoch[]): DerivedPrunedIds {
  const allBugRanges: BugInterval[] = []
  const legacySet = new Set<string>()
  const issueSet = new Set<string>()
  const researchSet = new Set<string>()
  for (const ep of epochs) {
    allBugRanges.push(...ep.bugs)
    for (const s of ep.legacyBugs ?? []) legacySet.add(s)
    for (const s of ep.issues) issueSet.add(s)
    for (const s of ep.research) researchSet.add(s)
  }
  const legacyBugs = [...legacySet].sort()
  return {
    bugs: normalizeBugIntervals(allBugRanges),
    ...(legacyBugs.length > 0 ? { legacyBugs } : {}),
    issues: [...issueSet].sort(),
    research: [...researchSet].sort(),
  }
}

/** Fold daily buckets strictly older than `retentionDays` from `nowIso` into `historicalRollup`. */
export function foldExpiredBuckets(
  stats: BacklogEscapeStats,
  nowIso: string,
  retentionDays: number = ESCAPE_BUCKET_RETENTION_DAYS,
): BacklogEscapeStats {
  const recentDailyBuckets: Record<string, EscapeBucketCounts> = {}
  let historicalRollup = stats.historicalRollup
  const dates = Object.keys(stats.recentDailyBuckets).sort()
  for (const date of dates) {
    const bucket = stats.recentDailyBuckets[date]
    if (!bucket) continue
    const diff = isoDayDiff(date, nowIso)
    if (diff !== null && diff > retentionDays) {
      historicalRollup = mergeEscapeBuckets(historicalRollup, bucket)
    } else {
      recentDailyBuckets[date] = bucket
    }
  }
  return {
    schema: BACKLOG_LEDGER_SCHEMA,
    historicalRollup,
    recentDailyBuckets,
  }
}

/** Create a clean empty schema v1 core ledger. */
export function createEmptyBacklogLedger(): BacklogArchiveLedger {
  return {
    schema: BACKLOG_LEDGER_SCHEMA,
    watermark: { nextBugIdFloor: 0 },
    coveredRedirects: [],
    epochs: [],
    prunedIds: {
      bugs: [],
      issues: [],
      research: [],
    },
  }
}

/** Create a clean empty schema v1 escape-stats snapshot. */
export function createEmptyEscapeStats(): BacklogEscapeStats {
  return {
    schema: BACKLOG_LEDGER_SCHEMA,
    historicalRollup: emptyEscapeBucket(),
    recentDailyBuckets: {},
  }
}

function readStringArray(val: unknown): string[] {
  if (!isUnknownArray(val)) return []
  return val.filter((item): item is string => typeof item === 'string' && item.length > 0)
}

function readNumberRecord(val: unknown): Record<string, number> {
  if (!isPlainObject(val)) return {}
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(val)) {
    if (typeof v === 'number') out[k] = v
  }
  return out
}

function readBucket(val: unknown): EscapeBucketCounts {
  const out = emptyEscapeBucket()
  if (!isPlainObject(val)) return out
  out.total = typeof val.total === 'number' ? val.total : 0
  out.archived = typeof val.archived === 'number' ? val.archived : 0
  out.p0p1 = typeof val.p0p1 === 'number' ? val.p0p1 : 0
  out.withShouldRed = typeof val.withShouldRed === 'number' ? val.withShouldRed : 0
  out.withPermanentRegression = typeof val.withPermanentRegression === 'number' ? val.withPermanentRegression : 0
  out.withMutantOrProveRed = typeof val.withMutantOrProveRed === 'number' ? val.withMutantOrProveRed : 0
  out.familyMapped = typeof val.familyMapped === 'number' ? val.familyMapped : 0
  out.familyUnmapped = typeof val.familyUnmapped === 'number' ? val.familyUnmapped : 0
  out.bySeverity = readNumberRecord(val.bySeverity)
  out.byStatus = readNumberRecord(val.byStatus)
  out.byLane = readNumberRecord(val.byLane)
  out.bySource = readNumberRecord(val.bySource)
  out.byBarrier = readNumberRecord(val.byBarrier)
  out.byPrefix = readNumberRecord(val.byPrefix)
  if (isPlainObject(val.byFamily)) {
    for (const [fam, info] of Object.entries(val.byFamily)) {
      if (!isPlainObject(info) || typeof info.count !== 'number' || typeof info.openCount !== 'number') continue
      out.byFamily[fam] = {
        count: info.count,
        openCount: info.openCount,
        ...(typeof info.firstAsset === 'string' ? { firstAsset: info.firstAsset } : {}),
      }
    }
  }
  if (isUnknownArray(val.unattributedHigh)) {
    for (const entry of val.unattributedHigh) {
      if (!isPlainObject(entry) || typeof entry.id !== 'string' || typeof entry.severity !== 'string') continue
      out.unattributedHigh.push({
        id: entry.id,
        severity: entry.severity,
        hasShouldRed: Boolean(entry.hasShouldRed),
        hasPermanentRegression: Boolean(entry.hasPermanentRegression),
      })
    }
  }
  return out
}

function readIntervals(val: unknown): BugInterval[] {
  if (!isUnknownArray(val)) return []
  const pairs: BugInterval[] = []
  for (const item of val) {
    if (!isUnknownArray(item) || item.length !== 2) continue
    const [lo, hi] = item
    if (typeof lo === 'number' && typeof hi === 'number') pairs.push([lo, hi])
  }
  return normalizeBugIntervals(pairs)
}

function readEpochs(val: unknown): BacklogLedgerEpoch[] {
  if (!isUnknownArray(val)) return []
  const epochs: BacklogLedgerEpoch[] = []
  for (const ep of val) {
    if (!isPlainObject(ep) || typeof ep.id !== 'string' || typeof ep.date !== 'string' || typeof ep.parentSha !== 'string') {
      continue
    }
    const counts = isPlainObject(ep.counts) ? ep.counts : {}
    const legacy = readStringArray(ep.legacyBugs)
    epochs.push({
      id: ep.id,
      date: ep.date,
      parentSha: ep.parentSha,
      counts: {
        bugs: typeof counts.bugs === 'number' ? counts.bugs : 0,
        issues: typeof counts.issues === 'number' ? counts.issues : 0,
        research: typeof counts.research === 'number' ? counts.research : 0,
      },
      bugs: readIntervals(ep.bugs),
      ...(legacy.length > 0 ? { legacyBugs: legacy } : {}),
      issues: readStringArray(ep.issues),
      research: readStringArray(ep.research),
    })
  }
  return epochs
}

function normalizeLedger(raw: Record<string, unknown>): BacklogArchiveLedger {
  const watermarkObj = isPlainObject(raw.watermark) ? raw.watermark : {}
  const epochs = readEpochs(raw.epochs)
  return {
    schema: BACKLOG_LEDGER_SCHEMA,
    watermark: {
      nextBugIdFloor: typeof watermarkObj.nextBugIdFloor === 'number' ? watermarkObj.nextBugIdFloor : 0,
    },
    coveredRedirects: readStringArray(raw.coveredRedirects),
    epochs,
    prunedIds: derivePrunedIds(epochs),
  }
}

function normalizeEscapeStats(raw: Record<string, unknown>): BacklogEscapeStats {
  const recentRaw = isPlainObject(raw.recentDailyBuckets) ? raw.recentDailyBuckets : {}
  const recentDailyBuckets: Record<string, EscapeBucketCounts> = {}
  for (const date of Object.keys(recentRaw).sort()) {
    recentDailyBuckets[date] = readBucket(recentRaw[date])
  }
  return {
    schema: BACKLOG_LEDGER_SCHEMA,
    historicalRollup: readBucket(raw.historicalRollup),
    recentDailyBuckets,
  }
}

/** Read and parse `_backlog/_archive/ledger.json`, returning `null` if absent and throwing if corrupt. */
export function readBacklogLedgerStrict(root: string): BacklogArchiveLedger | null {
  const file = path.join(root, BACKLOG_LEDGER_REL)
  if (!fs.existsSync(file)) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`${BACKLOG_LEDGER_REL}: corrupt JSON (${error instanceof Error ? error.message : String(error)})`)
  }
  if (!isPlainObject(parsed)) {
    throw new Error(`${BACKLOG_LEDGER_REL}: expected a JSON object`)
  }
  const shapeErrors = validateLedgerShape(parsed)
  if (shapeErrors.length > 0) {
    throw new Error(`${BACKLOG_LEDGER_REL}: invalid schema (${shapeErrors.join('; ')})`)
  }
  return normalizeLedger(parsed)
}

/** Read and parse `_backlog/_archive/escape-stats.json`, returning `null` if absent and throwing if corrupt. */
export function readBacklogEscapeStatsStrict(root: string): BacklogEscapeStats | null {
  const file = path.join(root, BACKLOG_ESCAPE_STATS_REL)
  if (!fs.existsSync(file)) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`${BACKLOG_ESCAPE_STATS_REL}: corrupt JSON (${error instanceof Error ? error.message : String(error)})`)
  }
  if (!isPlainObject(parsed)) {
    throw new Error(`${BACKLOG_ESCAPE_STATS_REL}: expected a JSON object`)
  }
  const shapeErrors = validateEscapeStatsShape(parsed)
  if (shapeErrors.length > 0) {
    throw new Error(`${BACKLOG_ESCAPE_STATS_REL}: invalid schema (${shapeErrors.join('; ')})`)
  }
  return normalizeEscapeStats(parsed)
}

/** Read and parse `_backlog/_archive/ledger.json`, returning `null` if missing or invalid. */
export function readBacklogLedger(root: string): BacklogArchiveLedger | null {
  const file = path.join(root, BACKLOG_LEDGER_REL)
  if (!fs.existsSync(file)) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
  if (!isPlainObject(parsed) || validateLedgerShape(parsed).length > 0) return null
  return normalizeLedger(parsed)
}

/** Read and parse `_backlog/_archive/escape-stats.json`, returning `null` if missing or invalid. */
export function readBacklogEscapeStats(root: string): BacklogEscapeStats | null {
  const file = path.join(root, BACKLOG_ESCAPE_STATS_REL)
  if (!fs.existsSync(file)) return null
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return null
  }
  if (!isPlainObject(parsed) || validateEscapeStatsShape(parsed).length > 0) return null
  return normalizeEscapeStats(parsed)
}

function compactArrayLines(items: readonly string[], chunkSize = 8): string[] {
  if (items.length === 0) return []
  const lines: string[] = []
  for (let i = 0; i < items.length; i += chunkSize) {
    const slice = items.slice(i, i + chunkSize).map(item => JSON.stringify(item)).join(', ')
    const suffix = i + chunkSize < items.length ? ',' : ''
    lines.push(`    ${slice}${suffix}`)
  }
  return lines
}

/** Persist `_backlog/_archive/ledger.json` compactly without redundant derived lists. */
export function writeBacklogLedger(root: string, ledger: BacklogArchiveLedger): void {
  const file = path.join(root, BACKLOG_LEDGER_REL)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const redirects = compactArrayLines(ledger.coveredRedirects)
  const epochs = ledger.epochs.map((ep, idx) => {
    const suffix = idx + 1 < ledger.epochs.length ? ',' : ''
    return `    ${JSON.stringify(ep)}${suffix}`
  })
  const lines = [
    '{',
    `  "schema": ${BACKLOG_LEDGER_SCHEMA},`,
    `  "watermark": ${JSON.stringify(ledger.watermark)},`,
    ...(redirects.length === 0
      ? ['  "coveredRedirects": [],']
      : ['  "coveredRedirects": [', ...redirects, '  ],']),
    ...(epochs.length === 0
      ? ['  "epochs": []']
      : ['  "epochs": [', ...epochs, '  ]']),
    '}',
  ]
  fs.writeFileSync(file, `${lines.join('\n')}\n`, 'utf8')
}

/** Persist `_backlog/_archive/escape-stats.json` compactly with one line per date bucket. */
export function writeBacklogEscapeStats(root: string, stats: BacklogEscapeStats): void {
  const file = path.join(root, BACKLOG_ESCAPE_STATS_REL)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const dates = Object.keys(stats.recentDailyBuckets).sort()
  const dateLines = dates.map((date, idx) => {
    const suffix = idx + 1 < dates.length ? ',' : ''
    return `    ${JSON.stringify(date)}: ${JSON.stringify(stats.recentDailyBuckets[date])}${suffix}`
  })
  const lines = [
    '{',
    `  "schema": ${BACKLOG_LEDGER_SCHEMA},`,
    `  "historicalRollup": ${JSON.stringify(stats.historicalRollup)},`,
    ...(dateLines.length === 0
      ? ['  "recentDailyBuckets": {}']
      : ['  "recentDailyBuckets": {', ...dateLines, '  }']),
    '}',
  ]
  fs.writeFileSync(file, `${lines.join('\n')}\n`, 'utf8')
}

function validateNumberRecord(val: unknown, label: string, errors: string[]): void {
  if (!isPlainObject(val)) {
    errors.push(`${label} must be an object`)
    return
  }
  for (const [k, count] of Object.entries(val)) {
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) {
      errors.push(`${label}.${k} must be a non-negative integer`)
    }
  }
}

function validateBucket(val: unknown, label: string, errors: string[]): void {
  if (!isPlainObject(val)) {
    errors.push(`${label} must be an object`)
    return
  }
  for (const numField of [
    'total', 'archived', 'p0p1', 'withShouldRed', 'withPermanentRegression',
    'withMutantOrProveRed', 'familyMapped', 'familyUnmapped',
  ] as const) {
    const n = val[numField]
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0) {
      errors.push(`${label}.${numField} must be a non-negative integer`)
    }
  }
  validateNumberRecord(val.bySeverity, `${label}.bySeverity`, errors)
  validateNumberRecord(val.byStatus, `${label}.byStatus`, errors)
  validateNumberRecord(val.byLane, `${label}.byLane`, errors)
  if (val.bySource !== undefined) validateNumberRecord(val.bySource, `${label}.bySource`, errors)
  validateNumberRecord(val.byBarrier, `${label}.byBarrier`, errors)
  validateNumberRecord(val.byPrefix, `${label}.byPrefix`, errors)
  if (!isPlainObject(val.byFamily)) {
    errors.push(`${label}.byFamily must be an object`)
  } else {
    for (const [fam, entry] of Object.entries(val.byFamily)) {
      if (!isPlainObject(entry)
        || typeof entry.count !== 'number' || !Number.isInteger(entry.count) || entry.count < 0
        || typeof entry.openCount !== 'number' || !Number.isInteger(entry.openCount) || entry.openCount < 0) {
        errors.push(`${label}.byFamily.${fam} has invalid counts`)
      }
    }
  }
  if (!isUnknownArray(val.unattributedHigh)) {
    errors.push(`${label}.unattributedHigh must be an array`)
  }
}

function validateIntervals(val: unknown, label: string, errors: string[]): void {
  if (!isUnknownArray(val)) {
    errors.push(`${label} must be an array`)
    return
  }
  for (const pair of val) {
    if (!isUnknownArray(pair) || pair.length !== 2) {
      errors.push(`${label} entry must be [lo, hi]`)
      continue
    }
    const [lo, hi] = pair
    if (typeof lo !== 'number' || typeof hi !== 'number' || !Number.isInteger(lo) || !Number.isInteger(hi) || lo < 1 || lo > hi) {
      errors.push(`${label} invalid interval ${JSON.stringify(pair)}`)
    }
  }
}

function validateStringArray(val: unknown, label: string, errors: string[]): void {
  if (!isUnknownArray(val) || val.some(item => typeof item !== 'string' || !item)) {
    errors.push(`${label} must be an array of non-empty strings`)
  }
}

function validateEpochs(val: unknown, errors: string[]): void {
  if (!isUnknownArray(val)) {
    errors.push('epochs must be an array')
    return
  }
  const seenIds = new Set<string>()
  for (let i = 0; i < val.length; i += 1) {
    const ep = val[i]
    const label = `epochs[${i}]`
    if (!isPlainObject(ep)) {
      errors.push(`${label} must be an object`)
      continue
    }
    if (typeof ep.id !== 'string' || !ep.id) errors.push(`${label}.id must be a non-empty string`)
    else if (seenIds.has(ep.id)) errors.push(`duplicate epoch id: ${ep.id}`)
    else seenIds.add(ep.id)
    if (typeof ep.date !== 'string' || !ISO_DATE_RE.test(ep.date)) errors.push(`${label}.date must be YYYY-MM-DD`)
    if (typeof ep.parentSha !== 'string' || !SHA40_RE.test(ep.parentSha)) errors.push(`${label}.parentSha must be 40-char git SHA`)
    validateIntervals(ep.bugs, `${label}.bugs`, errors)
    if (ep.legacyBugs !== undefined) validateStringArray(ep.legacyBugs, `${label}.legacyBugs`, errors)
    validateStringArray(ep.issues, `${label}.issues`, errors)
    validateStringArray(ep.research, `${label}.research`, errors)
  }
}

function validateLedgerShape(raw: Record<string, unknown>): string[] {
  const errors: string[] = []
  if (raw.schema !== BACKLOG_LEDGER_SCHEMA) {
    errors.push(`unsupported schema ${String(raw.schema)}; expected ${BACKLOG_LEDGER_SCHEMA}`)
  }
  if (!isPlainObject(raw.watermark) || typeof raw.watermark.nextBugIdFloor !== 'number'
    || !Number.isInteger(raw.watermark.nextBugIdFloor) || raw.watermark.nextBugIdFloor < 0) {
    errors.push('watermark.nextBugIdFloor must be a non-negative integer')
  }
  validateStringArray(raw.coveredRedirects, 'coveredRedirects', errors)
  validateEpochs(raw.epochs, errors)
  return errors
}

function validateEscapeStatsShape(raw: Record<string, unknown>): string[] {
  const errors: string[] = []
  if (raw.schema !== BACKLOG_LEDGER_SCHEMA) {
    errors.push(`unsupported schema ${String(raw.schema)}; expected ${BACKLOG_LEDGER_SCHEMA}`)
  }
  validateBucket(raw.historicalRollup, 'historicalRollup', errors)
  if (!isPlainObject(raw.recentDailyBuckets)) {
    errors.push('recentDailyBuckets must be an object')
  } else {
    for (const [date, bucket] of Object.entries(raw.recentDailyBuckets)) {
      if (!ISO_DATE_RE.test(date)) errors.push(`recentDailyBuckets invalid date key: ${date}`)
      validateBucket(bucket, `recentDailyBuckets.${date}`, errors)
    }
  }
  return errors
}

function readGitHeadObject(root: string, rel: string): Record<string, unknown> | null {
  if (!fs.existsSync(path.join(root, '.git'))) return null
  try {
    const raw = execFileSync('git', ['show', `HEAD:${rel}`], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const parsed: unknown = JSON.parse(raw)
    return isPlainObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

function readGitHeadLedger(root: string): BacklogArchiveLedger | null {
  const parsed = readGitHeadObject(root, BACKLOG_LEDGER_REL)
  if (!parsed || validateLedgerShape(parsed).length > 0) return null
  return normalizeLedger(parsed)
}

function readGitHeadEscapeStats(root: string): BacklogEscapeStats | null {
  const parsed = readGitHeadObject(root, BACKLOG_ESCAPE_STATS_REL)
  if (!parsed || validateEscapeStatsShape(parsed).length > 0) return null
  return normalizeEscapeStats(parsed)
}

function maxBugIdInDir(dir: string): number {
  if (!fs.existsSync(dir)) return 0
  let max = 0
  for (const name of fs.readdirSync(dir)) {
    const num = extractBugNumber(name)
    if (num !== null && num > max) max = num
  }
  return max
}

function disjointnessErrors(root: string, ledger: BacklogArchiveLedger, errors: string[]): void {
  const legacyBugSet = new Set(ledger.prunedIds.legacyBugs ?? [])
  for (const rel of ['_backlog/bugs', '_backlog/_archive/bugs']) {
    const dir = path.join(root, rel)
    if (!fs.existsSync(dir)) continue
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.md') || name === 'README.md') continue
      const stem = name.replace(/\.md$/, '')
      const num = extractBugNumber(stem)
      if ((num !== null && bugNumberInIntervals(num, ledger.prunedIds.bugs)) || legacyBugSet.has(stem)) {
        errors.push(`${BACKLOG_LEDGER_REL}: pruned bug ${stem} still exists on disk at ${rel}/${name}`)
      }
    }
  }
  const prunedIssues = new Set(ledger.prunedIds.issues)
  const issueArchive = path.join(root, '_backlog/_archive/issues')
  if (fs.existsSync(issueArchive)) {
    for (const name of fs.readdirSync(issueArchive)) {
      if (!name.endsWith('.md') || name === 'README.md') continue
      const stem = name.replace(/\.md$/, '')
      if (prunedIssues.has(stem)) {
        errors.push(`${BACKLOG_LEDGER_REL}: pruned issue ${stem} still exists on disk at _backlog/_archive/issues/${name}`)
      }
    }
  }
  const prunedResearch = new Set(ledger.prunedIds.research)
  const researchArchive = path.join(root, '_backlog/_archive/research')
  if (fs.existsSync(researchArchive)) {
    for (const entry of fs.readdirSync(researchArchive, { withFileTypes: true })) {
      if (entry.isDirectory() && prunedResearch.has(entry.name)) {
        errors.push(`${BACKLOG_LEDGER_REL}: pruned research ${entry.name} still exists on disk at _backlog/_archive/research/${entry.name}`)
      }
    }
  }
}

function monotonicErrors(ledger: BacklogArchiveLedger, baseline: BacklogArchiveLedger | null, errors: string[]): void {
  if (!baseline) return
  if (ledger.watermark.nextBugIdFloor < baseline.watermark.nextBugIdFloor) {
    errors.push(
      `${BACKLOG_LEDGER_REL}: monotonic nextBugIdFloor regression (${ledger.watermark.nextBugIdFloor} < baseline ${baseline.watermark.nextBugIdFloor})`,
    )
  }
  if (!intervalsSubsetOf(baseline.prunedIds.bugs, ledger.prunedIds.bugs)) {
    errors.push(`${BACKLOG_LEDGER_REL}: prunedIds.bugs lost previously pruned bug IDs`)
  }
  const curLegacyBugs = new Set(ledger.prunedIds.legacyBugs ?? [])
  for (const stem of baseline.prunedIds.legacyBugs ?? []) {
    if (!curLegacyBugs.has(stem)) {
      errors.push(`${BACKLOG_LEDGER_REL}: prunedIds.legacyBugs lost previously pruned bug ${stem}`)
      break
    }
  }
  const curIssues = new Set(ledger.prunedIds.issues)
  for (const stem of baseline.prunedIds.issues) {
    if (!curIssues.has(stem)) {
      errors.push(`${BACKLOG_LEDGER_REL}: prunedIds.issues lost previously pruned issue ${stem}`)
      break
    }
  }
  const curResearch = new Set(ledger.prunedIds.research)
  for (const slug of baseline.prunedIds.research) {
    if (!curResearch.has(slug)) {
      errors.push(`${BACKLOG_LEDGER_REL}: prunedIds.research lost previously pruned thread ${slug}`)
      break
    }
  }
  if (ledger.epochs.length < baseline.epochs.length) {
    errors.push(`${BACKLOG_LEDGER_REL}: epochs count shrunk (${ledger.epochs.length} < baseline ${baseline.epochs.length})`)
  }
}

function escapeStatsFileErrors(
  root: string,
  ledger: BacklogArchiveLedger,
  statsBaseline: BacklogEscapeStats | null,
  errors: string[],
): void {
  const statsFile = path.join(root, BACKLOG_ESCAPE_STATS_REL)
  const hasPrunedBugs = ledger.prunedIds.bugs.length > 0 || (ledger.prunedIds.legacyBugs?.length ?? 0) > 0
  if (!fs.existsSync(statsFile)) {
    if (hasPrunedBugs || statsBaseline !== null) {
      errors.push(`${BACKLOG_ESCAPE_STATS_REL}: missing cold escape-stats snapshot`)
    }
    return
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(statsFile, 'utf8'))
  } catch (error) {
    errors.push(`${BACKLOG_ESCAPE_STATS_REL}: invalid JSON (${error instanceof Error ? error.message : String(error)})`)
    return
  }
  if (!isPlainObject(parsed)) {
    errors.push(`${BACKLOG_ESCAPE_STATS_REL}: root must be an object`)
    return
  }
  for (const err of validateEscapeStatsShape(parsed)) {
    errors.push(`${BACKLOG_ESCAPE_STATS_REL}: ${err}`)
  }
}

/** Validate `_backlog/_archive/{ledger,escape-stats}.json`, watermarks, deletion safety, and disk disjointness. */
export function backlogArchiveLedgerErrors(
  root: string,
  opts: { baselineLedger?: BacklogArchiveLedger | null; baselineEscapeStats?: BacklogEscapeStats | null } = {},
): string[] {
  const file = path.join(root, BACKLOG_LEDGER_REL)
  const baseline = opts.baselineLedger !== undefined ? opts.baselineLedger : readGitHeadLedger(root)
  const statsBaseline = opts.baselineEscapeStats !== undefined ? opts.baselineEscapeStats : readGitHeadEscapeStats(root)

  if (!fs.existsSync(file)) {
    return baseline !== null
      ? [`${BACKLOG_LEDGER_REL}: missing cold ledger (baseline exists)`]
      : []
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (error) {
    return [`${BACKLOG_LEDGER_REL}: invalid JSON (${error instanceof Error ? error.message : String(error)})`]
  }
  if (!isPlainObject(parsed)) return [`${BACKLOG_LEDGER_REL}: root must be an object`]
  const shapeErrors = validateLedgerShape(parsed)
  if (shapeErrors.length > 0) return shapeErrors.map(err => `${BACKLOG_LEDGER_REL}: ${err}`)

  const ledger = normalizeLedger(parsed)
  const errors: string[] = []
  const maxPrunedBug = maxBugIntervalId(ledger.prunedIds.bugs)
  if (ledger.watermark.nextBugIdFloor < maxPrunedBug) {
    errors.push(
      `${BACKLOG_LEDGER_REL}: watermark.nextBugIdFloor (${ledger.watermark.nextBugIdFloor}) < max pruned bug ID (${maxPrunedBug})`,
    )
  }

  const maxOnDisk = Math.max(
    maxBugIdInDir(path.join(root, '_backlog/bugs')),
    maxBugIdInDir(path.join(root, '_backlog/_archive/bugs')),
  )
  const minAllowedNext = Math.max(ledger.watermark.nextBugIdFloor, maxOnDisk)
  const readmeFile = path.join(root, '_backlog/bugs/README.md')
  if (fs.existsSync(readmeFile)) {
    const match = /Next BUG ID = (\d+)/.exec(fs.readFileSync(readmeFile, 'utf8'))
    if (match?.[1]) {
      const counter = Number(match[1])
      if (counter <= minAllowedNext) {
        errors.push(`_backlog/bugs/README.md: Next BUG ID = ${counter} must exceed floor/max (${minAllowedNext})`)
      }
    }
  }

  disjointnessErrors(root, ledger, errors)
  monotonicErrors(ledger, baseline, errors)
  escapeStatsFileErrors(root, ledger, statsBaseline, errors)
  return errors
}

function countDirFiles(dir: string): number {
  if (!fs.existsSync(dir)) return 0
  let count = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) count += countDirFiles(full)
    else if (entry.isFile()) count += 1
  }
  return count
}

/** Return current on-disk file counts for `_backlog/_archive/`. */
export function backlogArchiveCapacityStats(root: string): BacklogArchiveCapacityStats {
  const archive = path.join(root, '_backlog/_archive')
  if (!fs.existsSync(archive)) {
    return { totalFiles: 0, bugs: 0, issues: 0, researchThreads: 0, researchFiles: 0 }
  }
  const bugs = countDirFiles(path.join(archive, 'bugs'))
  const issues = countDirFiles(path.join(archive, 'issues'))
  const researchDir = path.join(archive, 'research')
  let researchThreads = 0
  let researchFiles = 0
  if (fs.existsSync(researchDir)) {
    for (const entry of fs.readdirSync(researchDir, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) researchThreads += 1
    }
    researchFiles = countDirFiles(researchDir)
  }
  return {
    totalFiles: countDirFiles(archive),
    bugs,
    issues,
    researchThreads,
    researchFiles,
  }
}

/** Return true when `stemOrPath` resolves cleanly to a pruned bug or issue entry in `ledger`. */
export function ledgerCoversBacklogCard(ledger: BacklogArchiveLedger, rawPath: string): boolean {
  const normalized = rawPath.replaceAll('\\', '/').split('#')[0] ?? ''
  const stem = path.posix.basename(normalized, '.md')
  if (!stem) return false
  if (normalized.includes('/bugs/')) {
    const num = extractBugNumber(stem)
    if (num !== null && bugNumberInIntervals(num, ledger.prunedIds.bugs)) return true
    return Boolean(ledger.prunedIds.legacyBugs?.includes(stem))
  }
  if (normalized.includes('/issues/')) {
    return ledger.prunedIds.issues.includes(stem)
  }
  return false
}
