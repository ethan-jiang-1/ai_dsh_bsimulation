import path from 'node:path'
import {
  coverageItemMatchesFile,
  summarizeManifestCoverageGaps,
  validateIngestManifestShape,
} from '../../shared/ingest-contract.ts'
import { gateData } from './gate-data.ts'
import { caseFiles, readJsonObject } from '../read.ts'
import { hasSectionContent, sectionTable } from '../md.ts'
import { parseDocument, registerColumn, registerTable } from '../document.ts'
import { readEvidencePosture } from '../posture.ts'
import { RUN_SCHEMA_VERSION, effectiveStateSchemaVersion, type RunState } from '../state-core.ts'
import { asText, isRecord } from '../value.ts'
import { readVersionedGateState, type GateCheckResult } from './read-state.ts'

export const SOURCE_KINDS = ['bp', 'local_file', 'url', 'human_statement', 'model_inference', 'tool_output'] as const
export const SOURCE_READINESS = ['evidence_ready', 'reference_only', 'missing', 'stale'] as const
export const SOURCE_SENSITIVITY = ['public', 'internal', 'restricted', 'secret'] as const
const KINDS: readonly string[] = SOURCE_KINDS
const READINESS: readonly string[] = SOURCE_READINESS
const SENSITIVITY: readonly string[] = SOURCE_SENSITIVITY
/** Escape a source ledger cell so `unescapeMdCell` round-trips it cleanly through GFM tables. */
export function escapeSourceMdCell(raw: unknown): string {
  return asText(raw)
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/`/g, '\\`')
    .replace(/[\r\n]+/g, ' ')
    .trim()
}

/** Reverse the research table-cell escapes (backslash, pipe, backtick, comment, CR/LF). */
function unescapeMdCell(text: string): string {
  let out = ''
  for (let index = 0; index < text.length; index += 1) {
    const ch = text[index] ?? ''
    if (ch === '\\' && index + 1 < text.length) {
      const next = text[index + 1] ?? ''
      if (next === '\\' || next === '|' || next === '`' || next === '!' || next === '>') {
        out += next
        index += 1
        continue
      }
      if (next === 'n' || next === 'r') {
        out += next === 'n' ? '\n' : '\r'
        index += 1
        continue
      }
    }
    out += ch
  }
  return out
}

export const SOURCE_COLUMNS = ['source_id', 'kind', 'locator', 'owner', 'sha256', 'readiness', 'sensitivity'] as const
export const COVERAGE_COLUMNS = ['item', 'requirement', 'state', 'route'] as const
export const COVERAGE_REQUIREMENTS = ['required', 'useful'] as const
export const COVERAGE_STATES = ['available', 'partial', 'missing'] as const
const COVERAGE_ROUTES = /^(?:human_now|hard_stop|research_batch|revisit:\s*\d{4}-\d{2}-\d{2})$/i
const LEGACY_COVERAGE_ROUTES = /^(?:human_now|hard_stop|research_batch|revisit:\s*\S+)$/i

