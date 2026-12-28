import { findSection, parseDocument, splitRow, tableOf } from './document.ts'
import { decisionRows } from './decisions.ts'
import { caseFiles, readJsonObject } from './read.ts'
import { writeAtomic, writeTransaction, type TransactionEntry } from './write.ts'
import { asText, isRecord } from './value.ts'
import { readState } from './state-core.ts'

const PLAN_FILE = 'research/plan.json'
const RESULTS_FILE = 'research/results.json'
const SOURCES_FILE = 'basis/sources.json'

export interface ResearchPlanUrl {
  readonly url: string
  readonly purpose: string
}

export interface ResearchPlan {
  readonly schema: number
  readonly plan_id: string
  status: string
  approved_by?: string | null | undefined
  approved_at?: string | undefined
  gap_basis_refs: string[]
  readonly purpose: string
  urls: ResearchPlanUrl[]
  readonly limits: Record<string, unknown>
  readonly output_handling: string
}

export interface ResearchResultEntry {
  readonly source_id: string
  readonly url: string
  readonly retrieved_at: string
  readonly sha256: string
  readonly license: string
  readonly freshness: string
  readonly quality: string
  readonly note?: string | undefined
}

export interface ResearchResults {
  readonly schema: number
  results: ResearchResultEntry[]
}

export interface SourceEntry {
  readonly source_id: string
  readonly kind: string
  readonly locator: string
  readonly owner: string
  readonly sha256: string
  readiness: string
  readonly sensitivity: string
  readonly note?: string | undefined
  reviewed_by?: string | undefined
}

export interface SourcesLedger {
  readonly schema?: number | undefined
  sources: SourceEntry[]
}

function readJson(runDir: string, relFile: string): Record<string, unknown> {
  const result = readJsonObject(runDir, relFile)
  if (!result.ok) {
    if (result.status === 'absent') throw new Error(`missing ${relFile}`)
    throw new Error(`${relFile}: ${result.error.message || result.status}`)
  }
  return result.value
}

function writeJson(runDir: string, relFile: string, data: unknown): void {
  writeAtomic(runDir, relFile, jsonText(data))
}

/** One JSON document as committed text (the machine view of a research artifact). */
function jsonText(data: unknown): string {
  return `${JSON.stringify(data, null, 2)}\n`
}

/**
 * The shared table-cell escape. Comment delimiters are broken inside the token
 * (`<\!--`, `--\>`) so the artifact grammar never reads a source cell as an
 * HTML comment (G21); the Sources gate reverses these escapes for comparison.
 */
function escapeMdCellBody(value: unknown): string {
  return asText(value)
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replaceAll('`', '\\`')
    .replaceAll('<!--', '<\\!--')
    .replaceAll('-->', '--\\>')
}

function escapeMdCell(value: unknown): string {
  return escapeMdCellBody(value).replaceAll(/[\r\n]+/g, ' ')
}

/** A cell whose value must round-trip exactly: CR/LF become `\r`/`\n` escapes. */
function escapeMdCellExact(value: unknown): string {
  return escapeMdCellBody(value).replaceAll('\r', '\\r').replaceAll('\n', '\\n')
}

function tableRow(cells: readonly unknown[]): string {
  return `| ${cells.map(escapeMdCell).join(' | ')} |`
}

/** Read and return `research/plan.json` for `runDir`. */
export function readPlan(runDir: string): ResearchPlan {
  const data = readJson(runDir, PLAN_FILE)
  if ('schema' in data && data.schema !== 1) {
    throw new Error(`${PLAN_FILE} has unsupported schema: ${asText(data.schema)} (expected 1)`)
  }
  const urls: ResearchPlanUrl[] = Array.isArray(data.urls)
    ? data.urls.filter(isRecord).map(entry => ({ url: asText(entry.url), purpose: asText(entry.purpose) }))
    : []
  const plan: ResearchPlan = {
    ...data,
    schema: typeof data.schema === 'number' ? data.schema : 1,
    plan_id: asText(data.plan_id),
    status: asText(data.status),
    gap_basis_refs: Array.isArray(data.gap_basis_refs) ? data.gap_basis_refs.map((id: unknown) => asText(id)) : [],
    purpose: asText(data.purpose),
    urls,
    limits: isRecord(data.limits) ? data.limits : {},
    output_handling: asText(data.output_handling),
  }
  if (typeof data.approved_by === 'string' || data.approved_by === null) plan.approved_by = data.approved_by
  if (typeof data.approved_at === 'string') plan.approved_at = data.approved_at
  return plan
}

