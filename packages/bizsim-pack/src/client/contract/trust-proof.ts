/**
 * Layer-0 pure trust-proof, provenance, effect parsing, and bilingual label helpers.
 * Zero DOM or Node imports; shared across Decision Desk, charts, and tests.
 */

import { tr } from './style.ts'
import {
  asList,
  type ProjectionData,
  type SensitivityRow,
  type StudioBasisItem,
  type StudioData,
  type TagTone,
  type Translator,
} from './types.ts'

/** Canonical status tone for each of the four Decision Desk trust proofs. */
export type TrustProofStatus = 'verified' | 'partial' | 'missing' | 'neutral'

/** Identifier for each real gate-backed trust proof item. */
export type TrustProofId = 'calc' | 'evidence' | 'panel_pev' | 'ledger'

/** One structured proof entry returned by {@link deriveTrustProof}. */
export interface TrustProofItem {
  readonly id: TrustProofId
  readonly status: TrustProofStatus
  readonly labelKey: string
  readonly statusKey: string
  readonly summaryKey: string
  readonly summaryParams?: Readonly<Record<string, string | number>> | undefined
  readonly detailKey: string
  readonly detailParams?: Readonly<Record<string, string | number>> | undefined
}

/** Combined four-proof trust summary for one case projection. */
export interface TrustProofSummary {
  readonly isSpecimenOffline: boolean
  readonly items: readonly TrustProofItem[]
}

/** Consistent numeric provenance class rendered across Decision Desk metrics. */
export type NumberProvenanceKind = 'recomputed' | 'conditional' | 'bp_reported' | 'qualitative'

const EFFECT_MULTIPLIERS: Readonly<Record<string, number>> = {
  k: 1e3,
  m: 1e6,
  b: 1e9,
  '\u4e07': 1e4,
  '\u4ebf': 1e8,
}

const EFFECT_PATTERN = new RegExp(
  [
    '^([+\\-\\u00b1]?)\\s*(?:[$€£¥]|EUR|USD|CNY|RMB)?\\s*(\\d+(?:\\.\\d+)?)\\s*',
    '(?:(k|m|b|\\u4e07|\\u4ebf)(?=$|[\\s/$€£¥%\\u5143\\u4eba])(?:\\u5143|\\u4eba\\u6c11\\u5e01)?\\s*)?',
    '(?:(?:%|pp|bp|x|×|EUR|USD|CNY|RMB|\\u4eba\\u6c11\\u5e01|\\u5143)\\s*)?',
    '(?:(?:\\/|\\u6bcf)?\\s*(?:months?|mo|days?|yrs?|years?|\\u4e2a?\\u6708|\\u5e74|\\u5929|\\u65e5))?$',
  ].join(''),
  'i',
)

/** Parse a scalar sensitivity effect string or number; returns `null` for prose. */
export function parseEffect(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  const normalized = trimmed.replace(/(\d),(?=\d{3}(?:\b|[^\d]))/g, '$1')
  const match = normalized.match(EFFECT_PATTERN)
  if (!match) return null
  const sign = match[1] === '-' ? '-' : ''
  const mult = match[3] ? (EFFECT_MULTIPLIERS[match[3].toLowerCase()] ?? 1) : 1
  const num = Number(`${sign}${match[2] ?? ''}`) * mult
  return Number.isFinite(num) ? num : null
}

function hasRunSessionId(projection?: ProjectionData | null): boolean {
  if (!projection) return false
  if (projection.session === 'linked') return true
  const run = projection.run
  if (run && 'session_id' in run && typeof run.session_id === 'string' && run.session_id.trim() !== '') {
    return true
  }
  return false
}

/**
 * Return `true` for bundled read-only specimens without a live session
 * (for example `bp-chain-expansion`).
 */
export function isSpecimenOfflineProjection(projection?: ProjectionData | null): boolean {
  return Boolean(projection?.specimen?.readonly) && !hasRunSessionId(projection)
}

/** Map a trust proof status to a calm host `Tag` tone (never warn/danger for neutral). */
export function trustProofTone(status: TrustProofStatus): TagTone {
  if (status === 'verified') return 'success'
  if (status === 'partial') return 'warn'
  return 'neutral'
}