function tokens(value: unknown): string[] {
  return asText(value)
    .replace(/`/g, '')
    .split(/[,;、，；\s]+/)
    .map(token => token.trim())
    .filter(Boolean)
}

function sourceTokens(value: unknown): string[] {
  return [...asText(value).matchAll(/(?<![A-Za-z0-9_])SRC-\d+/g)].map(match => match[0])
}

function readJson(runDir: string, relFile: string, errors: string[], label: string): Record<string, unknown> | null {
  const result = readJsonObject(runDir, relFile)
  if (!result.ok) {
    if (result.status === 'absent') {
      errors.push(`missing ${label}`)
    } else {
      // The reader's message already begins with the artifact's run-relative name,
      // so prefixing the label produced `basis/sources.json: basis/sources.json …`
      // (BUG-775). Keep the `<rel>: <detail>` shape this gate's callers expect.
      let detail: string = result.error.message || result.status
      if (detail.startsWith(relFile)) detail = detail.slice(relFile.length).replace(/^\s*[:：]?\s*/, '')
      errors.push(`${label}: ${detail === '' ? result.status : detail}`)
    }
    return null
  }
  return result.value
}

/** The declared values of one source, shared by the JSON ledger and its Markdown view. */
function checkSourceFields(errors: string[], label: string, source: Record<string, unknown>, where: string): void {
  const kind = asText(source.kind)
  const readiness = asText(source.readiness)
  const sensitivity = asText(source.sensitivity)
  const sha = typeof source.sha256 === 'string' ? source.sha256 : ''
  if (!KINDS.includes(kind)) errors.push(`${label} has unknown kind "${kind}"${where}`)
  if (!READINESS.includes(readiness)) errors.push(`${label} has unknown readiness "${readiness}"${where}`)
  if (!SENSITIVITY.includes(sensitivity)) errors.push(`${label} has unknown sensitivity "${sensitivity}"${where}`)
  if (sha !== 'not_available' && !/^[a-f0-9]{64}$/.test(sha)) {
    errors.push(`${label} sha256 must be 64 hex or not_available${where}`)
  }
  if (sensitivity === 'secret') {
    errors.push(`${label} is secret${where}; a secret source must not enter the run bundle`)
  }
}

/**
 * `SRC-1` is the BP: the ledger's own BP fingerprint must be the fingerprint the
 * run froze. Two views that agree with each other but not with `state.bp_sha256`
 * are still a drifted provenance chain.
 */
function checkBpBinding(sources: readonly Record<string, unknown>[], state: RunState, errors: string[]): void {
  const bp = sources.find(source => source.source_id === 'SRC-1')
  if (!bp) {
    errors.push('SRC-1 is missing: the BP is the first source')
    return
  }
  if (bp.kind !== 'bp') errors.push(`SRC-1 must be the BP source (kind bp), not "${asText(bp.kind)}"`)
  const expected = typeof state.bp_sha256 === 'string' ? state.bp_sha256 : ''
  if (!expected) {
    errors.push('state.bp_sha256 is missing; SRC-1 cannot be verified against the frozen BP')
    return
  }
  if (bp.sha256 !== expected) errors.push('SRC-1 sha256 does not match state.bp_sha256')
}

interface LedgerResult {
  readonly ids: Set<string>
  readonly byId: Map<string, Record<string, unknown>>
}

function checkLedger(runDir: string, errors: string[], state: RunState): LedgerResult {
  const empty: LedgerResult = { ids: new Set(), byId: new Map() }
  const data = readJson(runDir, 'basis/sources.json', errors, 'basis/sources.json')
  if (!data) return empty
  if (data.schema !== 1) errors.push('basis/sources.json schema must be 1')
  if (!Array.isArray(data.sources) || data.sources.length === 0) {
    errors.push('basis/sources.json needs a non-empty sources array')
    return empty
  }
  const ids = new Set<string>()
  const byId = new Map<string, Record<string, unknown>>()
  const validSources: Record<string, unknown>[] = []
  for (const [index, source] of data.sources.entries()) {
    const label = isRecord(source) && typeof source.source_id === 'string' ? source.source_id : `sources[${index}]`
    if (!isRecord(source)) {
      errors.push(`${label} is not an object`)
      continue
    }
    validSources.push(source)
    if (typeof source.source_id !== 'string' || !/^SRC-\d+$/.test(source.source_id)) {
      errors.push(`${label} has no SRC-* source_id`)
    } else if (ids.has(source.source_id)) {
      errors.push(`${label} is duplicated`)
    } else {
      ids.add(source.source_id)
      byId.set(source.source_id, source)
    }
    for (const key of SOURCE_COLUMNS) {
      const val = source[key]
      if (typeof val !== 'string' || val.trim() === '') errors.push(`${label} has no ${key}`)
    }
    checkSourceFields(errors, label, source, '')
  }
  checkBpBinding(validSources, state, errors)
  return { ids, byId }
}

function checkSourceTable(
  runDir: string,
  ids: ReadonlySet<string>,
  byId: ReadonlyMap<string, Record<string, unknown>>,
  errors: string[],
  state: RunState,
): void {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'basis/BASIS.md')
  if (!files.exists(file)) {
    errors.push('missing basis/BASIS.md')
    return
  }
  const table = sectionTable(files.read(file), 'Sources')
  if (!table) {
    errors.push('missing ## Sources table')
    return
  }
  const columns: Record<string, number> = {}
  for (const name of SOURCE_COLUMNS) {
    const col = table.headers.indexOf(name)
    columns[name] = col
    if (col < 0) errors.push(`## Sources needs a ${name} column`)
  }
  const markdownIds = new Set<string>()
  const cell = (row: readonly string[], name: string): string => {
    const col = columns[name] ?? -1
    return col >= 0 ? (row[col] ?? '').trim() : ''
  }
  for (const row of table.data.filter(cells => cells.some(cellVal => cellVal !== ''))) {
    const rawId = cell(row, 'source_id')
    const id = rawId || '(no source_id)'
    if (!/^SRC-\d+$/.test(id)) errors.push(`Sources row "${id}" has no SRC-* source_id`)
    else if (markdownIds.has(id)) errors.push(`Sources row "${id}" is duplicated`)
    else markdownIds.add(id)
    for (const name of SOURCE_COLUMNS) {
      const col = columns[name] ?? -1
      if (col >= 0 && !(row[col] ?? '').trim()) {
        errors.push(`${id} has no ${name} in ## Sources`)
      }
    }
    // The BP fingerprint is one value in two views: the Markdown row must carry
    // the same `state.bp_sha256` the JSON ledger is bound to.
    if (id === 'SRC-1' && typeof state.bp_sha256 === 'string' && cell(row, 'sha256') !== state.bp_sha256) {
      errors.push('SRC-1 ## Sources sha256 does not match state.bp_sha256')
    }
    checkSourceFields(errors, id, {
      kind: cell(row, 'kind'),
      readiness: cell(row, 'readiness'),
      sensitivity: cell(row, 'sensitivity'),
      sha256: cell(row, 'sha256'),
    }, ' in ## Sources')
    // Two views, one source: every declared field must agree (one shared predicate).
    const json = byId.get(id)
    if (json) {
      for (const field of ['kind', 'locator', 'owner', 'readiness', 'sensitivity', 'sha256']) {
        const markdown = unescapeMdCell(cell(row, field))
        const ledger = asText(json[field]).trim()
        if (markdown && ledger && markdown !== ledger) {
          errors.push(`${id} ${field} disagrees between ## Sources (${markdown}) and basis/sources.json (${ledger})`)
        }
      }
    }
  }
  for (const id of ids) if (!markdownIds.has(id)) errors.push(`${id} is missing from ## Sources`)
  for (const id of markdownIds) if (!ids.has(id)) errors.push(`${id} is missing from basis/sources.json`)
}

