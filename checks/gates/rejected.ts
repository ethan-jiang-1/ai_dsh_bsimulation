import fs from 'node:fs'
import path from 'node:path'
import { discoverSpecFiles, exists, repoRoot, splitLedgerRow } from './lib.ts'

export const REJECTED_DIR = 'openspec/rejected'
export const CONSTITUTION_FILE = 'openspec/rejected/README.md'
export const REJECTED_DOMAINS = ['platform', 'agent', 'run', 'artifacts', 'cockpit', 'repo'] as const
export const MAX_DOMAIN_BYTES = 35_840
export const WARN_DOMAIN_BYTES = 30_720
export const RETIRED_LEDGER_FILES = [
  'docs/reference/decisions.md',
  'docs/reference/decision-homes.md',
] as const
export const ALLOWED_SEAMS = [
  'host-boundary',
  'distribution',
  'deployment',
  'skill',
  'protocol',
  'state',
  'gate',
  'ui',
  'projection',
  'testing',
  'governance',
] as const
export const REQUIRED_FIELDS = ['Seam', 'Rejected', 'Why', 'Instead', 'Reopen when', 'Origin'] as const

const ACTIVE_HEADING = /^###\s+<a id="r-(\d{3,})"><\/a>R-(\d{3,})\s+(?:—|--)\s+(.+?)\s*$/
const SUPERSEDED_ANCHOR = /^<a id="r-(\d{3,})"><\/a>R-(\d{3,})$/
const FIELD_LINE = /^-\s+\*\*([^*]+?)\*\*[:：]\s*(.*)$/
const SEPARATOR_CELL = /^:?-{3,}:?$/
const PLACEHOLDER = /^(?:(?:tbd|todo|pending|n\/a)\b|\.\.\.|<[^>]+>|待定|未定|待补)/i

export interface RejectedActiveEntry {
  id: string
  num: number
  anchor: string
  domain: string
  title: string
  seam: string
  rejected: string
  why: string
  instead: string
  reopenWhen: string
  origin: string
  legacyIds: string[]
  fields: Map<string, string>
  line: number
  raw: string
}

export interface RejectedSupersededRow {
  id: string
  num: number
  anchor: string
  domain: string
  route: string
  supersededBy: string
  line: number
  raw: string
}

export interface RejectedVolume {
  domain: string
  bytes: number
  active: RejectedActiveEntry[]
  superseded: RejectedSupersededRow[]
  rawErrors: string[]
}

export interface RejectedCorpus {
  domains: string[]
  volumes: Map<string, RejectedVolume>
  active: RejectedActiveEntry[]
  superseded: RejectedSupersededRow[]
  all: Array<RejectedActiveEntry | RejectedSupersededRow>
  byId: Map<string, RejectedActiveEntry | RejectedSupersededRow>
  errors: string[]
}

function isRejectedPlaceholder(value: string): boolean {
  return PLACEHOLDER.test(value.replaceAll('`', '').trim())
}

const CONSTITUTION_MARKERS = [
  '## Four-quadrant',
  '## Admission',
  '## Reopen',
  'openspec/specs/',
  'openspec/triggers.md',
  'openspec/policies/',
] as const

interface SectionBlock {
  startLine: number
  lines: string[]
}

