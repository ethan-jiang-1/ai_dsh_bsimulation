/**
 * Zero-`node:*` shared ingest readability contract consumed by `bsim ingest`,
 * `bsim check --gate sources`, host projections, and cockpit UI receipts.
 */

export type IngestNoticeCode =
  | 'pdf_image_pages'
  | 'pdf_page_order_approx'
  | 'pptx_embedded_images'
  | 'pptx_hidden_slides'
  | 'docx_embedded_images'
  | 'xlsx_uncached_formulas'
  | 'xlsx_hidden_sheets'
  | 'spreadsheet_truncated'
  | 'raw_only_spreadsheet'
  | 'scanned_pdf'
  | 'bp_assembled_truncated'

/**
 * Notice codes that require honest `partial` or `missing` disclosure in
 * `BASIS.md ## Coverage` when `input/materials/manifest.json` is present.
 */
export const GATING_INGEST_NOTICES: readonly IngestNoticeCode[] = [
  'pdf_image_pages',
  'pptx_embedded_images',
  'docx_embedded_images',
  'xlsx_uncached_formulas',
  'spreadsheet_truncated',
  'raw_only_spreadsheet',
  'scanned_pdf',
  'bp_assembled_truncated',
]

const GATING_NOTICE_SET = new Set<string>(GATING_INGEST_NOTICES)

/** Structured extraction readability signals attached to one ingested file. */
export interface IngestFileSignals {
  readonly chartCount?: number | undefined
  readonly imageCount?: number | undefined
  readonly imageSlides?: readonly number[] | undefined
  readonly hiddenSlideCount?: number | undefined
  readonly imageOnlyPages?: readonly number[] | undefined
  readonly pageOrderApprox?: boolean | undefined
  readonly uncachedFormulaCount?: number | undefined
  readonly hiddenSheetCount?: number | undefined
}

/** Uniform extractor output shared across pure-Node document format extractors. */
export interface FormatExtractorOutput {
  readonly markdown: string
  readonly signals?: IngestFileSignals | undefined
}

/** Public per-file metadata persisted in `manifest.json` (never embeds extracted body). */
export interface IngestFileRecord {
  readonly relPath: string
  readonly format?: string | undefined
  readonly status: string
  readonly reason?: string | undefined
  readonly bytes?: number | undefined
  readonly sha256?: string | undefined
  readonly rawRel?: string | undefined
  readonly extractedRel?: string | undefined
  readonly pageCount?: number | undefined
  readonly charCount?: number | undefined
  readonly slideCount?: number | undefined
  readonly sheetCount?: number | undefined
  readonly truncated?: boolean | undefined
  readonly rawOnly?: boolean | undefined
  readonly signals?: IngestFileSignals | undefined
  readonly notices?: readonly IngestNoticeCode[] | undefined
}

/** Top-level counts summarizing one `bsim ingest` staging result. */
export interface IngestSummary {
  readonly total: number
  readonly converted: number
  readonly rawOnly: number
  readonly scannedPdf: number
  readonly skipped: number
}

/** Manifest shape written to `<inbox>/manifest.json` and frozen under `input/materials/`. */
export interface IngestManifest {
  readonly schema: 1
  readonly inboxId: string
  readonly mode: 'file' | 'directory'
  readonly sourceName: string
  readonly createdAt: string
  readonly summary: IngestSummary
  readonly warnings: readonly string[]
  readonly files: readonly IngestFileRecord[]
  readonly bpTruncated?: boolean | undefined
  readonly omittedFromBp?: readonly string[] | undefined
}

/** Return payload of `ingestToInbox` and `/bizsim/intake/import`. */
export interface IngestResult {
  readonly inboxId: string
  readonly inboxRel: string
  readonly manifestRel: string
  readonly bpRel: string
  readonly mode: 'file' | 'directory'
  readonly sourceName: string
  readonly summary: IngestSummary
  readonly warnings: string[]
  readonly files: IngestFileRecord[]
  readonly bpTruncated?: boolean | undefined
  readonly omittedFromBp?: readonly string[] | undefined
}

/** One blind-spot or BP-omitted file that requires `BASIS.md ## Coverage` disclosure. */
export interface IngestCoverageGap {
  readonly relPath: string
  readonly notices: readonly IngestNoticeCode[]
}

/** Normalized readability bucket surfaced across projections, studio sources, and intake UI. */
export type MaterialReadabilityLevel = 'full' | 'partial' | 'unreadable'