function statusKeyOf(status: TrustProofStatus): string {
  if (status === 'verified') return 'trustProof.status.verified'
  if (status === 'partial') return 'trustProof.status.partial'
  if (status === 'missing') return 'trustProof.status.missing'
  return 'trustProof.status.neutral'
}

function deriveCalcProof(projection?: ProjectionData | null, studio?: StudioData | null): TrustProofItem {
  const derivedCount = asList(studio?.model?.derived).length
  const hasCalc = projection?.has_deterministic_calc === true || derivedCount > 0
  if (hasCalc) {
    return {
      id: 'calc',
      status: 'verified',
      labelKey: 'trustProof.calc.label',
      statusKey: statusKeyOf('verified'),
      summaryKey: derivedCount > 0 ? 'trustProof.calc.verifiedCount' : 'trustProof.calc.verified',
      summaryParams: derivedCount > 0 ? { count: derivedCount } : undefined,
      detailKey: derivedCount > 0 ? 'trustProof.calc.detailCount' : 'trustProof.calc.detail',
      detailParams: derivedCount > 0 ? { count: derivedCount } : undefined,
    }
  }
  if (projection?.has_deterministic_calc === false) {
    return {
      id: 'calc',
      status: 'neutral',
      labelKey: 'trustProof.calc.label',
      statusKey: 'trustProof.status.qualitative',
      summaryKey: 'trustProof.calc.qualitative',
      detailKey: 'trustProof.calc.qualitativeDetail',
    }
  }
  return {
    id: 'calc',
    status: 'missing',
    labelKey: 'trustProof.calc.label',
    statusKey: statusKeyOf('missing'),
    summaryKey: 'trustProof.calc.missing',
    detailKey: 'trustProof.calc.missingDetail',
  }
}

/** Normalized basis-evidence counts derived from projection or studio DTOs. */
export interface NormalizedEvidenceCounts {
  readonly total: number
  readonly usable: number
  readonly conditional: number
  readonly missing: number
  readonly conflicting: number
}

/** Normalize raw evidence coverage counts, deriving `conflicting` when omitted. */
export function normalizeEvidenceCounts(
  ev?: {
    readonly total?: number | undefined
    readonly usable?: number | undefined
    readonly conditional?: number | undefined
    readonly missing?: number | undefined
    readonly conflicting?: number | undefined
  } | null,
): NormalizedEvidenceCounts {
  const total = Number(ev?.total) || 0
  const usable = Number(ev?.usable) || 0
  const conditional = Number(ev?.conditional) || 0
  const missing = Number(ev?.missing) || 0
  const conflicting = ev?.conflicting !== undefined
    ? Math.max(0, ev.conflicting || 0)
    : Math.max(0, total - usable - conditional - missing)
  return { total, usable, conditional, missing, conflicting }
}

function deriveEvidenceProof(projection?: ProjectionData | null, studio?: StudioData | null): TrustProofItem {
  const ev = studio?.basis?.counts && (studio.basis.counts.total ?? 0) > 0
    ? studio.basis.counts
    : projection?.reliability?.evidence
  const { total, usable, conditional, missing, conflicting } = normalizeEvidenceCounts(ev)
  if (total <= 0) {
    return {
      id: 'evidence',
      status: 'missing',
      labelKey: 'trustProof.evidence.label',
      statusKey: statusKeyOf('missing'),
      summaryKey: 'trustProof.evidence.missing',
      detailKey: 'trustProof.evidence.missingDetail',
    }
  }
  const status: TrustProofStatus = missing === 0 && conflicting === 0 && conditional === 0
    ? 'verified'
    : (usable + conditional > 0 ? 'partial' : 'missing')
  const params = { usable, conditional, missing, conflicting, total }
  return {
    id: 'evidence',
    status,
    labelKey: 'trustProof.evidence.label',
    statusKey: statusKeyOf(status),
    summaryKey: missing > 0 ? 'trustProof.evidence.summaryWithMissing' : 'trustProof.evidence.summaryClean',
    summaryParams: params,
    detailKey: 'trustProof.evidence.detail',
    detailParams: params,
  }
}

