/**
 * Single-source projection from `basis/basis.json` into the `## Basis Items`
 * table of `basis/BASIS.md`, plus idempotent `SRC-1` and ingest blind-spot
 * seeding into `basis/sources.json` and `basis/BASIS.md` (`## Sources` /
 * `## Coverage`). Preserves every sibling section and prose line verbatim and
 * fails closed on disallowed phases, frozen digests, broken Markdown grammar,
 * or symlinks.
 */
import {
  coverageItemMatchesFile,
  summarizeManifestCoverageGaps,
  validateIngestManifestShape,
  type IngestCoverageGap,
} from '../shared/ingest-contract.ts'
import { findSection, isPlaceholderBlock, normalizeLines, parseDocument, tableOf } from './document.ts'
import { COVERAGE_COLUMNS, SOURCE_COLUMNS, escapeSourceMdCell } from './gates/sources.ts'
import { describeReadFailure, readJsonObject, readTextResult } from './read.ts'
import { withGuardedCaseLock } from './state-core.ts'
import { asText, errorMessageOf, isRecord } from './value.ts'
import { writeAtomic, writeTransaction, type TransactionEntry } from './write.ts'

/** Canonical column order emitted by `renderBasisItemsTable`. */
export const BASIS_TABLE_COLUMNS = [
  'basis_id',
  'role',
  'source_ref',
  'value_kind',
  'value',
  'unit',
  'time_scope',
  'materiality',
  'use_mode',
  'status',
  'confidence',
  'frame_ref',
  'route_or_revisit',
] as const

const WRITE_BLOCKED_STATUSES = new Set([
  'blocked',
  'superseded',
  'closed_unpublished',
  'accepted_working_view',
])

/** Result returned by `writeBasisProjection`. */
export type BasisProjectionWriteResult =
  | { readonly ok: true; readonly count: number; readonly file: 'basis/BASIS.md' }
  | { readonly ok: false; readonly errors: readonly string[] }

/** Result returned by `previewBasisProjection`. */
export type BasisProjectionPreviewResult =
  | { readonly ok: true; readonly count: number; readonly table: string }
  | { readonly ok: false; readonly errors: readonly string[] }

/** Escape one Markdown table cell value onto a single safe line. */
export function escapeMarkdownCell(raw: unknown): string {
  const text = raw === null || raw === undefined ? '' : asText(raw)
  return text
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/(\\*)\|/g, (_m, slashes: string) => `${slashes}${slashes}\\|`)
    .trim()
}

/**
 * Render `basis.json` items into the canonical 13-column GFM `## Basis Items` table.
 * @param items - Validated `basis.json` item objects.
 * @returns Multi-line Markdown table without trailing newline.
 */
export function renderBasisItemsTable(items: readonly Record<string, unknown>[]): string {
  const header = `| ${BASIS_TABLE_COLUMNS.join(' | ')} |`
  const divider = `|${BASIS_TABLE_COLUMNS.map(() => '---').join('|')}|`
  const rows = items.map(item => `| ${BASIS_TABLE_COLUMNS.map(col => escapeMarkdownCell(item[col])).join(' | ')} |`)
  return [header, divider, ...rows].join('\n')
}

/**
 * Replace an existing GFM table under `## <heading>` or insert `tableLines`
 * into an empty/placeholder section (preserving authored intro prose and
 * sibling sections verbatim).
 */
