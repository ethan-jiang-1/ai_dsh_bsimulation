/**
 * Layer-0 clean executive-brief export helpers for client copy actions.
 * Reuses `src/shared/executive-brief-export.ts` as the single renderer core.
 */

import {
  renderExecutiveBriefExport,
  resolveExportMode,
  sanitizeExportProse,
  type ExecutiveBriefExportMode,
  type ExportLanguage,
  type ExportPanelVerdict,
} from '../../shared/executive-brief-export.ts'
import { reportClientWarn } from './diagnostics.ts'
import { normalizeEvidenceCounts } from './trust-proof.ts'
import type { ProjectionData, StudioData, StudioVerdictRow } from './types.ts'

/** Normalized result returned by {@link fetchCleanOnePager} and {@link fetchRawAuditDraft}. */
export interface CleanExportResult {
  readonly status: 'ok' | 'empty' | 'failed'
  readonly text: string | null
  readonly source: 'server_clean' | 'client_rendered' | 'raw_sanitized' | 'raw' | 'none'
  readonly degraded?: boolean | undefined
  readonly fallbackReason?: string | undefined
}

/** Options for {@link renderCleanBriefFromCache}. */
export interface CachedCleanExportOptions {
  readonly studio?: StudioData | null | undefined
  readonly verdicts?: readonly StudioVerdictRow[] | null | undefined
  readonly language?: ExportLanguage | undefined
  readonly mode?: ExecutiveBriefExportMode | undefined
}

/** Options for {@link fetchCleanOnePager}. */
export interface FetchCleanExportOptions extends CachedCleanExportOptions {
  readonly cachedProjection?: ProjectionData | null | undefined
}

const FOOTER_HEADINGS = ['## \u6838\u9a8c\u8bf4\u660e', '## Verification summary'] as const
const BLOCK_COMMENT_RE = /<!--[\s\S]*?-->/g

function footerHeadingIndex(text: string): number {
  let offset = 0
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (FOOTER_HEADINGS.some(heading => trimmed === heading)) return offset
    offset += line.length + 1
  }
  return -1
}

function mapPanelVerdicts(verdicts?: readonly StudioVerdictRow[] | null): ExportPanelVerdict[] | undefined {
  if (!verdicts || verdicts.length === 0) return undefined
  return verdicts.map(row => ({
    lens: row.lens ?? '',
    verdict: row.verdict ?? '',
    confidence: row.confidence ?? null,
    dissentNote: row.dissent_note ?? null,
  }))
}

function buildAppendix(projection: ProjectionData | null | undefined, options: CachedCleanExportOptions) {
  const counts = normalizeEvidenceCounts(options.studio?.basis?.counts ?? projection?.reliability?.evidence)
  const panelVerdicts = mapPanelVerdicts(options.verdicts ?? options.studio?.verdicts)
  const panelSeats = projection?.reliability?.panel?.state === 'ok'
    ? (projection.reliability.panel.seats ?? null)
    : (panelVerdicts ? panelVerdicts.length : null)
  return {
    basis: counts.total > 0 ? counts : null,
    sources: projection?.provenance?.sources ?? null,
    panelVerdicts: panelVerdicts ?? null,
    panelSeats,
  }
}

function buildVerificationFooterLines(
  language: ExportLanguage,
  projection?: ProjectionData | null,
  options: CachedCleanExportOptions = {},
): string {
  const rendered = renderExecutiveBriefExport({
    language,
    mode: 'one_pager',
    schemaVersion: projection?.run?.schema ?? null,
    runType: projection?.run?.type ?? null,
    hasDeterministicCalc: projection?.has_deterministic_calc ?? null,
    brief: projection?.brief ? { instrument: projection.brief.instrument } : {},
    appendix: buildAppendix(projection, options),
  }).markdown
  const idx = footerHeadingIndex(rendered)
  return idx >= 0 ? rendered.slice(idx).trim() : ''
}

function sanitizeLinePreservingIndent(line: string, language: ExportLanguage): string {
  const indentMatch = /^(\s*)/.exec(line)
  const indent = indentMatch?.[1] ?? ''
  const cleaned = sanitizeExportProse(line.slice(indent.length), language)
  if (!cleaned || /^[-*]\s*$/.test(cleaned.trim())) return ''
  return `${indent}${cleaned}`
}

