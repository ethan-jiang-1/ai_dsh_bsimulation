import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

/** Repo-relative directory containing OpenSpec archived changes and top-level ledgers. */
export const OPENSPEC_ARCHIVE_REL = 'openspec/changes/archive'

/** Repo-relative path of the machine-readable OpenSpec cold archive ledger. */
export const OPENSPEC_LEDGER_REL = 'openspec/changes/archive/ledger.json'

/** Supported schema version for `openspec/changes/archive/ledger.json`. */
export const OPENSPEC_LEDGER_SCHEMA = 1

/** Default bounded hot-window directory cap kept directly in the working tree. */
export const OPENSPEC_DEFAULT_KEEP = 50

/** Soft capacity warning threshold for working-tree directories under `openspec/changes/archive/`. */
export const OPENSPEC_CAPACITY_WARN_DIRS = 100

/** One sealed OpenSpec GC batch anchored to a pre-cutover trunk commit SHA. */
export interface OpenspecLedgerEpoch {
  id: string
  date: string
  parentSha: string
  releaseTag?: string
  fromDate: string
  toDate: string
  count: number
}

/** Historical `REMOVED` and `RENAMED FROM` requirement tombstones scoped by capability path. */
export interface RetiredCapabilityRequirements {
  removed: string[]
  renamedFrom: string[]
}

/** Compact read-only metadata preserved for one off-disk sealed change directory. */
export interface PrunedChangeRecord {
  epoch: string
  class: string
  skipSpecs: boolean
  hasDelta: boolean
  guarded: boolean
}

/** Schema v1 machine-readable ledger for `openspec/changes/archive/`. */
export interface OpenspecArchiveLedger {
  schema: 1
  epochs: OpenspecLedgerEpoch[]
  retiredRequirements: Record<string, RetiredCapabilityRequirements>
  coveredRedirects: string[]
  prunedChanges: Record<string, PrunedChangeRecord>
}

/** Extracted retired requirement sets keyed by POSIX capability path. */
export interface ExtractedRetiredRequirements {
  removed: Set<string>
  renamedFrom: Set<string>
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const SHA40_RE = /^[0-9a-f]{40}$/i
const FORBIDDEN_SUBDIR_RE = /^(?:_|cold$|.*\s|\d{4}(?:-\d{2}){0,2}$)/

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function readSortedStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const items = new Set<string>()
  for (const item of value) {
    if (typeof item === 'string' && item.trim() !== '') items.add(item.trim())
  }
  return [...items].sort()
}

/** Create an empty schema v1 OpenSpec archive ledger. */
export function createEmptyOpenspecLedger(): OpenspecArchiveLedger {
  return {
    schema: OPENSPEC_LEDGER_SCHEMA,
    epochs: [],
    retiredRequirements: {},
    coveredRedirects: [],
    prunedChanges: {},
  }
}

/** Count non-hidden real directories directly under `openspec/changes/archive/`. */
export function openspecArchiveDirCount(root: string): number {
  const dir = path.join(root, OPENSPEC_ARCHIVE_REL)
  if (!fs.existsSync(dir)) return 0
  let count = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.name.startsWith('.') && entry.isDirectory()) count += 1
  }
  return count
}