export function replaceSectionTable(
  mdText: string,
  heading: string,
  tableLines: readonly string[],
  docLabel = 'basis/BASIS.md',
): string {
  const lines = normalizeLines(mdText)
  const doc = parseDocument(mdText)
  const section = findSection(doc, heading)
  if (!section) throw new Error(`${docLabel} is missing ## ${heading} section`)
  const existing = tableOf(section)
  let nextLines: string[]
  if (existing) {
    nextLines = [
      ...lines.slice(0, existing.startLine),
      ...tableLines,
      ...lines.slice(existing.endLine),
    ]
  } else {
    const bodyText = lines.slice(section.bodyStart, section.bodyEnd).join('\n')
    const isEmptyOrPlaceholder = bodyText.trim() === '' || isPlaceholderBlock(bodyText, { allowTable: true })
    if (isEmptyOrPlaceholder) {
      nextLines = [
        ...lines.slice(0, section.bodyStart),
        '',
        ...tableLines,
        '',
        ...lines.slice(section.bodyEnd),
      ]
    } else {
      // Preserve authored intro prose and `###` subsections when inserting a missing table.
      const tail = lines.slice(section.bodyStart)
      while (tail.length > 0 && tail[0]?.trim() === '') tail.shift()
      nextLines = [
        ...lines.slice(0, section.bodyStart),
        '',
        ...tableLines,
        '',
        ...tail,
      ]
    }
  }
  const joined = nextLines.join('\n')
  return joined.endsWith('\n') ? joined : `${joined}\n`
}

/**
 * Replace only the `## Basis Items` table inside `basisMdText` using the G1–G21
 * document parser so unrelated sections and prose remain byte-for-byte intact.
 * Throws `GrammarError` on broken grammar, missing `## Basis Items`, or ambiguity.
 * @param basisMdText - Current contents of `basis/BASIS.md`.
 * @param items - Validated `basis.json` item objects.
 * @returns Projected Markdown content with a trailing newline.
 */
export function projectBasisItemsMarkdown(
  basisMdText: string,
  items: readonly Record<string, unknown>[],
): string {
  return replaceSectionTable(basisMdText, 'Basis Items', renderBasisItemsTable(items).split('\n'), 'basis/BASIS.md')
}

function loadValidatedBasisItems(
  runDir: string,
): { readonly ok: true; readonly items: Record<string, unknown>[] } | { readonly ok: false; readonly errors: string[] } {
  const res = readJsonObject(runDir, 'basis/basis.json', { rejectSymlinks: true })
  if (!res.ok) {
    return {
      ok: false,
      errors: [res.status === 'absent' ? 'missing basis/basis.json' : `basis/basis.json: ${describeReadFailure(res)}`],
    }
  }
  const rawItems = res.value.items
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, errors: ['basis/basis.json items must be a non-empty array'] }
  }
  const items: Record<string, unknown>[] = []
  const seenIds = new Set<string>()
  const errors: string[] = []
  for (const [index, entry] of rawItems.entries()) {
    if (!isRecord(entry)) {
      errors.push(`basis/basis.json items[${index}] must be an object`)
      continue
    }
    if (typeof entry.basis_id !== 'string' || !/^B-\d+$/.test(entry.basis_id.trim())) {
      errors.push(`basis/basis.json items[${index}] has no B-* basis_id`)
      continue
    }
    const id = entry.basis_id.trim()
    if (seenIds.has(id)) {
      errors.push(`basis/basis.json items[${index}] duplicates basis_id ${id}`)
      continue
    }
    seenIds.add(id)
    items.push(entry)
  }
  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, items }
}

/**
 * Preview the rendered `## Basis Items` Markdown table read-only without locking or writing.
 * @param runDir - Run bundle directory.
 * @returns Rendered table text and row count, or validation errors.
 */
export function previewBasisProjection(runDir: string): BasisProjectionPreviewResult {
  const loaded = loadValidatedBasisItems(runDir)
  if (!loaded.ok) return loaded
  return {
    ok: true,
    count: loaded.items.length,
    table: renderBasisItemsTable(loaded.items),
  }
}

/**
 * Project `basis/basis.json` into `basis/BASIS.md ## Basis Items` under
 * `withGuardedCaseLock`, strictly before Basis freeze (`phase === 'basis'` and
 * `basis_digest === null`). Fails closed on symlinks and grammar faults.
 * @param runDir - Run bundle directory.
 * @returns Write outcome naming `basis/BASIS.md` or structured refusal errors.
 */