/**
 * Sanitize raw `FINAL.md` or fallback markdown line-by-line so copied text
 * contains zero HTML comments, zero 64-hex digests, and zero unambiguous
 * snake_case enums while retaining the 4-item honest verification footer.
 */
export function sanitizeCleanExportMarkdown(
  rawText: string,
  language: ExportLanguage,
  projection?: ProjectionData | null,
  options: CachedCleanExportOptions = {},
): string {
  const withoutComments = rawText.replace(BLOCK_COMMENT_RE, '')
  const lines = withoutComments
    .split(/\r?\n/)
    .map(line => sanitizeLinePreservingIndent(line, language))
  const body = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
  if (!body) return ''
  if (footerHeadingIndex(body) >= 0) return body
  const footer = buildVerificationFooterLines(language, projection, options)
  return footer ? `${body}\n\n---\n\n${footer}` : body
}

/**
 * Render a clean executive export directly from a cached `ProjectionData`
 * (and optional `StudioData`) using the shared pure renderer.
 */
export function renderCleanBriefFromCache(
  projection: ProjectionData | null | undefined,
  options: CachedCleanExportOptions = {},
): string | null {
  if (!projection) return null
  const schemaVersion = typeof projection.run?.schema === 'number' ? projection.run.schema : null
  const isLegacy = Boolean(projection.legacy) || (schemaVersion !== null && schemaVersion < 9)
  if (!projection.brief?.call && !isLegacy) return null
  const language: ExportLanguage = options.language === 'en' ? 'en' : 'zh'
  const mode = options.mode ?? resolveExportMode(options.studio?.posture?.output)
  const briefRecord = projection.brief ? (projection.brief as Readonly<Record<string, unknown>>) : null
  const result = renderExecutiveBriefExport({
    language,
    mode,
    postureOutput: options.studio?.posture?.output ?? null,
    runId: projection.run?.id ?? null,
    runType: projection.run?.type ?? null,
    schemaVersion,
    asOf: projection.run?.as_of ?? null,
    question: projection.run?.question ?? null,
    finalPath: projection.final?.path ?? null,
    brief: briefRecord,
    appendix: buildAppendix(projection, options),
    hasDeterministicCalc: projection.has_deterministic_calc ?? null,
    includeAuditProvenance: false,
  })
  return result.markdown.trim() || null
}

function parseFinalJson(raw: string): Record<string, unknown> | null {
  try {
    const val: unknown = JSON.parse(raw)
    if (!val || typeof val !== 'object' || Array.isArray(val)) return null
    return val as Record<string, unknown>
  } catch (err: unknown) {
    if (err instanceof SyntaxError) return null
    reportClientWarn('final json parse', err)
    return null
  }
}

type ExtractedBody =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'error' }
  | { readonly kind: 'empty' }

function extractBodyText(raw: string): ExtractedBody {
  const trimmed = raw.trim()
  if (!trimmed) return { kind: 'empty' }
  const obj = trimmed.startsWith('{') ? parseFinalJson(raw) : null
  if (obj) {
    if (obj.error || obj.code) return { kind: 'error' }
    for (const key of ['content', 'markdown', 'text'] as const) {
      const candidate = obj[key]
      if (typeof candidate === 'string') {
        return candidate.trim() ? { kind: 'text', text: candidate } : { kind: 'empty' }
      }
    }
  }
  return { kind: 'text', text: raw }
}

function cachedFallback(
  projection: ProjectionData | null | undefined,
  options: CachedCleanExportOptions,
): CleanExportResult {
  const rendered = renderCleanBriefFromCache(projection, options)
  return rendered
    ? { status: 'ok', text: rendered, source: 'client_rendered', degraded: true, fallbackReason: 'cache' }
    : { status: 'empty', text: null, source: 'none' }
}

function readHeader(response: Response, name: string): string | null {
  return response.headers.get(name)
}