/** Extract `REMOVED` and `RENAMED FROM` requirement names per capability inside one change directory. */
export function extractRetiredRequirementsFromChange(
  changeDir: string,
): Record<string, ExtractedRetiredRequirements> {
  const out: Record<string, ExtractedRetiredRequirements> = {}
  const specsDir = path.join(changeDir, 'specs')
  if (!fs.existsSync(specsDir)) return out
  const relFiles = fs.readdirSync(specsDir, { recursive: true })
    .map(raw => String(raw))
    .filter(rel => path.basename(rel) === 'spec.md')
    .sort()
  for (const rel of relFiles) {
    const capability = rel.split(path.sep).slice(0, -1).join('/')
    if (!capability) continue
    const text = fs.readFileSync(path.join(specsDir, rel), 'utf8')
    let section: 'removed' | 'renamed' | null = null
    let pendingFrom: string | null = null
    for (const line of text.split('\n')) {
      const trimmed = line.trim()
      if (/^##\s+/.test(trimmed)) {
        section = /^##\s+REMOVED\b/i.test(trimmed) ? 'removed'
          : /^##\s+RENAMED\b/i.test(trimmed) ? 'renamed' : null
        continue
      }
      if (section === 'removed') {
        const match = /^###\s+Requirement:\s*(.+?)\s*$/.exec(trimmed)
        if (match?.[1]) {
          out[capability] ??= { removed: new Set(), renamedFrom: new Set() }
          out[capability].removed.add(match[1])
        }
        continue
      }
      if (section !== 'renamed') continue
      const from = /^-\s*FROM:\s*(.+?)\s*$/.exec(trimmed)
      const to = /^-\s*TO:\s*(.+?)\s*$/.exec(trimmed)
      if (from?.[1]) {
        pendingFrom = from[1].replaceAll('`', '').replace(/^###\s+Requirement:\s*/i, '').trim()
      }
      if (to && pendingFrom) {
        out[capability] ??= { removed: new Set(), renamedFrom: new Set() }
        out[capability].renamedFrom.add(pendingFrom)
        pendingFrom = null
      }
    }
  }
  return out
}

function validateEpochItem(raw: unknown, index: number, seenIds: Set<string>, errors: string[]): void {
  const prefix = `epochs[${index}]`
  if (!isRecord(raw)) {
    errors.push(`${prefix} must be an object`)
    return
  }
  if (typeof raw.id !== 'string' || raw.id.trim() === '') {
    errors.push(`${prefix}.id must be a non-empty string`)
  } else if (seenIds.has(raw.id)) {
    errors.push(`${prefix}.id repeats ${raw.id}`)
  } else {
    seenIds.add(raw.id)
  }
  for (const dateField of ['date', 'fromDate', 'toDate'] as const) {
    const value = raw[dateField]
    if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) {
      errors.push(`${prefix}.${dateField} must be YYYY-MM-DD`)
    }
  }
  if (typeof raw.parentSha !== 'string' || !SHA40_RE.test(raw.parentSha)) {
    errors.push(`${prefix}.parentSha must be a 40-char git commit SHA`)
  }
  if (raw.releaseTag !== undefined && (typeof raw.releaseTag !== 'string' || raw.releaseTag.trim() === '')) {
    errors.push(`${prefix}.releaseTag must be a non-empty string when present`)
  }
  if (typeof raw.count !== 'number' || !Number.isInteger(raw.count) || raw.count < 0) {
    errors.push(`${prefix}.count must be a non-negative integer`)
  }
}

function validateRetiredMap(raw: unknown, errors: string[]): void {
  if (!isRecord(raw)) {
    errors.push('retiredRequirements must be an object')
    return
  }
  for (const [cap, entry] of Object.entries(raw)) {
    if (!isRecord(entry)) {
      errors.push(`retiredRequirements.${cap} must be an object`)
      continue
    }
    for (const key of ['removed', 'renamedFrom'] as const) {
      const list = entry[key]
      if (!Array.isArray(list) || list.some(item => typeof item !== 'string' || item.trim() === '')) {
        errors.push(`retiredRequirements.${cap}.${key} must be an array of non-empty strings`)
      }
    }
  }
}

function validatePrunedMap(
  raw: unknown,
  epochCounts: Map<string, number>,
  errors: string[],
): Map<string, number> {
  const actualCounts = new Map<string, number>()
  if (!isRecord(raw)) {
    errors.push('prunedChanges must be an object')
    return actualCounts
  }
  for (const [name, entry] of Object.entries(raw)) {
    if (!isRecord(entry)) {
      errors.push(`prunedChanges.${name} must be an object`)
      continue
    }
    if (typeof entry.epoch !== 'string' || !epochCounts.has(entry.epoch)) {
      errors.push(`prunedChanges.${name}.epoch must reference an existing epoch id`)
    } else {
      actualCounts.set(entry.epoch, (actualCounts.get(entry.epoch) ?? 0) + 1)
    }
    if (typeof entry.class !== 'string' || entry.class.trim() === '') {
      errors.push(`prunedChanges.${name}.class must be a non-empty string`)
    }
    for (const boolKey of ['skipSpecs', 'hasDelta', 'guarded'] as const) {
      if (typeof entry[boolKey] !== 'boolean') {
        errors.push(`prunedChanges.${name}.${boolKey} must be a boolean`)
      }
    }
  }
  return actualCounts
}