function derivePanelPevProof(
  projection: ProjectionData | null | undefined,
  studio: StudioData | null | undefined,
  isSpecimenOffline: boolean,
): TrustProofItem {
  const panel = projection?.reliability?.panel
  const val = projection?.reliability?.validation
  const seats = panel?.state === 'ok' ? (panel.seats ?? 0) : asList(studio?.verdicts).length
  const hooksPassed = typeof val?.hooks_passed === 'number' ? val.hooks_passed : null
  const hooksTotal = typeof val?.hooks_total === 'number' ? val.hooks_total : null
  const findings = val?.findings_by_severity ?? null
  const critical = findings?.critical ?? 0
  const major = findings?.major ?? 0
  const minor = findings?.minor ?? 0
  const hasHooks = hooksPassed !== null && hooksTotal !== null

  if (isSpecimenOffline) {
    return {
      id: 'panel_pev',
      status: 'neutral',
      labelKey: 'trustProof.panel.label',
      statusKey: 'trustProof.status.specimen',
      summaryKey: 'trustProof.specimenOfflineSummary',
      detailKey: hasHooks ? 'trustProof.panel.specimenDetailHooks' : 'trustProof.panel.specimenDetail',
      detailParams: hasHooks ? { seats, hooksPassed, hooksTotal } : { seats },
    }
  }
  const valState = val?.state ?? 'missing'
  if (panel?.state === 'na' && valState === 'na') {
    return {
      id: 'panel_pev',
      status: 'neutral',
      labelKey: 'trustProof.panel.label',
      statusKey: statusKeyOf('neutral'),
      summaryKey: 'trustProof.panel.quickReview',
      detailKey: 'trustProof.panel.quickReviewDetail',
    }
  }
  if (valState === 'missing' && seats === 0 && panel?.state !== 'unreadable') {
    return {
      id: 'panel_pev',
      status: 'missing',
      labelKey: 'trustProof.panel.label',
      statusKey: statusKeyOf('missing'),
      summaryKey: 'trustProof.panel.missing',
      detailKey: 'trustProof.panel.missingDetail',
    }
  }
  const isCleanPass = valState === 'pass' && critical === 0 && (seats > 0 || panel?.state === 'na')
  const status: TrustProofStatus = isCleanPass ? 'verified' : 'partial'
  const summaryParams = hasHooks ? { seats, hooksPassed, hooksTotal, critical, major, minor } : { seats, critical, major, minor }
  return {
    id: 'panel_pev',
    status,
    labelKey: 'trustProof.panel.label',
    statusKey: statusKeyOf(status),
    summaryKey: hasHooks ? 'trustProof.panel.summaryHooks' : 'trustProof.panel.summaryBasic',
    summaryParams,
    detailKey: findings ? 'trustProof.panel.detailFindings' : 'trustProof.panel.detailBasic',
    detailParams: summaryParams,
  }
}

function deriveLedgerProof(projection: ProjectionData | null | undefined, isSpecimenOffline: boolean): TrustProofItem {
  const decisions = asList(projection?.decisions)
  const auditCount = projection?.audit?.decisions ?? 0
  const count = Math.max(decisions.length, auditCount)
  if (isSpecimenOffline) {
    return {
      id: 'ledger',
      status: 'neutral',
      labelKey: 'trustProof.ledger.label',
      statusKey: 'trustProof.status.specimen',
      summaryKey: 'trustProof.specimenOfflineSummary',
      detailKey: 'trustProof.ledger.specimenDetail',
      detailParams: { count },
    }
  }
  if (count <= 0) {
    return {
      id: 'ledger',
      status: 'missing',
      labelKey: 'trustProof.ledger.label',
      statusKey: statusKeyOf('missing'),
      summaryKey: 'trustProof.ledger.missing',
      detailKey: 'trustProof.ledger.missingDetail',
    }
  }
  const hasConfirmed = decisions.some(row => row.status === 'confirmed' || Boolean(row.call_id)) || auditCount > 0
  const status: TrustProofStatus = hasConfirmed ? 'verified' : 'partial'
  return {
    id: 'ledger',
    status,
    labelKey: 'trustProof.ledger.label',
    statusKey: statusKeyOf(status),
    summaryKey: 'trustProof.ledger.summaryCount',
    summaryParams: { count },
    detailKey: 'trustProof.ledger.detailCount',
    detailParams: { count },
  }
}