function resolveCleanPayload(
  rawText: string,
  response: Response,
  language: ExportLanguage,
  options: FetchCleanExportOptions,
): CleanExportResult {
  const parsed = extractBodyText(rawText)
  if (parsed.kind === 'error') return { status: 'failed', text: null, source: 'none' }
  if (parsed.kind === 'empty') return cachedFallback(options.cachedProjection, options)
  const exportFormat = readHeader(response, 'X-BizSim-Export-Format')
  const fallbackReason = readHeader(response, 'X-BizSim-Export-Fallback') ?? undefined
  const degraded = readHeader(response, 'X-BizSim-Export-Degraded') === 'true'
  if (exportFormat === 'clean') {
    const cleaned = sanitizeCleanExportMarkdown(parsed.text, language, options.cachedProjection, options)
    return cleaned
      ? { status: 'ok', text: cleaned, source: 'server_clean', degraded }
      : cachedFallback(options.cachedProjection, options)
  }
  if (fallbackReason !== 'schema-legacy' && fallbackReason !== 'not-ready') {
    const fromCache = renderCleanBriefFromCache(options.cachedProjection, options)
    if (fromCache) {
      return { status: 'ok', text: fromCache, source: 'client_rendered', degraded: true, fallbackReason }
    }
  }
  const sanitized = sanitizeCleanExportMarkdown(parsed.text, language, options.cachedProjection, options)
  return sanitized
    ? { status: 'ok', text: sanitized, source: 'raw_sanitized', degraded: true, fallbackReason }
    : cachedFallback(options.cachedProjection, options)
}

/**
 * Fetch the clean executive one-pager via `GET bizsim/final?run=...&format=clean`.
 * Gracefully falls back on 404, cold cache, `schema < 9`, or `not_ready` without
 * ever emitting HTML comments, 64-hex digests, or raw English enums.
 * HTTP 4xx (except 404) / 5xx and error JSON payloads surface `status: 'failed'`.
 */
export function fetchCleanOnePager(runRoot: string, options: FetchCleanExportOptions = {}): Promise<CleanExportResult> {
  const language: ExportLanguage = options.language === 'en' ? 'en' : 'zh'
  if (typeof fetch !== 'function') return Promise.resolve(cachedFallback(options.cachedProjection, options))
  const mode = options.mode ?? (options.studio?.posture?.output ? resolveExportMode(options.studio.posture.output) : undefined)
  const modeQuery = mode ? `&mode=${encodeURIComponent(mode)}` : ''
  const url = `bizsim/final?run=${encodeURIComponent(runRoot)}&format=clean${modeQuery}`
  return fetch(url, { cache: 'no-store' })
    .then(async (response) => {
      if (response.status === 404) return cachedFallback(options.cachedProjection, options)
      if (!response.ok) return { status: 'failed' as const, text: null, source: 'none' as const }
      const raw = await response.text()
      return resolveCleanPayload(raw, response, language, options)
    })
    .catch((err: unknown) => {
      reportClientWarn('final clean read failed', err)
      return { status: 'failed' as const, text: null, source: 'none' as const }
    })
}

/** Fetch the exact unmodified `deliverables/FINAL.md` audit draft for secondary copy. */
export function fetchRawAuditDraft(runRoot: string): Promise<CleanExportResult> {
  if (typeof fetch !== 'function') return Promise.resolve({ status: 'empty', text: null, source: 'none' })
  return fetch(`bizsim/final?run=${encodeURIComponent(runRoot)}`, { cache: 'no-store' })
    .then(async (response) => {
      if (response.status === 404) return { status: 'empty' as const, text: null, source: 'none' as const }
      if (!response.ok) return { status: 'failed' as const, text: null, source: 'none' as const }
      const parsed = extractBodyText(await response.text())
      if (parsed.kind === 'error') return { status: 'failed' as const, text: null, source: 'none' as const }
      if (parsed.kind === 'empty') return { status: 'empty' as const, text: null, source: 'none' as const }
      return { status: 'ok' as const, text: parsed.text, source: 'raw' as const }
    })
    .catch((err: unknown) => {
      reportClientWarn('final raw read failed', err)
      return { status: 'failed' as const, text: null, source: 'none' as const }
    })
}