/** Validate the parsed JSON structure of `openspec/changes/archive/ledger.json`. */
export function validateOpenspecLedgerShape(raw: unknown): string[] {
  if (!isRecord(raw)) return ['ledger root must be an object']
  const errors: string[] = []
  if (raw.schema !== OPENSPEC_LEDGER_SCHEMA) {
    errors.push(`schema must equal ${OPENSPEC_LEDGER_SCHEMA}`)
  }
  const seenEpochIds = new Set<string>()
  const declaredEpochCounts = new Map<string, number>()
  if (!Array.isArray(raw.epochs)) {
    errors.push('epochs must be an array')
  } else {
    const epochsRaw: unknown[] = raw.epochs
    for (let idx = 0; idx < epochsRaw.length; idx += 1) {
      const item: unknown = epochsRaw[idx]
      validateEpochItem(item, idx, seenEpochIds, errors)
      if (isRecord(item) && typeof item.id === 'string' && typeof item.count === 'number') {
        declaredEpochCounts.set(item.id, item.count)
      }
    }
  }
  validateRetiredMap(raw.retiredRequirements, errors)
  if (!Array.isArray(raw.coveredRedirects)
    || raw.coveredRedirects.some(item => typeof item !== 'string' || item.trim() === '')) {
    errors.push('coveredRedirects must be an array of non-empty strings')
  }
  const actualCounts = validatePrunedMap(raw.prunedChanges, declaredEpochCounts, errors)
  for (const [epochId, declared] of declaredEpochCounts) {
    const actual = actualCounts.get(epochId) ?? 0
    if (actual !== declared) {
      errors.push(`epochs[${epochId}].count (${declared}) does not match prunedChanges entries (${actual})`)
    }
  }
  return errors
}

function normalizeOpenspecLedger(raw: Record<string, unknown>): OpenspecArchiveLedger {
  const epochs: OpenspecLedgerEpoch[] = []
  if (Array.isArray(raw.epochs)) {
    for (const item of raw.epochs) {
      if (!isRecord(item) || typeof item.id !== 'string' || typeof item.date !== 'string'
        || typeof item.parentSha !== 'string' || typeof item.fromDate !== 'string'
        || typeof item.toDate !== 'string' || typeof item.count !== 'number') continue
      const releaseTag = typeof item.releaseTag === 'string' && item.releaseTag.trim() !== ''
        ? item.releaseTag.trim() : undefined
      epochs.push({
        id: item.id,
        date: item.date,
        parentSha: item.parentSha,
        ...(releaseTag ? { releaseTag } : {}),
        fromDate: item.fromDate,
        toDate: item.toDate,
        count: item.count,
      })
    }
  }
  const retiredRequirements: Record<string, RetiredCapabilityRequirements> = {}
  if (isRecord(raw.retiredRequirements)) {
    for (const cap of Object.keys(raw.retiredRequirements).sort()) {
      const val = raw.retiredRequirements[cap]
      if (!isRecord(val)) continue
      retiredRequirements[cap] = {
        removed: readSortedStrings(val.removed),
        renamedFrom: readSortedStrings(val.renamedFrom),
      }
    }
  }
  const prunedChanges: Record<string, PrunedChangeRecord> = {}
  if (isRecord(raw.prunedChanges)) {
    for (const name of Object.keys(raw.prunedChanges).sort()) {
      const val = raw.prunedChanges[name]
      if (!isRecord(val) || typeof val.epoch !== 'string' || typeof val.class !== 'string'
        || typeof val.skipSpecs !== 'boolean' || typeof val.hasDelta !== 'boolean'
        || typeof val.guarded !== 'boolean') continue
      prunedChanges[name] = {
        epoch: val.epoch,
        class: val.class,
        skipSpecs: val.skipSpecs,
        hasDelta: val.hasDelta,
        guarded: val.guarded,
      }
    }
  }
  return {
    schema: OPENSPEC_LEDGER_SCHEMA,
    epochs,
    retiredRequirements,
    coveredRedirects: readSortedStrings(raw.coveredRedirects),
    prunedChanges,
  }
}