interface CoverageRowEntry {
  readonly item: string
  readonly state: string
}

function checkCoverage(runDir: string, errors: string[], version = RUN_SCHEMA_VERSION): CoverageRowEntry[] {
  const files = caseFiles(runDir)
  const routeRe = version >= 12 ? COVERAGE_ROUTES : LEGACY_COVERAGE_ROUTES
  const file = path.join(runDir, 'basis/BASIS.md')
  // `checkSourceTable` already names a missing BASIS; do not crash the gate
  // with a raw ENOENT on the follow-up read.
  if (!files.exists(file)) return []
  const text = files.read(file)
  const table = sectionTable(text, 'Coverage')
  if (!table) {
    errors.push('missing ## Coverage table')
    return []
  }
  const columns: Record<string, number> = {}
  for (const name of COVERAGE_COLUMNS) {
    const col = table.headers.indexOf(name)
    columns[name] = col
    if (col < 0) errors.push(`## Coverage needs a ${name} column`)
  }
  if (!hasSectionContent(text, 'Coverage')) errors.push('## Coverage has no data rows')
  const seenItems = new Set<string>()
  const entries: CoverageRowEntry[] = []
  const colOf = (row: readonly string[], name: string): string => {
    const idx = columns[name] ?? -1
    return idx >= 0 ? (row[idx] ?? '') : ''
  }
  for (const row of table.data.filter(cells => cells.some(cell => cell !== ''))) {
    const item = colOf(row, 'item') || '(no item)'
    if (seenItems.has(item)) errors.push(`coverage ${item} is duplicated`)
    else seenItems.add(item)
    const requirement = colOf(row, 'requirement')
    const coverageState = colOf(row, 'state')
    const route = colOf(row, 'route').trim()
    entries.push({ item, state: coverageState.trim() })
    if (!(COVERAGE_REQUIREMENTS as readonly string[]).includes(requirement)) {
      errors.push(`coverage ${item} has unknown requirement "${requirement}"`)
    }
    if (!(COVERAGE_STATES as readonly string[]).includes(coverageState)) {
      errors.push(`coverage ${item} has unknown state "${coverageState}"`)
    }
    if (requirement === 'required' && coverageState === 'missing' && !routeRe.test(route)) {
      errors.push(`coverage ${item} is required+missing but its route is not human_now, hard_stop, research_batch, or revisit:`)
    }
  }
  return entries
}