function forEachUnfencedLine(lines: readonly string[], onLine: (line: string, index: number) => void): void {
  let fenced = false
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^(?:`{3,}|~{3,})/.test(line.trim())) {
      fenced = !fenced
      continue
    }
    if (!fenced) onLine(line, i)
  }
}

function extractSections(text: string): { order: string[]; map: Map<string, SectionBlock[]> } {
  const lines = text.split('\n')
  const sections: Array<{ name: string; start: number }> = []
  forEachUnfencedLine(lines, (line, i) => {
    const match = /^##\s+(.+?)\s*$/.exec(line)
    if (match?.[1]) sections.push({ name: match[1].trim(), start: i })
  })
  const map = new Map<string, SectionBlock[]>()
  const order = sections.map(item => item.name)
  for (let i = 0; i < sections.length; i += 1) {
    const sec = sections[i]
    if (!sec) continue
    const nextSec = sections[i + 1]
    const end = nextSec ? nextSec.start : lines.length
    const body = lines.slice(sec.start + 1, end)
    const list = map.get(sec.name) ?? []
    list.push({ startLine: sec.start + 2, lines: body })
    map.set(sec.name, list)
  }
  return { order, map }
}

function parseFieldMap(blockLines: readonly string[]): Map<string, string> {
  const fields = new Map<string, string>()
  let currentKey: string | null = null
  forEachUnfencedLine(blockLines, (line) => {
    const trimmed = line.trim()
    const match = FIELD_LINE.exec(trimmed)
    if (match?.[1]) {
      currentKey = match[1].trim()
      fields.set(currentKey, (match[2] ?? '').trim())
    } else if (currentKey && trimmed && !trimmed.startsWith('### ')) {
      fields.set(currentKey, `${fields.get(currentKey) ?? ''} ${trimmed}`.trim())
    }
  })
  return fields
}

function parseActiveEntries(sectionObj: SectionBlock | null, domain: string, rawErrors: string[]): RejectedActiveEntry[] {
  const entries: RejectedActiveEntry[] = []
  if (!sectionObj) return entries
  const { lines, startLine } = sectionObj
  const headingIndices: number[] = []
  forEachUnfencedLine(lines, (line, i) => {
    if (line.startsWith('### ')) headingIndices.push(i)
  })
  for (let idx = 0; idx < headingIndices.length; idx += 1) {
    const start = headingIndices[idx] ?? 0
    const end = idx + 1 < headingIndices.length ? (headingIndices[idx + 1] ?? lines.length) : lines.length
    const headingLine = lines[start] ?? ''
    const lineNum = startLine + start
    const match = ACTIVE_HEADING.exec(headingLine)
    if (!match?.[1] || !match[2] || !match[3] || match[1] !== match[2]) {
      rawErrors.push(`${domain}.md:${lineNum}: malformed active heading (expected '### <a id="r-NNN"></a>R-NNN — <title>')`)
      continue
    }
    const num = Number(match[2])
    const canonical = String(num).padStart(3, '0')
    if (match[2] !== canonical) {
      rawErrors.push(`${domain}.md:${lineNum}: non-canonical id R-${match[2]} (expected R-${canonical})`)
    }
    const id = `R-${match[2]}`
    const blockLines = lines.slice(start + 1, end)
    const fields = parseFieldMap(blockLines)
    const origin = fields.get('Origin') ?? ''
    const legacyIds = [...new Set([...origin.matchAll(/\bD(\d{1,3})\b/g)].map(hit => `D${hit[1] ?? ''}`))]
    entries.push({
      id,
      num,
      anchor: `r-${match[2]}`,
      domain,
      title: match[3].trim(),
      seam: fields.get('Seam') ?? '',
      rejected: fields.get('Rejected') ?? '',
      why: fields.get('Why') ?? '',
      instead: fields.get('Instead') ?? '',
      reopenWhen: fields.get('Reopen when') ?? '',
      origin,
      legacyIds,
      fields,
      line: lineNum,
      raw: [headingLine, ...blockLines].join('\n').trim(),
    })
  }
  return entries
}

function parseSupersededRows(sectionObj: SectionBlock | null, domain: string, rawErrors: string[]): RejectedSupersededRow[] {
  const rows: RejectedSupersededRow[] = []
  if (!sectionObj) return rows
  const { lines, startLine } = sectionObj
  let fenced = false
  const tableLines: Array<{ line: string; lineNum: number }> = []
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    const trimmed = line.trim()
    if (/^(?:`{3,}|~{3,})/.test(trimmed)) {
      fenced = !fenced
      continue
    }
    if (fenced) continue
    if (trimmed.startsWith('### ')) {
      rawErrors.push(`${domain}.md:${startLine + i}: ## Superseded must use the 1-line tombstone table, not ### headings`)
      continue
    }
    if (trimmed.startsWith('|')) tableLines.push({ line, lineNum: startLine + i })
  }
  if (tableLines.length === 0) return rows
  if (tableLines.length < 2) {
    rawErrors.push(`${domain}.md: ## Superseded table must include a header and separator row`)
    return rows
  }
  const sep = splitLedgerRow(tableLines[1]?.line ?? '')
  if (sep.length !== 3 || !sep.every(cell => SEPARATOR_CELL.test(cell))) {
    rawErrors.push(`${domain}.md: ## Superseded table must have a 3-column separator row`)
    return rows
  }
  for (const item of tableLines.slice(2)) {
    const cells = splitLedgerRow(item.line)
    if (cells.length !== 3) {
      rawErrors.push(`${domain}.md:${item.lineNum}: ## Superseded row must have 3 columns`)
      continue
    }
    const match = SUPERSEDED_ANCHOR.exec(cells[0] ?? '')
    if (!match?.[1] || !match[2] || match[1] !== match[2]) {
      rawErrors.push(`${domain}.md:${item.lineNum}: ## Superseded first cell must be '<a id="r-NNN"></a>R-NNN'`)
      continue
    }
    const num = Number(match[2])
    const canonical = String(num).padStart(3, '0')
    if (match[2] !== canonical) {
      rawErrors.push(`${domain}.md:${item.lineNum}: non-canonical id R-${match[2]} (expected R-${canonical})`)
    }
    const route = cells[1] ?? ''
    const supersededBy = cells[2] ?? ''
    if (!route || isRejectedPlaceholder(route)) {
      rawErrors.push(`${domain}.md:${item.lineNum}: R-${match[2]} has an empty or placeholder Rejected route`)
    }
    if (!supersededBy || isRejectedPlaceholder(supersededBy)) {
      rawErrors.push(`${domain}.md:${item.lineNum}: R-${match[2]} has an empty or placeholder Superseded by`)
    }
    rows.push({
      id: `R-${match[2]}`,
      num: Number(match[2]),
      anchor: `r-${match[2]}`,
      domain,
      route,
      supersededBy,
      line: item.lineNum,
      raw: item.line,
    })
  }
  return rows
}