/**
 * The two views of one plan as one commit's entries.
 *
 * `plan.json` and `RESEARCH_PLAN.md` describe the same plan; a command that
 * commits one without the other leaves a machine view the human view never saw
 * (BUG-786/784).
 */
export function planDocuments(plan: ResearchPlan): TransactionEntry[] {
  const lines = [
    '# Research plan',
    '',
    `- plan_id: ${plan.plan_id}`,
    `- status: ${plan.status}`,
    `- approved_by: ${plan.approved_by ?? 'none'}`,
    `- gap_basis_refs: ${(Array.isArray(plan.gap_basis_refs) ? plan.gap_basis_refs : []).join(', ') || 'none'}`,
    '',
    plan.purpose,
    '',
    '| url | purpose |',
    '|---|---|',
    ...(Array.isArray(plan.urls) ? plan.urls : []).map(entry => tableRow([entry.url, entry.purpose])),
    '',
    `Limits: ${JSON.stringify(plan.limits)}`,
    '',
    `Output handling: ${plan.output_handling}`,
    '',
  ]
  return [
    { file: PLAN_FILE, text: jsonText(plan) },
    { file: 'research/RESEARCH_PLAN.md', text: lines.join('\n') },
  ]
}

/** Persist `research/plan.json` and regenerate `research/RESEARCH_PLAN.md`. */
export function writePlan(runDir: string, plan: ResearchPlan): void {
  writeTransaction(runDir, planDocuments(plan))
}

/** The recorded human approval a plan names, or the reason to refuse. */
export interface ResearchApproval {
  readonly approved: boolean
  readonly reason: string
}

/**
 * Resolve a plan's approval from the decision ledger, not the plan file.
 *
 * `bsim research approve` writes both, but only the ledger is a human record:
 * an approved `research/plan.json` that names no confirmed `research_approve`
 * row (or names one that does not exist) is not an approval (R-029, BUG-733).
 * Both the host web fence and the CLI read this one function.
 */
export function researchApprovalOf(runDir: string, plan: unknown): ResearchApproval {
  let rows: ReturnType<typeof decisionRows>
  try {
    rows = decisionRows(runDir)
  } catch {
    return { approved: false, reason: 'decisions/DECISIONS.md is unreadable' }
  }
  const confirmed = rows.filter(row => row.type === 'research_approve' && row.option === 'approve' && row.status === 'confirmed')
  if (confirmed.length === 0) return { approved: false, reason: 'no research_approve decision is recorded' }
  const approvedBy = isRecord(plan) && typeof plan.approved_by === 'string' ? plan.approved_by.trim() : ''
  if (approvedBy === '') {
    return { approved: false, reason: 'the plan names no approved research_approve decision' }
  }
  if (!confirmed.some(row => row.id === approvedBy)) {
    return { approved: false, reason: `the plan names ${approvedBy}, which no research_approve row matches` }
  }
  const approvedIndex = rows.findIndex(row => row.id === approvedBy)
  if (rows.slice(approvedIndex + 1).some(row => row.type === 'research_approve' && row.status === 'confirmed' && row.option === 'reject')) {
    return { approved: false, reason: 'the research approval was revoked by a later research_approve reject' }
  }
  try {
    const status = readState(runDir).status
    if (status === 'blocked' || status === 'superseded') {
      return { approved: false, reason: `the case is ${status}; research approval is no longer effective` }
    }
  } catch {
    return { approved: false, reason: 'state.json is unreadable' }
  }
  return { approved: true, reason: '' }
}