/**
 * When a case was created via `bsim init --inbox`, verify that every file in
 * `input/materials/manifest.json` carrying a gating readability blind spot or
 * omitted from `BP.md` is disclosed in `BASIS.md ## Coverage` as `partial` or
 * `missing`. Malformed, unreadable, or symlinked manifests fail closed.
 */
function checkIngestManifestCoverage(
  runDir: string,
  coverageRows: readonly CoverageRowEntry[],
  errors: string[],
): void {
  const rel = 'input/materials/manifest.json'
  const res = readJsonObject(runDir, rel, { rejectSymlinks: true })
  if (!res.ok) {
    if (res.status === 'absent') return
    let detail: string = res.error.message || res.status
    if (detail.startsWith(rel)) detail = detail.slice(rel.length).replace(/^\s*[:：]?\s*/, '')
    errors.push(`${rel}: ${detail === '' ? res.status : detail}`)
    return
  }
  const shapeErrors = validateIngestManifestShape(res.value)
  if (shapeErrors.length > 0) {
    for (const err of shapeErrors) errors.push(`${rel}: ${err}`)
    return
  }
  const gaps = summarizeManifestCoverageGaps(res.value)
  for (const gap of gaps) {
    const disclosed = coverageRows.some(
      row => (row.state === 'partial' || row.state === 'missing') && coverageItemMatchesFile(row.item, gap.relPath),
    )
    if (!disclosed) {
      errors.push(
        `input/materials/manifest.json: ${gap.relPath} (${gap.notices.join(', ')}) `
          + 'must be disclosed in BASIS.md ## Coverage with state partial or missing',
      )
    }
  }
}

function checkToken(token: string, ids: ReadonlySet<string>, errors: string[], label: string): void {
  if (!/^SRC-\d+$/.test(token)) {
    errors.push(`${label} "${token}" is not a SRC-* id`)
    return
  }
  if (!ids.has(token)) errors.push(`${label} "${token}" is not in basis/sources.json`)
}