export function writeBasisProjection(runDir: string): BasisProjectionWriteResult {
  return withGuardedCaseLock(runDir, (state) => {
    if (WRITE_BLOCKED_STATUSES.has(state.status) || state.phase === 'closed') {
      return {
        ok: false,
        errors: [`cannot write basis/BASIS.md: case is ${state.phase} (${state.status})`],
      }
    }
    if (state.phase !== 'basis') {
      const hint = state.phase === 'framed' ? ' (run `bsim advance <run> --to basis` first)' : ''
      return {
        ok: false,
        errors: [`cannot write basis/BASIS.md at phase "${state.phase}"${hint}; allowed only at phase "basis"`],
      }
    }
    if (state.basis_digest !== null) {
      return {
        ok: false,
        errors: ['cannot write basis/BASIS.md: basis is already frozen (basis_digest is set)'],
      }
    }
    const loaded = loadValidatedBasisItems(runDir)
    if (!loaded.ok) return loaded
    const mdRes = readTextResult(runDir, 'basis/BASIS.md', { rejectSymlinks: true })
    if (!mdRes.ok) {
      return {
        ok: false,
        errors: [mdRes.status === 'absent' ? 'missing basis/BASIS.md' : `basis/BASIS.md: ${describeReadFailure(mdRes)}`],
      }
    }
    let nextText: string
    try {
      nextText = projectBasisItemsMarkdown(mdRes.value, loaded.items)
    } catch (error) {
      return { ok: false, errors: [`basis/BASIS.md: ${errorMessageOf(error)}`] }
    }
    const sourcesRes = readJsonObject(runDir, 'basis/sources.json', { rejectSymlinks: true })
    if (sourcesRes.ok) {
      if (sourcesRes.value.schema !== 1) return { ok: false, errors: ['basis/sources.json schema must be 1'] }
      if (!Array.isArray(sourcesRes.value.sources)) return { ok: false, errors: ['basis/sources.json sources must be an array'] }
      const sources: Record<string, unknown>[] = []
      for (const [index, entry] of sourcesRes.value.sources.entries()) {
        if (!isRecord(entry)) return { ok: false, errors: [`basis/sources.json sources[${index}] must be an object`] }
        sources.push(entry)
      }
      try {
        if (findSection(parseDocument(nextText), 'Sources') !== null) {
          nextText = replaceSectionTable(nextText, 'Sources', renderSourcesTable(sources).split('\n'))
        }
      } catch (error) {
        return { ok: false, errors: [`basis/BASIS.md: ${errorMessageOf(error)}`] }
      }
    } else if (sourcesRes.status !== 'absent') {
      return { ok: false, errors: [`basis/sources.json: ${describeReadFailure(sourcesRes)}`] }
    }
    try {
      writeAtomic(runDir, 'basis/BASIS.md', nextText, { rejectSymlinks: true })
    } catch (error) {
      return { ok: false, errors: [`basis/BASIS.md: ${errorMessageOf(error)}`] }
    }
    return { ok: true, count: loaded.items.length, file: 'basis/BASIS.md' }
  })
}

/** Result returned by `seedBasisSources`. */
export type SeedBasisSourcesResult =
  | {
    readonly ok: true
    readonly changed: boolean
    readonly seeded_src1: boolean
    readonly seeded_coverage: number
    readonly source_count: number
    readonly files: readonly string[]
  }
  | { readonly ok: false; readonly errors: readonly string[] }

const MISSING_LEVEL_NOTICES = new Set<string>([
  'scanned_pdf',
  'raw_only_spreadsheet',
  'bp_assembled_truncated',
])

function renderSourcesTable(sources: readonly Record<string, unknown>[]): string {
  const header = `| ${SOURCE_COLUMNS.join(' | ')} |`
  const divider = `|${SOURCE_COLUMNS.map(() => '---').join('|')}|`
  const rows = sources.map(source => `| ${SOURCE_COLUMNS.map(col => escapeSourceMdCell(source[col])).join(' | ')} |`)
  return [header, divider, ...rows].join('\n')
}

function buildCoverageRowValues(gap: IngestCoverageGap): Readonly<Record<string, string>> {
  const isMissing = gap.notices.some(code => MISSING_LEVEL_NOTICES.has(code))
  return {
    item: `${gap.relPath} (${gap.notices.join(', ')})`,
    requirement: isMissing ? 'required' : 'useful',
    state: isMissing ? 'missing' : 'partial',
    route: 'human_now',
  }
}