function parseValidatedLedger(text: string): { ledger: OpenspecArchiveLedger | null; errors: string[] } {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    return {
      ledger: null,
      errors: [`invalid JSON (${error instanceof Error ? error.message : String(error)})`],
    }
  }
  const shapeErrors = validateOpenspecLedgerShape(parsed)
  if (shapeErrors.length > 0 || !isRecord(parsed)) {
    return { ledger: null, errors: shapeErrors }
  }
  return { ledger: normalizeOpenspecLedger(parsed), errors: [] }
}

/** Read and validate `openspec/changes/archive/ledger.json`, returning `null` if absent or invalid. */
export function readOpenspecLedger(root: string): OpenspecArchiveLedger | null {
  const file = path.join(root, OPENSPEC_LEDGER_REL)
  if (!fs.existsSync(file)) return null
  return parseValidatedLedger(fs.readFileSync(file, 'utf8')).ledger
}

/**
 * Read and validate `openspec/changes/archive/ledger.json` strictly for fail-closed `#2277` guards.
 * Returns `null` when absent; throws when present on disk but corrupt or invalid.
 */
export function readOpenspecLedgerStrict(root: string): OpenspecArchiveLedger | null {
  const file = path.join(root, OPENSPEC_LEDGER_REL)
  if (!fs.existsSync(file)) return null
  const parsed = parseValidatedLedger(fs.readFileSync(file, 'utf8'))
  if (!parsed.ledger) {
    throw new Error(`${OPENSPEC_LEDGER_REL} is invalid (${parsed.errors.join('; ')}); refusing to bypass #2277 collision check`)
  }
  return parsed.ledger
}

function chunkedJsonStrings(items: readonly string[], chunkSize = 8): string[] {
  const lines: string[] = []
  for (let i = 0; i < items.length; i += chunkSize) {
    const chunk = items.slice(i, i + chunkSize).map(item => JSON.stringify(item)).join(', ')
    lines.push(`    ${chunk}${i + chunkSize < items.length ? ',' : ''}`)
  }
  return lines
}

function formatObjectEntries(entries: ReadonlyArray<readonly [string, unknown]>): string[] {
  return entries.map(([key, val], idx) => (
    `    ${JSON.stringify(key)}: ${JSON.stringify(val)}${idx + 1 < entries.length ? ',' : ''}`
  ))
}

/** Format `ledger` with concise top-level summaries and one compact line per pruned change at the tail. */
export function formatOpenspecLedger(ledger: OpenspecArchiveLedger): string {
  const epochLines = ledger.epochs.map((ep, idx) => (
    `    ${JSON.stringify(ep)}${idx + 1 < ledger.epochs.length ? ',' : ''}`
  ))
  const retiredEntries = Object.keys(ledger.retiredRequirements).sort()
    .map((cap): readonly [string, RetiredCapabilityRequirements] => {
      const item = ledger.retiredRequirements[cap]
      return [cap, {
        removed: [...(item?.removed ?? [])].sort(),
        renamedFrom: [...(item?.renamedFrom ?? [])].sort(),
      }]
    })
  const retiredLines = formatObjectEntries(retiredEntries)
  const redirectLines = chunkedJsonStrings([...new Set(ledger.coveredRedirects)].sort())
  const prunedEntries = Object.keys(ledger.prunedChanges).sort()
    .flatMap((name): Array<readonly [string, PrunedChangeRecord]> => {
      const rec = ledger.prunedChanges[name]
      return rec ? [[name, rec]] : []
    })
  const prunedLines = formatObjectEntries(prunedEntries)

  const block = (label: string, lines: readonly string[], brackets: '[]' | '{}', comma: boolean): string[] => {
    const tail = comma ? ',' : ''
    if (lines.length === 0) return [`  "${label}": ${brackets}${tail}`]
    return [`  "${label}": ${brackets[0]}`, ...lines, `  ${brackets[1]}${tail}`]
  }

  return [
    '{',
    `  "schema": ${OPENSPEC_LEDGER_SCHEMA},`,
    ...block('epochs', epochLines, '[]', true),
    ...block('retiredRequirements', retiredLines, '{}', true),
    ...block('coveredRedirects', redirectLines, '[]', true),
    ...block('prunedChanges', prunedLines, '{}', false),
    '}',
    '',
  ].join('\n')
}