function checkBasisRefs(runDir: string, ids: ReadonlySet<string>, errors: string[]): void {
  const files = caseFiles(runDir)
  const basis = path.join(runDir, 'basis/BASIS.md')
  if (!files.exists(basis)) return
  const table = sectionTable(files.read(basis), 'Basis Items')
  if (table) {
    const sourceCol = table.headers.indexOf('source_ref')
    const idCol = table.headers.indexOf('basis_id')
    if (sourceCol >= 0) {
      for (const row of table.data.filter(cells => cells.some(cell => cell !== ''))) {
        const label = (idCol >= 0 ? row[idCol] : undefined) || '(no basis_id)'
        for (const token of tokens(row[sourceCol])) {
          checkToken(token, ids, errors, `${label} source_ref`)
        }
      }
    }
  }

  const basisRes = readJsonObject(runDir, 'basis/basis.json')
  if (basisRes.ok && Array.isArray(basisRes.value.items)) {
    for (const [index, item] of basisRes.value.items.entries()) {
      const label = isRecord(item) && typeof item.basis_id === 'string' ? item.basis_id : `items[${index}]`
      const sourceRef = isRecord(item) ? item.source_ref : undefined
      for (const token of tokens(sourceRef)) {
        checkToken(token, ids, errors, `${label} source_ref`)
      }
    }
  }
}

function checkDecisionRefs(runDir: string, ids: ReadonlySet<string>, errors: string[]): void {
  const files = caseFiles(runDir)
  const file = path.join(runDir, 'assessment/DECISIONS.md')
  if (!files.exists(file)) return
  const table = registerTable(parseDocument(files.read(file)))
  if (!table) return
  const idCol = registerColumn(table.headers, 'd-id')
  const dIdCol = idCol >= 0 ? idCol : 0
  const evidenceCol = registerColumn(table.headers, 'evidence_refs')
  if (evidenceCol < 0) return
  for (const cells of table.data.filter(row => /^D-\d+$/.test((row[dIdCol] ?? '').trim()))) {
    const id = cells[dIdCol]?.trim() ?? ''
    const evidence = cells[evidenceCol] ?? ''
    for (const token of sourceTokens(evidence)) {
      if (!ids.has(token)) errors.push(`${id} evidence cites ${token}, which is not in basis/sources.json`)
    }
  }
}

/**
 * The v2+ source ledger gate: identity, readiness, sensitivity, coverage, and
 * resolution. A legacy run has no ledger contract; the caller skips it and
 * never reports PASS.
 */
export function checkSources(runDir: string): GateCheckResult {
  return gateData(() => checkSourcesInner(runDir))
}

function checkBpOnlyUrlSources(
  runDir: string,
  state: RunState,
  byId: ReadonlyMap<string, Record<string, unknown>>,
  errors: string[],
): void {
  if ((effectiveStateSchemaVersion(runDir, state) ?? 0) < 14) return
  const posture = readEvidencePosture(runDir)
  if (posture.status === 'unreadable') {
    errors.push(`frame/GOAL.md: ${posture.error}`)
    return
  }
  if (posture.evidence !== 'bp_only') return
  for (const [id, source] of byId) {
    if (asText(source.kind).trim() === 'url') {
      errors.push(`${id} has kind "url", disallowed on v14+ runs declaring evidence: bp_only in frame/GOAL.md`)
    }
  }
}

function checkSourcesInner(runDir: string): GateCheckResult {
  const res = readVersionedGateState(runDir)
  if (res.early !== undefined) return res.early
  const { state } = res
  const errors: string[] = []
  const ledger = checkLedger(runDir, errors, state)
  checkSourceTable(runDir, ledger.ids, ledger.byId, errors, state)
  checkBpOnlyUrlSources(runDir, state, ledger.byId, errors)
  const version = effectiveStateSchemaVersion(runDir, state) ?? 0
  const coverageRows = checkCoverage(runDir, errors, version)
  checkIngestManifestCoverage(runDir, coverageRows, errors)
  checkBasisRefs(runDir, ledger.ids, errors)
  checkDecisionRefs(runDir, ledger.ids, errors)
  return { ok: errors.length === 0, errors }
}