function mergeCoverageSection(mdText: string, gaps: readonly IngestCoverageGap[]): { text: string; added: number } {
  if (gaps.length === 0) return { text: mdText, added: 0 }
  const doc = parseDocument(mdText)
  const section = findSection(doc, 'Coverage')
  if (!section) throw new Error('basis/BASIS.md is missing ## Coverage section')
  const existing = tableOf(section)
  const headers = existing ? existing.headers : [...COVERAGE_COLUMNS]
  const itemIdx = headers.indexOf('item')
  const stateIdx = headers.indexOf('state')
  if (existing && (itemIdx < 0 || stateIdx < 0)) {
    throw new Error('basis/BASIS.md ## Coverage table needs item and state columns')
  }
  const nonEmptyRows = existing
    ? existing.data.filter(cells => cells.some(cell => cell.trim() !== ''))
    : []
  const newRows: string[][] = []
  for (const gap of gaps) {
    const alreadyDisclosed = nonEmptyRows.some((cells) => {
      const item = cells[itemIdx] ?? ''
      const rowState = (cells[stateIdx] ?? '').trim()
      return (rowState === 'partial' || rowState === 'missing') && coverageItemMatchesFile(item, gap.relPath)
    })
    if (alreadyDisclosed) continue
    const values = buildCoverageRowValues(gap)
    newRows.push(headers.map(col => escapeSourceMdCell(values[col] ?? '')))
  }
  if (newRows.length === 0) return { text: mdText, added: 0 }
  if (existing) {
    const lines = normalizeLines(mdText)
    const renderedNew = newRows.map(cells => `| ${cells.join(' | ')} |`)
    const nextLines = [
      ...lines.slice(0, existing.endLine),
      ...renderedNew,
      ...lines.slice(existing.endLine),
    ]
    const joined = nextLines.join('\n')
    return { text: joined.endsWith('\n') ? joined : `${joined}\n`, added: newRows.length }
  }
  const tableLines = [
    `| ${headers.join(' | ')} |`,
    `|${headers.map(() => '---').join('|')}|`,
    ...newRows.map(cells => `| ${cells.join(' | ')} |`),
  ]
  return { text: replaceSectionTable(mdText, 'Coverage', tableLines), added: newRows.length }
}

/**
 * Idempotently seed `SRC-1` (bound to `state.bp_sha256`) into `basis/sources.json`
 * and project `## Sources` plus any undisclosed `input/materials/manifest.json`
 * readability blind spots into `basis/BASIS.md ## Coverage`.
 * Preserves existing `SRC-*` entries, authored `## Coverage` rows, and sibling prose.
 */