/**
 * Bounded read-only material receipt exposed by `RunProjection.materials`.
 * Deliberately omits `rawRel` because `bsim init --inbox` does not copy `raw/` into the case.
 */
export interface ProjectionMaterialFileReceipt {
  readonly relPath: string
  readonly extractedRel?: string | undefined
  readonly format?: string | undefined
  readonly status: string
  readonly readability: MaterialReadabilityLevel
  readonly notices: readonly IngestNoticeCode[]
  readonly signals?: IngestFileSignals | undefined
}

/** Summary of `input/materials/manifest.json` attached to `RunProjection`. */
export interface ProjectionMaterialsReadability {
  readonly total: number
  readonly full: number
  readonly partial: number
  readonly rawOnly: number
  readonly scannedPdf: number
  readonly skipped: number
  readonly bpTruncated: boolean
  readonly omittedFromBp: readonly string[]
  readonly truncated: boolean
  readonly files: readonly ProjectionMaterialFileReceipt[]
}

/**
 * Strip empty/zero fields from a readability signals bag so clean documents stay compact.
 * @param signals - Raw signals collected by a format extractor.
 * @returns Compact signals object, or `undefined` when nothing notable was detected.
 */
export function compactIngestSignals(signals: IngestFileSignals | undefined): IngestFileSignals | undefined {
  if (!signals) return undefined
  const out: {
    chartCount?: number
    imageCount?: number
    imageSlides?: number[]
    hiddenSlideCount?: number
    imageOnlyPages?: number[]
    pageOrderApprox?: boolean
    uncachedFormulaCount?: number
    hiddenSheetCount?: number
  } = {}
  if (typeof signals.chartCount === 'number' && signals.chartCount > 0) out.chartCount = signals.chartCount
  if (typeof signals.imageCount === 'number' && signals.imageCount > 0) out.imageCount = signals.imageCount
  if (signals.imageSlides && signals.imageSlides.length > 0) out.imageSlides = [...signals.imageSlides]
  if (typeof signals.hiddenSlideCount === 'number' && signals.hiddenSlideCount > 0) out.hiddenSlideCount = signals.hiddenSlideCount
  if (signals.imageOnlyPages && signals.imageOnlyPages.length > 0) out.imageOnlyPages = [...signals.imageOnlyPages]
  if (signals.pageOrderApprox === true) out.pageOrderApprox = true
  if (typeof signals.uncachedFormulaCount === 'number' && signals.uncachedFormulaCount > 0) {
    out.uncachedFormulaCount = signals.uncachedFormulaCount
  }
  if (typeof signals.hiddenSheetCount === 'number' && signals.hiddenSheetCount > 0) {
    out.hiddenSheetCount = signals.hiddenSheetCount
  }
  return Object.keys(out).length > 0 ? out : undefined
}

/**
 * Derive stable machine-readable notice codes from one ingested file record.
 * @param file - File metadata produced by `bsim ingest` or loaded from `manifest.json`.
 * @returns Deduplicated ordered list of notice codes.
 */
export function deriveIngestFileNotices(file: IngestFileRecord): IngestNoticeCode[] {
  const notices: IngestNoticeCode[] = []
  const push = (code: IngestNoticeCode): void => {
    if (!notices.includes(code)) notices.push(code)
  }
  const fmt = (file.format ?? '').toLowerCase()
  const sig = file.signals
  if (file.status === 'scanned_pdf') push('scanned_pdf')
  if (file.status === 'raw_only' || file.rawOnly === true) push('raw_only_spreadsheet')
  if (file.truncated === true) push('spreadsheet_truncated')
  if (sig?.imageOnlyPages && sig.imageOnlyPages.length > 0) push('pdf_image_pages')
  if (sig?.pageOrderApprox === true) push('pdf_page_order_approx')
  if (sig?.imageCount && sig.imageCount > 0) {
    if (fmt === 'pptx') push('pptx_embedded_images')
    else if (fmt === 'docx') push('docx_embedded_images')
  }
  if (sig?.hiddenSlideCount && sig.hiddenSlideCount > 0) push('pptx_hidden_slides')
  if (sig?.uncachedFormulaCount && sig.uncachedFormulaCount > 0) push('xlsx_uncached_formulas')
  if (sig?.hiddenSheetCount && sig.hiddenSheetCount > 0) push('xlsx_hidden_sheets')
  return notices
}

