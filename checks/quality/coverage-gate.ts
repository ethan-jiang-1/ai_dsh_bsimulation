import fs from 'node:fs'
import { localDate } from '../gates/lib.ts'

export const LINE_ALLOWANCE = 2
export const CLIENT_LINE_ALLOWANCE = 5
const PRODUCT_PREFIX = 'packages/bizsim-pack/'

export interface LcovRecord {
  file: string
  lf: number
  lh: number
  brf: number
  brh: number
  fnf: number
  fnh: number
  uncoveredLines: number[]
}

export interface CoverageIgnoreConfig {
  lines?: number[]
  reason?: string
  remove?: string
  owner?: string
  expires?: string
}

export interface CoverageFileEntry {
  maxUncovered: number
  ignore?: CoverageIgnoreConfig
}

export interface CoverageExemptEntry {
  reason?: string
  remove?: string
  owner?: string
  expires?: string
}

export interface CoverageBaseline {
  format?: number
  branchFloor?: number
  clientBranchFloor?: number
  lineAllowance?: number
  clientLineAllowance?: number
  files?: Record<string, CoverageFileEntry>
  client?: { files?: Record<string, CoverageFileEntry> }
  exempt?: Record<string, CoverageExemptEntry>
}

export function parseLcov(text: string, { prefix = PRODUCT_PREFIX }: { prefix?: string } = {}): LcovRecord[] {
  const records: LcovRecord[] = []
  let current: LcovRecord | null = null
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('SF:')) {
      current = { file: line.slice(3).trim(), lf: 0, lh: 0, brf: 0, brh: 0, fnf: 0, fnh: 0, uncoveredLines: [] }
      continue
    }
    if (!current) continue
    if (line.startsWith('LF:')) current.lf = Number(line.slice(3)) || 0
    else if (line.startsWith('LH:')) current.lh = Number(line.slice(3)) || 0
    else if (line.startsWith('BRF:')) current.brf = Number(line.slice(4)) || 0
    else if (line.startsWith('BRH:')) current.brh = Number(line.slice(4)) || 0
    else if (line.startsWith('FNF:')) current.fnf = Number(line.slice(4)) || 0
    else if (line.startsWith('FNH:')) current.fnh = Number(line.slice(4)) || 0
    else if (line.startsWith('DA:')) {
      const [lineNo, count] = line.slice(3).split(',')
      if (count === '0') current.uncoveredLines.push(Number(lineNo))
    } else if (line === 'end_of_record') {
      if (current.file.startsWith(prefix)) records.push(current)
      current = null
    }
  }
  return records
}

function scopeEntries(baseline: CoverageBaseline | null | undefined, scope: 'files' | 'client'): Record<string, CoverageFileEntry> | null {
  if (!baseline || baseline.format !== 3) return null
  return scope === 'client' ? (baseline.client?.files ?? {}) : (baseline.files ?? {})
}

function totalBranch(records: LcovRecord[]): number {
  const totals = records.reduce(
    (sum, record) => ({ hit: sum.hit + record.brh, total: sum.total + record.brf }),
    { hit: 0, total: 0 },
  )
  return totals.total > 0 ? Number(((totals.hit / totals.total) * 100).toFixed(2)) : 100
}

function lineLabel(lines: number[]): string {
  const head = lines.slice(0, 8).join(', ')
  return lines.length > 8 ? `${head}, … (${lines.length} total)` : head
}

/** `YYYY-MM-DD`; an exemption or ignore must say when it stops being allowed. */
export const EXPIRY_DATE = /^\d{4}-\d{2}-\d{2}$/
/** The owner an exemption names: a human, not a team or a placeholder. */
// Placeholders, teams and roles are not the named human an exemption lock needs.
export const OWNER_ID = /^human:\s*(?!(?:<[^>]*>|(?:pending|tbd|n\/a)\b|(?:team|agent|operator|assistant|model|ai|system|bot)\b))\S.*$/i

export interface ExemptionClock {
  /** Today as `YYYY-MM-DD`; injected so a suite never depends on the wall clock. */
  now?: string | undefined
}

function today(): string {
  return localDate()
}