export function seedBasisSources(runDir: string): SeedBasisSourcesResult {
  return withGuardedCaseLock(runDir, (state) => {
    if (WRITE_BLOCKED_STATUSES.has(state.status) || state.phase === 'closed') {
      return { ok: false, errors: [`cannot seed basis sources: case is ${state.phase} (${state.status})`] }
    }
    if (state.phase !== 'basis') {
      const hint = state.phase === 'framed' ? ' (run `bsim advance <run> --to basis` first)' : ''
      return {
        ok: false,
        errors: [`cannot seed basis sources at phase "${state.phase}"${hint}; allowed only at phase "basis"`],
      }
    }
    if (state.basis_digest !== null) {
      return { ok: false, errors: ['cannot seed basis sources: basis is already frozen (basis_digest is set)'] }
    }
    const bpSha = typeof state.bp_sha256 === 'string' ? state.bp_sha256.trim() : ''
    if (!/^[a-f0-9]{64}$/.test(bpSha)) {
      return { ok: false, errors: ['state.bp_sha256 is missing or not a 64-hex digest; cannot seed SRC-1'] }
    }

    const mdRes = readTextResult(runDir, 'basis/BASIS.md', { rejectSymlinks: true })
    if (!mdRes.ok) {
      return {
        ok: false,
        errors: [mdRes.status === 'absent' ? 'missing basis/BASIS.md' : `basis/BASIS.md: ${describeReadFailure(mdRes)}`],
      }
    }

    const srcRes = readJsonObject(runDir, 'basis/sources.json', { rejectSymlinks: true })
    const existingSources: Record<string, unknown>[] = []
    let prevSourcesText: string | null = null
    if (srcRes.ok) {
      if (srcRes.value.schema !== 1) {
        return { ok: false, errors: ['basis/sources.json schema must be 1'] }
      }
      if (!Array.isArray(srcRes.value.sources)) {
        return { ok: false, errors: ['basis/sources.json sources must be an array'] }
      }
      const rawText = readTextResult(runDir, 'basis/sources.json', { rejectSymlinks: true })
      prevSourcesText = rawText.ok ? rawText.value : null
      for (const [index, entry] of srcRes.value.sources.entries()) {
        if (!isRecord(entry)) {
          return { ok: false, errors: [`basis/sources.json sources[${index}] must be an object`] }
        }
        existingSources.push(entry)
      }
    } else if (srcRes.status !== 'absent') {
      return { ok: false, errors: [`basis/sources.json: ${describeReadFailure(srcRes)}`] }
    }

    const existingSrc1 = existingSources.find(entry => entry.source_id === 'SRC-1')
    let seededSrc1 = false
    const sources: Record<string, unknown>[] = [...existingSources]
    if (existingSrc1) {
      if (existingSrc1.kind !== 'bp') {
        return { ok: false, errors: [`SRC-1 must be kind "bp", not "${asText(existingSrc1.kind)}"`] }
      }
      if (existingSrc1.sha256 !== bpSha) {
        return { ok: false, errors: ['SRC-1 sha256 does not match state.bp_sha256; refusing to overwrite provenance'] }
      }
    } else {
      sources.unshift({
        source_id: 'SRC-1',
        kind: 'bp',
        locator: 'input/BP.md',
        owner: 'human',
        sha256: bpSha,
        readiness: 'evidence_ready',
        sensitivity: 'internal',
      })
      seededSrc1 = true
    }

    let gaps: IngestCoverageGap[] = []
    const manifestRes = readJsonObject(runDir, 'input/materials/manifest.json', { rejectSymlinks: true })
    if (manifestRes.ok) {
      const shapeErrors = validateIngestManifestShape(manifestRes.value)
      if (shapeErrors.length > 0) {
        return { ok: false, errors: shapeErrors.map(err => `input/materials/manifest.json: ${err}`) }
      }
      gaps = summarizeManifestCoverageGaps(manifestRes.value)
    } else if (manifestRes.status !== 'absent') {
      return { ok: false, errors: [`input/materials/manifest.json: ${describeReadFailure(manifestRes)}`] }
    }

    let nextMd: string
    let seededCoverage = 0
    try {
      nextMd = replaceSectionTable(mdRes.value, 'Sources', renderSourcesTable(sources).split('\n'))
      const merged = mergeCoverageSection(nextMd, gaps)
      nextMd = merged.text
      seededCoverage = merged.added
    } catch (error) {
      return { ok: false, errors: [errorMessageOf(error)] }
    }

    const baseJson = srcRes.ok ? { ...srcRes.value, schema: 1, sources } : { schema: 1, sources }
    const nextSourcesText = `${JSON.stringify(baseJson, null, 2)}\n`
    const writes: TransactionEntry[] = []
    const files: string[] = []
    if (prevSourcesText === null || seededSrc1) {
      if (prevSourcesText !== nextSourcesText) {
        writes.push({ file: 'basis/sources.json', text: nextSourcesText })
        files.push('basis/sources.json')
      }
    }
    if (nextMd !== mdRes.value) {
      writes.push({ file: 'basis/BASIS.md', text: nextMd })
      files.push('basis/BASIS.md')
    }
    if (writes.length > 0) {
      try {
        writeTransaction(runDir, writes, { rejectSymlinks: true })
      } catch (error) {
        return { ok: false, errors: [errorMessageOf(error)] }
      }
    }
    return {
      ok: true,
      changed: writes.length > 0,
      seeded_src1: seededSrc1,
      seeded_coverage: seededCoverage,
      source_count: sources.length,
      files,
    }
  })
}