/** Parse one `openspec/rejected/<domain>.md` volume. Pure: no filesystem access. */
export function parseRejectedVolume(text: string | null | undefined, domain = 'unknown'): RejectedVolume {
  const raw = text ?? ''
  const bytes = Buffer.byteLength(raw, 'utf8')
  const rawErrors: string[] = []
  const { order, map } = extractSections(raw)

  for (const required of ['Scope', 'Active', 'Superseded'] as const) {
    const found = map.get(required) ?? []
    if (found.length !== 1) {
      rawErrors.push(`${domain}.md: must contain exactly one '## ${required}' section (found ${found.length})`)
    }
  }
  const idxScope = order.indexOf('Scope')
  const idxActive = order.indexOf('Active')
  const idxSup = order.indexOf('Superseded')
  if (idxScope >= 0 && idxActive >= 0 && idxSup >= 0 && !(idxScope < idxActive && idxActive < idxSup)) {
    rawErrors.push(`${domain}.md: sections must appear in order Scope -> Active -> Superseded`)
  }

  const active = parseActiveEntries(map.get('Active')?.[0] ?? null, domain, rawErrors)
  const superseded = parseSupersededRows(map.get('Superseded')?.[0] ?? null, domain, rawErrors)
  return { domain, bytes, active, superseded, rawErrors }
}

/** Expected domains: unique domains from `openspec/specs/` + `repo`, falling back to REJECTED_DOMAINS. */
export function expectedRejectedDomains(root: string = repoRoot()): string[] {
  const specsDir = path.join(root, 'openspec/specs')
  const specFiles = discoverSpecFiles(specsDir)
  const nested = new Set<string>()
  for (const entry of specFiles) {
    if (entry.capability.includes('/')) {
      const top = entry.capability.split('/')[0]
      if (top) nested.add(top)
    }
  }
  if (nested.size === 0) return [...REJECTED_DOMAINS]
  nested.delete('repo')
  return [...[...nested].sort(), 'repo']
}