/** Validate a draft `research/plan.json` object against schema rules. */
export function validatePlan(plan: unknown): plan is ResearchPlan {
  if (!isRecord(plan)) throw new Error('research plan must be a JSON object')
  if (plan.schema !== 1) throw new Error('research plan schema must be 1')
  if (typeof plan.plan_id !== 'string' || !/^[A-Za-z0-9._-]+$/.test(plan.plan_id)) {
    throw new Error('research plan needs a plan_id')
  }
  if (
    !Array.isArray(plan.gap_basis_refs)
    || plan.gap_basis_refs.length === 0
    || plan.gap_basis_refs.some(id => typeof id !== 'string' || !/^B-\d+$/.test(id))
  ) {
    throw new Error('research plan needs gap_basis_refs as B-* ids')
  }
  if (typeof plan.purpose !== 'string' || plan.purpose.trim() === '') throw new Error('research plan needs a purpose')
  if (!Array.isArray(plan.urls) || plan.urls.length === 0) throw new Error('research plan needs at least one exact URL')
  for (const entry of plan.urls) {
    if (!isRecord(entry) || typeof entry.url !== 'string' || !/^https:\/\//.test(entry.url)) {
      throw new Error('research plan URLs must be https')
    }
    if (typeof entry.purpose !== 'string' || entry.purpose.trim() === '') {
      throw new Error(`research plan URL ${entry.url} needs a purpose`)
    }
  }
  if (!isRecord(plan.limits)) throw new Error('research plan needs a limits object')
  if (typeof plan.output_handling !== 'string' || plan.output_handling.trim() === '') {
    throw new Error('research plan needs output_handling')
  }
  if (plan.status !== 'draft') throw new Error('a new research plan must start as draft')
  return true
}

function normalizeResultEntry(entry: Record<string, unknown>): ResearchResultEntry {
  return {
    ...entry,
    source_id: asText(entry.source_id),
    url: asText(entry.url),
    retrieved_at: asText(entry.retrieved_at),
    sha256: asText(entry.sha256),
    license: asText(entry.license),
    freshness: asText(entry.freshness),
    quality: asText(entry.quality),
    note: typeof entry.note === 'string' ? entry.note : undefined,
  }
}

function normalizeSourceEntry(entry: Record<string, unknown>): SourceEntry {
  return {
    ...entry,
    source_id: asText(entry.source_id),
    kind: asText(entry.kind),
    locator: asText(entry.locator),
    owner: asText(entry.owner),
    sha256: asText(entry.sha256),
    readiness: asText(entry.readiness),
    sensitivity: asText(entry.sensitivity),
    note: typeof entry.note === 'string' ? entry.note : undefined,
    reviewed_by: typeof entry.reviewed_by === 'string' ? entry.reviewed_by : undefined,
  }
}

/** Read `research/results.json` or return an empty schema-1 container when absent. */
export function readResults(runDir: string): ResearchResults {
  const files = caseFiles(runDir)
  if (!files.exists(RESULTS_FILE)) return { schema: 1, results: [] }
  const data = readJson(runDir, RESULTS_FILE)
  if ('schema' in data && data.schema !== 1) {
    throw new Error(`${RESULTS_FILE} has unsupported schema: ${asText(data.schema)} (expected 1)`)
  }
  return {
    schema: typeof data.schema === 'number' ? data.schema : 1,
    results: Array.isArray(data.results) ? data.results.filter(isRecord).map(normalizeResultEntry) : [],
  }
}

/**
 * The two views of one results ledger as one commit's entries.
 *
 * `results.json` and `RESULTS.md` describe the same captures; a command that
 * commits one without the other leaves the machine and human views disagreeing
 * (BUG-785).
 */
export function resultsDocuments(data: ResearchResults): TransactionEntry[] {
  const lines = [
    '# Research results',
    '',
    '| source_id | url | retrieved_at | sha256 | license | freshness | quality | note |',
    '|---|---|---|---|---|---|---|---|',
    ...data.results.map(row => tableRow([
      row.source_id, row.url, row.retrieved_at, row.sha256,
      row.license, row.freshness, row.quality, row.note ?? '',
    ])),
    '',
  ]
  return [
    { file: RESULTS_FILE, text: jsonText(data) },
    { file: 'research/RESULTS.md', text: lines.join('\n') },
  ]
}

/** Persist `research/results.json` and regenerate `research/RESULTS.md`. */
export function writeResults(runDir: string, data: ResearchResults): void {
  writeTransaction(runDir, resultsDocuments(data))
}

/** The `basis/sources.json` entry one commit writes. */
export function sourcesDocument(data: SourcesLedger): TransactionEntry {
  return { file: SOURCES_FILE, text: jsonText(data) }
}