/** Persist `openspec/changes/archive/ledger.json` deterministically using progressive compact layout. */
export function writeOpenspecLedger(root: string, ledger: OpenspecArchiveLedger): void {
  const file = path.join(root, OPENSPEC_LEDGER_REL)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, formatOpenspecLedger(ledger), 'utf8')
}

/** Look up a sealed change by full `YYYY-MM-DD-<stem>` name or un-dated `<stem>`. */
export function lookupPrunedChange(
  ledger: OpenspecArchiveLedger | null,
  id: string,
): { name: string; record: PrunedChangeRecord } | null {
  if (!ledger) return null
  const clean = id.replaceAll('`', '').trim()
  if (!clean) return null
  const direct = Object.hasOwn(ledger.prunedChanges, clean) ? ledger.prunedChanges[clean] : undefined
  if (direct) return { name: clean, record: direct }
  for (const name of Object.keys(ledger.prunedChanges).sort()) {
    if (/^\d{4}-\d{2}-\d{2}-/.test(name) && name.slice(11) === clean) {
      const record = ledger.prunedChanges[name]
      if (record) return { name, record }
    }
  }
  return null
}

/** Return the colliding sealed archive key if creating or archiving `changeId` would reuse a sealed stem/name. */
export function findPrunedChangeCollision(
  ledger: OpenspecArchiveLedger | null,
  changeId: string,
  date?: string,
): string | null {
  if (!ledger) return null
  const clean = changeId.replaceAll('`', '').trim()
  if (!clean) return null
  if (Object.hasOwn(ledger.prunedChanges, clean)) return clean
  if (date && Object.hasOwn(ledger.prunedChanges, `${date}-${clean}`)) return `${date}-${clean}`
  for (const name of Object.keys(ledger.prunedChanges).sort()) {
    if (/^\d{4}-\d{2}-\d{2}-/.test(name) && name.slice(11) === clean) return name
  }
  return null
}