/** Derive the four real gate-backed Decision Desk trust proofs from projection & studio DTOs. */
export function deriveTrustProof(projection?: ProjectionData | null, studio?: StudioData | null): TrustProofSummary {
  const isSpecimenOffline = isSpecimenOfflineProjection(projection)
  return {
    isSpecimenOffline,
    items: [
      deriveCalcProof(projection, studio),
      deriveEvidenceProof(projection, studio),
      derivePanelPevProof(projection, studio, isSpecimenOffline),
      deriveLedgerProof(projection, isSpecimenOffline),
    ],
  }
}

/** Classify a `StudioBasisItem` into one of the four numeric provenance badges. */
export function deriveBasisProvenance(item?: StudioBasisItem | null, opts?: { hasFormula?: boolean }): NumberProvenanceKind {
  if (opts?.hasFormula) return 'recomputed'
  if (!item) return 'qualitative'
  if (item.status === 'missing' || item.status === 'conflicting') return 'qualitative'
  if (item.status === 'conditional') return 'conditional'
  return 'bp_reported'
}

/** Extract the first leading `B-*` identifier referenced by a sensitivity row `source`. */
export function extractBasisRefId(source?: string | null): string | undefined {
  if (typeof source !== 'string') return undefined
  const match = source.trim().match(/^B-\d+/)
  return match ? match[0] : undefined
}

/** Classify a `SensitivityRow` into one of the four numeric provenance badges. */
export function deriveSensitivityProvenance(
  row: SensitivityRow,
  basisMap?: Readonly<Record<string, StudioBasisItem>>,
  hasNumericEffect?: boolean,
): NumberProvenanceKind {
  if (row.not_computed) return 'qualitative'
  const numericOk = hasNumericEffect !== undefined ? hasNumericEffect : parseEffect(row.effect) !== null
  if (!numericOk) return 'qualitative'
  const refId = extractBasisRefId(row.source)
  const item = refId ? basisMap?.[refId] : undefined
  if (item?.status === 'conditional') return 'conditional'
  if (typeof row.formula_ref === 'string' && row.formula_ref.trim() !== '') return 'recomputed'
  return deriveBasisProvenance(item)
}

/** Classify the headline Decision Desk hero metrics into one of the four provenance badges. */
export function deriveHeroProvenance(projection?: ProjectionData | null, studio?: StudioData | null): NumberProvenanceKind {
  if (asList(studio?.conditional_refs).length > 0) return 'conditional'
  if (projection?.has_deterministic_calc === true || asList(studio?.model?.derived).length > 0) return 'recomputed'
  if (asList(projection?.provenance?.sources).length > 0) return 'bp_reported'
  return 'qualitative'
}

/** Return the bilingual canonical label for a panelist seat/lens key. */
export function canonicalSeatLabel(t: Translator, lens?: string | null): string {
  const raw = typeof lens === 'string' ? lens.trim() : ''
  if (!raw) return ''
  const key = raw.toLowerCase().replace(/[\s-]+/g, '_')
  return tr(t, `seat.${key}`, raw)
}

/** Return the dictionary key for a human decision checkpoint type. */
export function decisionTypeLabelKey(type?: string | null): string {
  const norm = (type ?? '').trim()
  return norm ? `hitl.${norm}` : 'view.notProvided'
}

/** Return the dictionary key for a human decision option token. */
export function decisionOptionLabelKey(option?: string | null): string {
  const norm = (option ?? '').trim()
  return norm ? `hitl.option.${norm}` : 'view.notProvided'
}

/** Return the dictionary key for a human decision status token. */
export function decisionStatusLabelKey(status?: string | null): string {
  const norm = (status ?? '').trim()
  return norm ? `dossier.decisionStatus.${norm}` : 'view.notProvided'
}