/** Read `basis/sources.json` for `runDir`. */
export function readSources(runDir: string): SourcesLedger {
  const data = readJson(runDir, SOURCES_FILE)
  return {
    ...data,
    schema: typeof data.schema === 'number' ? data.schema : undefined,
    sources: Array.isArray(data.sources) ? data.sources.filter(isRecord).map(normalizeSourceEntry) : [],
  }
}

/** Persist `basis/sources.json` for `runDir`. */
export function writeSources(runDir: string, data: SourcesLedger): void {
  writeJson(runDir, SOURCES_FILE, data)
}

function sourceRow(source: SourceEntry, headers: readonly string[] | null = null): string {
  const byHeader: Readonly<Record<string, unknown>> = {
    source_id: source.source_id,
    kind: source.kind,
    locator: source.locator,
    owner: source.owner,
    sha256: source.sha256,
    readiness: source.readiness,
    sensitivity: source.sensitivity,
    note: source.note ?? '',
  }
  const names = headers && headers.length > 0
    ? headers.map(header => header.trim().toLowerCase())
    : ['source_id', 'kind', 'locator', 'owner', 'sha256', 'readiness', 'sensitivity', 'note']
  const cells = names.map(name => (name === 'locator' ? escapeMdCellExact(byHeader[name] ?? '') : escapeMdCell(byHeader[name] ?? '')))
  return `| ${cells.join(' | ')} |`
}

/** The BASIS text with one source row appended (the JSON is the machine view). */
export function basisWithSourceRow(runDir: string, source: SourceEntry): string {
  const doc = parseDocument(caseFiles(runDir).read('basis/BASIS.md'))
  const section = findSection(doc, 'Sources')
  if (!section) throw new Error('basis/BASIS.md has no ## Sources table')
  const table = tableOf(section)
  if (!table) throw new Error('basis/BASIS.md ## Sources has no table')
  const lines = [...doc.lines]
  lines.splice(table.endLine, 0, sourceRow(source, table.headers))
  return lines.join('\n')
}

/** Append one source row to the `## Sources` human table. */
export function appendSourceRow(runDir: string, source: SourceEntry): void {
  writeAtomic(runDir, 'basis/BASIS.md', basisWithSourceRow(runDir, source))
}

/** The BASIS text with one source's human readiness cell updated. */
export function readinessDocument(runDir: string, sourceId: string, readiness: string): string {
  const doc = parseDocument(caseFiles(runDir).read('basis/BASIS.md'))
  const table = tableOf(findSection(doc, 'Sources'))
  if (!table) throw new Error(`source ${sourceId} is missing from ## Sources`)
  const headers = table.headers.map(header => header.trim().toLowerCase())
  const idCol = headers.indexOf('source_id')
  const readinessCol = headers.indexOf('readiness')
  if (idCol < 0 || readinessCol < 0) throw new Error('basis/BASIS.md ## Sources table must include source_id and readiness columns')
  const lines = [...doc.lines]
  let updated = false
  for (let i = table.startLine + 2; i < table.endLine; i += 1) {
    const line = lines[i]
    if (line === undefined) continue
    const cells = splitRow(line)
    if (cells[idCol] === sourceId) {
      cells[readinessCol] = escapeMdCell(readiness)
      lines[i] = `| ${cells.join(' | ')} |`
      updated = true
      break
    }
  }
  if (!updated) throw new Error(`source ${sourceId} is missing from ## Sources`)
  return lines.join('\n')
}

/** Update the human readiness cell for one source (the JSON is updated separately). */
export function updateSourceReadiness(runDir: string, sourceId: string, readiness: string): void {
  writeAtomic(runDir, 'basis/BASIS.md', readinessDocument(runDir, sourceId, readiness))
}

/** Return the next unused `SRC-<n>` identifier across existing `sources`. */
export function nextSourceId(sources: readonly { readonly source_id?: unknown }[] | null | undefined): string {
  let highest = 0
  for (const source of sources ?? []) {
    const id = typeof source.source_id === 'string' ? source.source_id : ''
    const match = /^SRC-(\d+)$/.exec(id)
    if (match?.[1]) highest = Math.max(highest, Number(match[1]))
  }
  return `SRC-${highest + 1}`
}

/** Return true when `decisions/DECISIONS.md` contains a confirmed row with `id`. */
export function hasDecision(runDir: string, id: string): boolean {
  return decisionRows(runDir).some(row => row.id === id)
}