/** Load every domain volume under `openspec/rejected/`. */
export function loadRejectedCorpus(root: string = repoRoot()): RejectedCorpus {
  const dir = path.join(root, REJECTED_DIR)
  const domains = expectedRejectedDomains(root)
  const volumes = new Map<string, RejectedVolume>()
  const active: RejectedActiveEntry[] = []
  const superseded: RejectedSupersededRow[] = []
  const errors: string[] = []
  if (!exists(dir)) {
    return { domains, volumes, active, superseded, all: [], byId: new Map(), errors: [`missing ${REJECTED_DIR}/`] }
  }
  for (const domain of domains) {
    const file = path.join(dir, `${domain}.md`)
    if (!exists(file)) continue
    const parsed = parseRejectedVolume(fs.readFileSync(file, 'utf8'), domain)
    volumes.set(domain, parsed)
    active.push(...parsed.active)
    superseded.push(...parsed.superseded)
  }
  const all = [...active, ...superseded].sort((a, b) => a.num - b.num)
  return {
    domains,
    volumes,
    active,
    superseded,
    all,
    byId: new Map(all.map(item => [item.id, item])),
    errors,
  }
}

export function seamTokens(value: string | null | undefined): string[] {
  return (value ?? '')
    .replaceAll('`', '')
    .split(/[,|/]/)
    .map(part => part.trim())
    .filter(Boolean)
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function mentionsChangeId(text: string | null | undefined, changeId: string | null | undefined): boolean {
  const raw = (changeId ?? '').trim()
  const bare = raw.replace(/^\d{4}-\d{2}-\d{2}-/, '').trim()
  if (!bare) return false
  const datedPrefix = /^\d{4}-\d{2}-\d{2}-/.test(raw) ? raw.slice(0, 11) : null
  const datePart = datedPrefix ? `(?:${escapeRegExp(datedPrefix)})?` : '(?:\\d{4}-\\d{2}-\\d{2}-)?'
  const token = `${datePart}${escapeRegExp(bare)}`
  const pathForm = new RegExp(`(?:^|[^A-Za-z0-9_-])(?:changes|archive)/${token}(?:/|(?![A-Za-z0-9_-]|\\.[A-Za-z0-9]))`)
  const bareForm = new RegExp(`(?:^|(?<![A-Za-z0-9_./-]))${token}(?![A-Za-z0-9_/-]|\\.[A-Za-z0-9])`)
  const src = text ?? ''
  return pathForm.test(src) || bareForm.test(src)
}

function validateEntry(entry: RejectedActiveEntry, errors: string[]): void {
  for (const key of REQUIRED_FIELDS) {
    const val = entry.fields.get(key) ?? ''
    if (!val) {
      errors.push(`${entry.domain}.md:${entry.line}: ${entry.id} missing required field **${key}**`)
    } else if (isRejectedPlaceholder(val)) {
      errors.push(`${entry.domain}.md:${entry.line}: ${entry.id} field **${key}** is a placeholder (${val})`)
    }
  }
  const seams = seamTokens(entry.seam)
  if (seams.length === 0) {
    errors.push(`${entry.domain}.md:${entry.line}: ${entry.id} declares no seam`)
  }
  for (const seam of seams) {
    if (!ALLOWED_SEAMS.includes(seam as typeof ALLOWED_SEAMS[number])) {
      errors.push(`${entry.domain}.md:${entry.line}: ${entry.id} uses unknown seam '${seam}'`)
    }
  }
  if (entry.origin.includes('_backlog/')) {
    errors.push(`${entry.domain}.md:${entry.line}: ${entry.id} Origin must not cite _backlog/ (${entry.origin})`)
  }
}

function validateConstitution(root: string, errors: string[]): void {
  const file = path.join(root, CONSTITUTION_FILE)
  if (!exists(file)) {
    errors.push(`missing ${CONSTITUTION_FILE}`)
    return
  }
  const text = fs.readFileSync(file, 'utf8')
  for (const marker of CONSTITUTION_MARKERS) {
    if (!text.includes(marker)) {
      errors.push(`${CONSTITUTION_FILE}: constitution missing required section or reference '${marker}'`)
    }
  }
}

function validateDirectoryParity(root: string, expectedDomains: readonly string[], errors: string[]): void {
  const dir = path.join(root, REJECTED_DIR)
  if (!exists(dir)) {
    errors.push(`missing ${REJECTED_DIR}/ directory`)
    return
  }
  const allowedFiles = new Set(['README.md', ...expectedDomains.map(d => `${d}.md`)])
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    if (entry.isDirectory()) {
      errors.push(`${REJECTED_DIR}/${entry.name}/: unexpected subdirectory (keep flat 1-file-per-domain volumes)`)
      continue
    }
    if (!allowedFiles.has(entry.name)) {
      errors.push(`${REJECTED_DIR}/${entry.name}: unexpected file (domains must match openspec/specs/ domains + repo)`)
    }
  }
  for (const domain of expectedDomains) {
    if (!exists(path.join(dir, `${domain}.md`))) {
      errors.push(`missing ${REJECTED_DIR}/${domain}.md`)
    }
  }
}