/**
 * Test whether one notice code forces `BASIS.md ## Coverage` disclosure.
 * @param code - Notice code to test.
 * @returns True when the code represents a readability blind spot or truncation.
 */
export function isGatingIngestNotice(code: string): boolean {
  return GATING_NOTICE_SET.has(code)
}

/**
 * Test whether an ingested file carries any blind spot requiring `## Coverage` disclosure.
 * @param file - File metadata row from `manifest.json`.
 * @returns True when at least one gating notice applies.
 */
export function ingestFileRequiresCoverageDisclosure(file: IngestFileRecord): boolean {
  const declared: readonly string[] = file.notices ?? []
  const derived: readonly string[] = deriveIngestFileNotices(file)
  return [...declared, ...derived].some(code => isGatingIngestNotice(code))
}

function asSignalRecord(raw: unknown): IngestFileSignals | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const obj = raw as Record<string, unknown>
  const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
  const numList = (v: unknown): number[] | undefined => (
    Array.isArray(v) ? v.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0) : undefined
  )
  return compactIngestSignals({
    chartCount: num(obj.chartCount),
    imageCount: num(obj.imageCount),
    imageSlides: numList(obj.imageSlides),
    hiddenSlideCount: num(obj.hiddenSlideCount),
    imageOnlyPages: numList(obj.imageOnlyPages),
    pageOrderApprox: obj.pageOrderApprox === true ? true : undefined,
    uncachedFormulaCount: num(obj.uncachedFormulaCount),
    hiddenSheetCount: num(obj.hiddenSheetCount),
  })
}

function asStringList(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string' && v.trim() !== '') : []
}

const SIGNAL_COUNT_KEYS = [
  'chartCount',
  'imageCount',
  'hiddenSlideCount',
  'uncachedFormulaCount',
  'hiddenSheetCount',
] as const

const SIGNAL_PAGE_LIST_KEYS = ['imageOnlyPages', 'imageSlides'] as const

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validateSignalShape(raw: unknown, prefix: string, errors: string[]): void {
  if (!isPlainRecord(raw)) {
    errors.push(`${prefix} must be an object`)
    return
  }
  for (const key of SIGNAL_PAGE_LIST_KEYS) {
    const val = raw[key]
    if (val === undefined) continue
    if (!Array.isArray(val) || val.some(n => typeof n !== 'number' || !Number.isInteger(n) || n <= 0)) {
      errors.push(`${prefix}.${key} must be an array of positive integers`)
    }
  }
  for (const key of SIGNAL_COUNT_KEYS) {
    const val = raw[key]
    if (val === undefined) continue
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0) {
      errors.push(`${prefix}.${key} must be a non-negative number`)
    }
  }
  if (raw.pageOrderApprox !== undefined && typeof raw.pageOrderApprox !== 'boolean') {
    errors.push(`${prefix}.pageOrderApprox must be a boolean`)
  }
}

/**
 * Validate optional structural subfields on a parsed `input/materials/manifest.json`
 * object so malformed `files`, `signals`, `notices`, `omittedFromBp`, or `bpTruncated`
 * values fail closed instead of being silently treated as empty.
 * @param manifest - Parsed JSON object from `input/materials/manifest.json`.
 * @returns List of human-readable schema errors (empty when valid).
 */
export function validateIngestManifestShape(manifest: Readonly<Record<string, unknown>>): string[] {
  const errors: string[] = []
  if (manifest.schema !== undefined && manifest.schema !== 1) {
    errors.push('schema must be 1')
  }
  if (manifest.files !== undefined) {
    if (!Array.isArray(manifest.files)) {
      errors.push('files must be an array')
    } else {
      for (const [idx, entry] of manifest.files.entries()) {
        const prefix = `files[${idx}]`
        if (!isPlainRecord(entry)) {
          errors.push(`${prefix} must be an object`)
          continue
        }
        if (typeof entry.relPath !== 'string' || entry.relPath.trim() === '') {
          errors.push(`${prefix}.relPath must be a non-empty string`)
        }
        if (entry.notices !== undefined && (!Array.isArray(entry.notices) || entry.notices.some(v => typeof v !== 'string'))) {
          errors.push(`${prefix}.notices must be an array of strings`)
        }
        if (entry.signals !== undefined) {
          validateSignalShape(entry.signals, `${prefix}.signals`, errors)
        }
      }
    }
  }
  if (manifest.omittedFromBp !== undefined) {
    if (!Array.isArray(manifest.omittedFromBp) || manifest.omittedFromBp.some(v => typeof v !== 'string' || v.trim() === '')) {
      errors.push('omittedFromBp must be an array of non-empty strings')
    }
  }
  if (manifest.bpTruncated !== undefined && typeof manifest.bpTruncated !== 'boolean') {
    errors.push('bpTruncated must be a boolean')
  }
  return errors
}