/** A YYYY-MM-DD string that is a real calendar date (2027-02-30 is not). */
export function isCalendarDate(value: string): boolean {
  if (!EXPIRY_DATE.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

/**
 * The two locks an exemption must carry beyond its reason: a named human owner
 * and an expiry date. An undated exemption is a permanent hole; a renewal is a
 * decision someone has to make in the open.
 */
export function exemptionLockErrors(
  label: string,
  entry: { owner?: unknown; expires?: unknown },
  clock: ExemptionClock = {},
): string[] {
  const errors: string[] = []
  const rawOwner = entry.owner
  const owner = typeof rawOwner === 'string' ? rawOwner.trim() : ''
  if (rawOwner !== undefined && rawOwner !== null && typeof rawOwner !== 'string') {
    errors.push(`${label}: owner ${JSON.stringify(rawOwner)} must be human:<name>`)
  } else if (!owner) errors.push(`${label}: needs an owner (human:<name>)`)
  else if (!OWNER_ID.test(owner)) errors.push(`${label}: owner "${owner}" must be human:<name>`)
  const rawExpires = entry.expires
  const expires = typeof rawExpires === 'string' ? rawExpires.trim() : ''
  if (rawExpires !== undefined && rawExpires !== null && typeof rawExpires !== 'string') {
    errors.push(`${label}: expires ${JSON.stringify(rawExpires)} must be YYYY-MM-DD`)
  } else if (!expires) errors.push(`${label}: needs an expiry date (YYYY-MM-DD)`)
  else if (!EXPIRY_DATE.test(expires)) errors.push(`${label}: expires "${expires}" must be YYYY-MM-DD`)
  else if (!isCalendarDate(expires)) errors.push(`${label}: expires "${expires}" is not a real calendar date`)
  else if (expires < (clock.now ?? today())) {
    errors.push(`${label}: expired on ${expires}; renew it deliberately (owner + new date) or remove the exemption`)
  }
  return errors
}

function ignoreConfig(
  file: string,
  entry: CoverageFileEntry | undefined,
  errors: string[],
  clock: ExemptionClock = {},
): Set<number> {
  const ignore = entry?.ignore
  if (!ignore) return new Set()
  const lines = Array.isArray(ignore.lines) ? ignore.lines : []
  if (lines.length === 0) {
    errors.push(`${file}: ignore needs a non-empty lines array`)
    return new Set()
  }
  if (lines.some(line => !Number.isInteger(line) || line <= 0)) {
    errors.push(`${file}: ignore lines must be positive integers`)
  }
  if (new Set(lines).size !== lines.length) errors.push(`${file}: ignore lines must be unique`)
  if (!(ignore.reason ?? '').trim()) errors.push(`${file}: ignore needs a reason`)
  if (!(ignore.remove ?? '').trim()) errors.push(`${file}: ignore needs a removal condition`)
  errors.push(...exemptionLockErrors(`${file}: ignore`, ignore, clock))
  return new Set(lines.filter(line => Number.isInteger(line) && line > 0))
}

export function coverageProblems(
  records: LcovRecord[],
  baseline: CoverageBaseline | null | undefined,
  {
    productFiles = [],
    scope = 'files',
    now,
  }: { productFiles?: string[]; scope?: 'files' | 'client'; now?: string } = {},
): string[] {
  const errors: string[] = []
  if (!baseline || baseline.format !== 3) {
    return ['coverage baseline is not format 3; run `pnpm coverage:gate --update`']
  }
  const entries = scopeEntries(baseline, scope)
  if (entries === null) return [`coverage baseline has no ${scope === 'client' ? 'client' : ''} entries`]
  const exempt = baseline.exempt ?? {}
  const byFile = new Map<string, LcovRecord>()
  for (const record of records) {
    if (byFile.has(record.file)) {
      errors.push(`${record.file}: duplicate coverage SF record`)
      continue
    }
    byFile.set(record.file, record)
  }

  for (const file of productFiles) {
    if (exempt[file]) continue
    const record = byFile.get(file)
    if (!record) {
      errors.push(`${file}: no coverage record`)
      continue
    }
    const target = entries[file]
    if (!target) {
      const uncovered = record.uncoveredLines
      if (uncovered.length > 0) {
        errors.push(
          `${file}: new file has ${uncovered.length} uncovered line(s) (${lineLabel(uncovered)}); `
          + 'run `pnpm coverage:gate --update` and review the ledger',
        )
      }
      continue
    }
    if (!Number.isInteger(target.maxUncovered) || target.maxUncovered < 0) {
      errors.push(`${file}: ledger needs a non-negative maxUncovered`)
      continue
    }
    const ignored = ignoreConfig(file, target, errors, { now })
    const uncovered = record.uncoveredLines.filter(line => !ignored.has(line))
    if (uncovered.length > target.maxUncovered) {
      errors.push(`${file}: ${uncovered.length} uncovered line(s) exceed the ledger's ${target.maxUncovered} (${lineLabel(uncovered)})`)
    }
  }

  for (const file of Object.keys(entries)) {
    if (!productFiles.includes(file)) errors.push(`${file}: baseline entry is not a product file`)
  }
  for (const [file, entry] of Object.entries(exempt)) {
    if (!productFiles.includes(file)) errors.push(`${file}: exemption is not a product file`)
    if (!(entry.reason ?? '').trim()) errors.push(`${file}: exemption needs a reason`)
    if (!(entry.remove ?? '').trim()) errors.push(`${file}: exemption needs a removal condition`)
    errors.push(...exemptionLockErrors(`${file}: exemption`, entry, { now }))
    if (entries[file]) errors.push(`${file}: cannot be exempt and measured at once`)
  }

  const scoped = productFiles.length > 0
    ? records.filter(record => productFiles.includes(record.file))
    : records
  const branchFloor = scope === 'client' ? baseline.clientBranchFloor : baseline.branchFloor
  if (typeof branchFloor !== 'number' || !Number.isFinite(branchFloor) || branchFloor < 0 || branchFloor > 100) {
    errors.push(`coverage baseline ${scope === 'client' ? 'clientBranchFloor' : 'branchFloor'} must be a finite number in 0..100`)
  } else {
    const total = totalBranch(scoped)
    if (total < branchFloor) errors.push(`total branch coverage ${total}% is below floor ${branchFloor}%`)
  }
  return errors.sort()
}

export function baselineFrom(
  records: LcovRecord[],
  previous: CoverageBaseline = {},
  {
    scope = 'files',
    allowance = null,
    productFiles = null,
  }: { scope?: 'files' | 'client'; allowance?: number | null; productFiles?: string[] | null } = {},
): CoverageBaseline {
  const prior = scope === 'client' ? (previous.client?.files ?? {}) : (previous.files ?? {})
  const allow = allowance
    ?? (scope === 'client' ? (previous.clientLineAllowance ?? CLIENT_LINE_ALLOWANCE) : (previous.lineAllowance ?? LINE_ALLOWANCE))
  const scoped = Array.isArray(productFiles) && productFiles.length > 0
    ? records.filter(record => productFiles.includes(record.file))
    : records
  const files: Record<string, CoverageFileEntry> = {}
  for (const record of scoped) {
    const old = prior[record.file]
    const observed = record.uncoveredLines.length
    files[record.file] = {
      maxUncovered: Math.min(old?.maxUncovered ?? Infinity, observed + allow),
      ...(old?.ignore ? { ignore: old.ignore } : {}),
    }
  }
  return {
    format: 3,
    branchFloor: previous.branchFloor ?? 82,
    clientBranchFloor: previous.clientBranchFloor ?? 66,
    lineAllowance: previous.lineAllowance ?? LINE_ALLOWANCE,
    clientLineAllowance: previous.clientLineAllowance ?? CLIENT_LINE_ALLOWANCE,
    files: scope === 'client' ? (previous.files ?? {}) : files,
    client: scope === 'client' ? { files } : (previous.client ?? { files: {} }),
    exempt: previous.exempt ?? {},
  }
}

export function readBaseline(file: string): CoverageBaseline {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as CoverageBaseline
}

export function checkCoverage({
  lcovFile,
  baselineFile = null,
  productFiles = [],
  scope = 'files',
}: {
  lcovFile: string
  baselineFile?: string | null
  productFiles?: string[]
  scope?: 'files' | 'client'
} = { lcovFile: '' }): { ok: boolean; errors: string[]; files?: number } {
  if (!fs.existsSync(lcovFile)) return { ok: false, errors: [`coverage: missing lcov report: ${lcovFile}`] }
  const records = parseLcov(fs.readFileSync(lcovFile, 'utf8'))
  if (records.length === 0) return { ok: false, errors: ['coverage: no product files in the lcov report'] }
  if (!baselineFile || !fs.existsSync(baselineFile)) {
    return { ok: false, errors: [`coverage: missing baseline: ${baselineFile ?? '(none)'}`] }
  }
  const baseline = readBaseline(baselineFile)
  const errors = coverageProblems(records, baseline, { productFiles, scope })
  const scopedCount = productFiles.length > 0
    ? records.filter(record => productFiles.includes(record.file)).length
    : records.length
  return { ok: errors.length === 0, errors, files: scopedCount }
}