function readGitHeadOpenspecLedger(root: string): OpenspecArchiveLedger | null {
  if (!fs.existsSync(path.join(root, '.git'))) return null
  try {
    const raw = execFileSync('git', ['show', `HEAD:${OPENSPEC_LEDGER_REL}`], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return parseValidatedLedger(raw).ledger
  } catch {
    return null
  }
}

function archiveShellErrors(root: string, errors: string[]): string[] {
  const archiveDir = path.join(root, OPENSPEC_ARCHIVE_REL)
  if (!fs.existsSync(archiveDir)) {
    try {
      if (fs.lstatSync(archiveDir).isSymbolicLink()) {
        errors.push(`${OPENSPEC_ARCHIVE_REL}: must not be a symlink`)
      }
    } catch {
      return []
    }
    return []
  }
  if (fs.lstatSync(archiveDir).isSymbolicLink()) {
    errors.push(`${OPENSPEC_ARCHIVE_REL}: must not be a symlink`)
    return []
  }
  const diskDirs: string[] = []
  for (const entry of fs.readdirSync(archiveDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    if (entry.isSymbolicLink()) {
      errors.push(`${OPENSPEC_ARCHIVE_REL}: entry ${entry.name} must not be a symlink`)
      continue
    }
    if (!entry.isDirectory()) continue
    if (FORBIDDEN_SUBDIR_RE.test(entry.name)) {
      errors.push(`${OPENSPEC_ARCHIVE_REL}: forbidden non-change directory ${entry.name}`)
      continue
    }
    diskDirs.push(entry.name)
  }
  return diskDirs.sort()
}

function epochDiffers(baseEp: OpenspecLedgerEpoch | undefined, curEp: OpenspecLedgerEpoch | undefined): boolean {
  if (!baseEp || !curEp) return true
  return curEp.id !== baseEp.id
    || curEp.parentSha !== baseEp.parentSha
    || curEp.date !== baseEp.date
    || curEp.fromDate !== baseEp.fromDate
    || curEp.toDate !== baseEp.toDate
    || curEp.count !== baseEp.count
    || (curEp.releaseTag ?? '') !== (baseEp.releaseTag ?? '')
}

function recordDiffers(baseRec: PrunedChangeRecord, curRec: PrunedChangeRecord | undefined): boolean {
  if (!curRec) return true
  return curRec.epoch !== baseRec.epoch
    || curRec.class !== baseRec.class
    || curRec.skipSpecs !== baseRec.skipSpecs
    || curRec.hasDelta !== baseRec.hasDelta
    || curRec.guarded !== baseRec.guarded
}

function monotonicOpenspecErrors(
  ledger: OpenspecArchiveLedger,
  baseline: OpenspecArchiveLedger | null,
  errors: string[],
): void {
  if (!baseline) return
  if (ledger.epochs.length < baseline.epochs.length) {
    errors.push(`${OPENSPEC_LEDGER_REL}: epochs count shrunk (${ledger.epochs.length} < baseline ${baseline.epochs.length})`)
  } else {
    for (let i = 0; i < baseline.epochs.length; i += 1) {
      if (epochDiffers(baseline.epochs[i], ledger.epochs[i])) {
        errors.push(`${OPENSPEC_LEDGER_REL}: epochs[${i}] diverged from committed HEAD baseline`)
        break
      }
    }
  }
  for (const [name, baseRec] of Object.entries(baseline.prunedChanges)) {
    if (!Object.hasOwn(ledger.prunedChanges, name)) {
      errors.push(`${OPENSPEC_LEDGER_REL}: prunedChanges lost previously sealed change ${name}`)
      break
    }
    if (recordDiffers(baseRec, ledger.prunedChanges[name])) {
      errors.push(`${OPENSPEC_LEDGER_REL}: prunedChanges[${name}] metadata diverged from committed HEAD baseline`)
      break
    }
  }
  const curRedirects = new Set(ledger.coveredRedirects)
  for (const redirect of baseline.coveredRedirects) {
    if (!curRedirects.has(redirect)) {
      errors.push(`${OPENSPEC_LEDGER_REL}: coveredRedirects lost previously recorded redirect ${redirect}`)
      break
    }
  }
  for (const [cap, baseReqs] of Object.entries(baseline.retiredRequirements)) {
    const curReqs = ledger.retiredRequirements[cap]
    if (!curReqs) {
      errors.push(`${OPENSPEC_LEDGER_REL}: retiredRequirements lost capability ${cap}`)
      break
    }
    const curRemoved = new Set(curReqs.removed)
    const curRenamed = new Set(curReqs.renamedFrom)
    if (baseReqs.removed.some(req => !curRemoved.has(req))
      || baseReqs.renamedFrom.some(req => !curRenamed.has(req))) {
      errors.push(`${OPENSPEC_LEDGER_REL}: retiredRequirements lost tombstones under ${cap}`)
      break
    }
  }
}

/**
 * Validate `openspec/changes/archive/` directory integrity (no symlink/bucket subdirs),
 * ledger schema, `HEAD` deletion protection, disk disjointness, and monotonicity.
 */
export function openspecArchiveLedgerErrors(
  root: string,
  opts: { baseline?: OpenspecArchiveLedger | null } = {},
): string[] {
  const errors: string[] = []
  const diskDirs = archiveShellErrors(root, errors)
  const baseline = opts.baseline !== undefined ? opts.baseline : readGitHeadOpenspecLedger(root)
  const ledgerFile = path.join(root, OPENSPEC_LEDGER_REL)

  if (!fs.existsSync(ledgerFile)) {
    if (baseline && (baseline.epochs.length > 0 || Object.keys(baseline.prunedChanges).length > 0)) {
      errors.push(`${OPENSPEC_LEDGER_REL}: missing cold ledger (baseline exists in HEAD)`)
    }
    return errors
  }

  const parsed = parseValidatedLedger(fs.readFileSync(ledgerFile, 'utf8'))
  if (!parsed.ledger) {
    for (const err of parsed.errors) errors.push(`${OPENSPEC_LEDGER_REL}: ${err}`)
    return errors
  }

  for (const dir of diskDirs) {
    if (Object.hasOwn(parsed.ledger.prunedChanges, dir)) {
      errors.push(`${OPENSPEC_LEDGER_REL}: pruned change ${dir} still exists on disk`)
    }
  }
  monotonicOpenspecErrors(parsed.ledger, baseline, errors)
  return errors
}