function toIngestFileRecord(entry: Record<string, unknown>, relPath: string): IngestFileRecord {
  return {
    relPath,
    format: typeof entry.format === 'string' ? entry.format : undefined,
    status: typeof entry.status === 'string' ? entry.status : '',
    truncated: entry.truncated === true ? true : undefined,
    rawOnly: entry.rawOnly === true ? true : undefined,
    signals: asSignalRecord(entry.signals),
    notices: asStringList(entry.notices) as IngestNoticeCode[],
  }
}

/**
 * Collect every file in a parsed `manifest.json` object that requires honest
 * `BASIS.md ## Coverage` disclosure (`partial` or `missing`).
 * @param manifest - Parsed JSON object from `input/materials/manifest.json`.
 * @returns Ordered list of files and the gating notice codes attached to each.
 */
export function summarizeManifestCoverageGaps(manifest: Readonly<Record<string, unknown>>): IngestCoverageGap[] {
  const byFile = new Map<string, Set<IngestNoticeCode>>()
  const add = (relPath: string, code: IngestNoticeCode): void => {
    const clean = relPath.trim()
    if (!clean) return
    let set = byFile.get(clean)
    if (!set) {
      set = new Set<IngestNoticeCode>()
      byFile.set(clean, set)
    }
    set.add(code)
  }

  const files = Array.isArray(manifest.files) ? manifest.files : []
  for (const entry of files) {
    if (!isPlainRecord(entry)) continue
    const relPath = typeof entry.relPath === 'string' ? entry.relPath : ''
    if (!relPath) continue
    const record = toIngestFileRecord(entry, relPath)
    for (const code of [...(record.notices ?? []), ...deriveIngestFileNotices(record)]) {
      if (isGatingIngestNotice(code)) add(relPath, code)
    }
  }

  for (const omitted of asStringList(manifest.omittedFromBp)) {
    add(omitted, 'bp_assembled_truncated')
  }

  if (manifest.bpTruncated === true) {
    const hasBpTruncatedGap = [...byFile.values()].some(set => set.has('bp_assembled_truncated'))
    if (!hasBpTruncatedGap) add('BP.md', 'bp_assembled_truncated')
  }

  return [...byFile.entries()].map(([relPath, notices]) => ({
    relPath,
    notices: [...notices],
  }))
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function posixBasename(relPath: string): string {
  const idx = relPath.lastIndexOf('/')
  return idx >= 0 ? relPath.slice(idx + 1) : relPath
}

/**
 * Check whether one `BASIS.md ## Coverage` `item` cell names an ingested file
 * by its exact normalized `relPath` or exact basename on a token boundary
 * (so `a.pdf` never falsely matches `extra.pdf`).
 * @param coverageItem - Raw `item` cell text from `BASIS.md ## Coverage`.
 * @param relPath - File `relPath` recorded in `manifest.json`.
 * @returns True when the cell unambiguously references the file.
 */
export function coverageItemMatchesFile(coverageItem: string, relPath: string): boolean {
  const hay = coverageItem.replaceAll('`', '').replaceAll('\\', '/').trim().toLowerCase()
  const normRel = relPath.replaceAll('\\', '/').trim().toLowerCase()
  if (!hay || !normRel) return false
  const base = posixBasename(normRel)
  const candidates = base && base !== normRel ? [normRel, base] : [normRel]
  // Disallow word/path-segment characters directly adjacent to a matched token.
  for (const needle of candidates) {
    const pattern = new RegExp(`(^|[\\s(\\[\\]{}<>:,;"'，、；：（）【】])${escapeRegExp(needle)}($|[\\s(\\[\\]{}<>:,;"'，、；：（）【】])`)
    if (pattern.test(hay)) return true
  }
  return false
}

function collectNormalizedNotices(file: IngestFileRecord): IngestNoticeCode[] {
  const notices: IngestNoticeCode[] = []
  const push = (code: IngestNoticeCode): void => {
    if (!notices.includes(code)) notices.push(code)
  }
  for (const code of file.notices ?? []) push(code)
  for (const code of deriveIngestFileNotices(file)) push(code)
  return notices
}

/**
 * Classify one ingested file record into the unified readability bucket shown
 * across `RunProjection.materials`, `StudioSourceItem`, and Quickstart receipts.
 * @param file - File metadata produced by `bsim ingest` or parsed from `manifest.json`.
 * @returns `'unreadable'`, `'partial'`, or `'full'`.
 */
export function classifyIngestFileReadability(file: IngestFileRecord): MaterialReadabilityLevel {
  if (
    file.status === 'scanned_pdf'
    || file.status === 'raw_only'
    || file.rawOnly === true
    || file.status === 'skipped'
  ) {
    return 'unreadable'
  }
  return collectNormalizedNotices(file).some(code => isGatingIngestNotice(code)) ? 'partial' : 'full'
}

function toProjectionFileReceipt(
  entry: Record<string, unknown>,
  omittedSet: ReadonlySet<string>,
): ProjectionMaterialFileReceipt | null {
  const relPath = typeof entry.relPath === 'string' ? entry.relPath.trim() : ''
  if (!relPath) return null
  const record = toIngestFileRecord(entry, relPath)
  const notices = collectNormalizedNotices(record)
  if (omittedSet.has(relPath) && !notices.includes('bp_assembled_truncated')) {
    notices.push('bp_assembled_truncated')
  }
  const readability = classifyIngestFileReadability({ ...record, notices })
  return {
    relPath,
    ...(typeof entry.extractedRel === 'string' && entry.extractedRel.trim() ? { extractedRel: entry.extractedRel.trim() } : {}),
    ...(record.format ? { format: record.format } : {}),
    status: record.status,
    readability,
    notices,
    ...(record.signals ? { signals: record.signals } : {}),
  }
}

/**
 * Project a validated `input/materials/manifest.json` object into a bounded
 * read-only receipt without exposing `rawRel` (which is not copied into cases).
 * @param manifest - Parsed JSON object that passed `validateIngestManifestShape`.
 * @param maxFiles - Maximum number of file receipt rows retained in the projection.
 * @returns Bounded `ProjectionMaterialsReadability` summary.
 */
export function buildMaterialsReadability(
  manifest: Readonly<Record<string, unknown>>,
  maxFiles = 40,
): ProjectionMaterialsReadability {
  const omittedFromBp = asStringList(manifest.omittedFromBp).map(s => s.trim())
  const omittedSet = new Set(omittedFromBp)
  const rawFiles = Array.isArray(manifest.files) ? manifest.files : []
  const rows: ProjectionMaterialFileReceipt[] = []
  const seen = new Set<string>()
  for (const entry of rawFiles) {
    if (!isPlainRecord(entry)) continue
    const receipt = toProjectionFileReceipt(entry, omittedSet)
    if (!receipt) continue
    rows.push(receipt)
    seen.add(receipt.relPath)
  }
  const total = rows.length
  for (const omitted of omittedFromBp) {
    if (seen.has(omitted)) continue
    rows.push({
      relPath: omitted,
      status: 'converted',
      readability: 'partial',
      notices: ['bp_assembled_truncated'],
    })
    seen.add(omitted)
  }
  const bpTruncated = manifest.bpTruncated === true
  if (bpTruncated && !rows.some(r => r.notices.includes('bp_assembled_truncated'))) {
    rows.push({
      relPath: 'BP.md',
      status: 'converted',
      readability: 'partial',
      notices: ['bp_assembled_truncated'],
    })
  }
  let full = 0
  let partial = 0
  let rawOnly = 0
  let scannedPdf = 0
  let skipped = 0
  for (const row of rows) {
    if (row.readability === 'full') full += 1
    else if (row.readability === 'partial') partial += 1
    if (row.status === 'raw_only' || row.notices.includes('raw_only_spreadsheet')) rawOnly += 1
    else if (row.status === 'scanned_pdf' || row.notices.includes('scanned_pdf')) scannedPdf += 1
    else if (row.status === 'skipped') skipped += 1
  }
  return {
    total,
    full,
    partial,
    rawOnly,
    scannedPdf,
    skipped,
    bpTruncated,
    omittedFromBp,
    truncated: rows.length > maxFiles,
    files: rows.slice(0, maxFiles),
  }
}