function validateGlobalIds(corpus: RejectedCorpus, errors: string[]): void {
  if (corpus.active.length === 0) {
    errors.push(`${REJECTED_DIR}: no active R-NNN entries found (an empty corpus proves nothing)`)
    return
  }
  const seen = new Map<number, RejectedActiveEntry | RejectedSupersededRow>()
  for (const item of corpus.all) {
    const prev = seen.get(item.num)
    if (prev) {
      errors.push(`duplicate ${item.id} (conflicts with ${prev.id}) in ${prev.domain}.md and ${item.domain}.md`)
    } else {
      seen.set(item.num, item)
    }
  }
  const nums = [...seen.values()].map(item => item.num).sort((a, b) => a - b)
  const first = nums[0] ?? 0
  if (first !== 1) errors.push(`R-NNN ids start at R-${String(first).padStart(3, '0')}; they must start at R-001`)
  const max = nums[nums.length - 1] ?? 0
  const present = new Set(nums)
  const missing: string[] = []
  for (let n = 1; n <= max; n += 1) {
    if (!present.has(n)) missing.push(`R-${String(n).padStart(3, '0')}`)
  }
  if (missing.length > 0) errors.push(`R-NNN ids are not contiguous; missing ${missing.join(', ')}`)

  for (const [domain, vol] of corpus.volumes) {
    for (const [label, list] of [['Active', vol.active], ['Superseded', vol.superseded]] as const) {
      for (let i = 1; i < list.length; i += 1) {
        const prev = list[i - 1]
        const cur = list[i]
        if (prev && cur && cur.num <= prev.num) {
          errors.push(`${domain}.md ${label} entries must be in strictly ascending R-NNN order (${prev.id} -> ${cur.id})`)
        }
      }
    }
  }
}

/** Mechanical checks for `openspec/rejected/` and retired decision-ledger absence. */
export function checkRejected(root: string = repoRoot()): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []

  for (const rel of RETIRED_LEDGER_FILES) {
    if (exists(path.join(root, rel))) {
      errors.push(`retired ledger ${rel} must not reappear; record rejected routes in ${REJECTED_DIR}/`)
    }
  }

  validateConstitution(root, errors)
  const expectedDomains = expectedRejectedDomains(root)
  validateDirectoryParity(root, expectedDomains, errors)

  const corpus = loadRejectedCorpus(root)
  for (const [domain, vol] of corpus.volumes) {
    if (vol.bytes > MAX_DOMAIN_BYTES) {
      errors.push(`${REJECTED_DIR}/${domain}.md is ${vol.bytes} bytes; exceeds ${MAX_DOMAIN_BYTES}-byte domain cap`)
    } else if (vol.bytes > WARN_DOMAIN_BYTES) {
      warnings.push(`${REJECTED_DIR}/${domain}.md is ${vol.bytes} bytes; nearing ${MAX_DOMAIN_BYTES}-byte domain cap`)
    }
    errors.push(...vol.rawErrors)
    for (const item of vol.active) validateEntry(item, errors)
  }
  validateGlobalIds(corpus, errors)

  return { ok: errors.length === 0, errors, warnings }
}
