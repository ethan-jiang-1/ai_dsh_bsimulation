/**
 * Zero-Node shared domain contracts: enums, constants, error codes, and DTOs.
 * Compiled identically by host (`tsconfig.host.json`) and browser client (`tsconfig.client.json`).
 */

export type LocaleId = 'zh' | 'en'

export const RUN_PHASES = [
  'intake',
  'framed',
  'basis',
  'simulated',
  'reviewed',
  'candidates',
  'validated',
  'closed',
] as const

export const RUN_STATUSES = [
  'draft_by_agent',
  'human_review_needed',
  'accepted_working_view',
  'closed_unpublished',
  'blocked',
  'superseded',
] as const

export type RunPhase = (typeof RUN_PHASES)[number]
export type RunStatus = (typeof RUN_STATUSES)[number]
export type RunType = 'quick_review' | 'stress_test' | 'decision_review'
export type ReadinessState = 'ready' | 'ready_with_gaps' | 'not_ready' | 'legacy'

export const PACE_VALUES: readonly string[] = ['auto', 'fast', 'medium', 'slow', 'custom']
export const EVIDENCE_VALUES: readonly string[] = [
  'auto', 'bp_only', 'public_research', 'internal_data', 'named_human', 'custom',
]
export const OUTPUT_VALUES: readonly string[] = ['auto', 'brief', 'one_pager', 'board_memo', 'custom']
export const LOCALE_VALUES: readonly string[] = ['zh', 'en']

/** Finite closed option set for each human checkpoint type. */
export const DECISION_OPTIONS: Readonly<Record<string, readonly string[]>> = {
  frame_run: ['confirm', 'revise', 'stop'],
  basis_authorize: ['approve', 'revise', 'stop'],
  review_route: ['finalize', 'candidates', 'stop'],
  research_approve: ['approve', 'revise', 'reject'],
  block_disposition: ['block', 'resume', 'supersede'],
  candidate_selection: ['select', 'build_alternatives', 'revise'],
  candidate_disposition: ['adopt', 'revise', 'alternative', 'reject'],
}

/** Run phase windows where each checkpoint decision may be recorded. */
export const DECISION_PHASES: Readonly<Record<string, string[]>> = {
  frame_run: ['intake'],
  basis_authorize: ['basis'],
  review_route: ['reviewed'],
  research_approve: ['intake', 'framed', 'basis'],
  candidate_selection: ['reviewed', 'candidates'],
  candidate_disposition: ['reviewed', 'validated'],
}

/** Structured policy & boundary codes emitted by host egress and HTTP handlers. */
export const BIZSIM_ERROR_CODES = {
  SHELL_WORKDIR_ESCAPE: 'BIZSIM_SHELL_WORKDIR_ESCAPE',
  SHELL_CWD_OUTSIDE_RUN: 'BIZSIM_SHELL_CWD_OUTSIDE_RUN',
  SHELL_CHAIN_DENIED: 'BIZSIM_SHELL_CHAIN_DENIED',
  SHELL_NON_CLI_DENIED: 'BIZSIM_SHELL_NON_CLI_DENIED',
  ASK_UNBOUNDED_DENY: 'BIZSIM_ASK_UNBOUNDED_DENY',
  HITL_WRITE_DENIED: 'BIZSIM_HITL_WRITE_DENIED',
  FEEDBACK_WRITE_DENIED: 'BIZSIM_FEEDBACK_WRITE_DENIED',
  JOURNAL_WRITE_DENIED: 'BIZSIM_JOURNAL_WRITE_DENIED',
  CHECKPOINT_ASK_GUARD_DENIED: 'BIZSIM_CHECKPOINT_ASK_GUARD_DENIED',
  CLI_WRAPPER_WRITE_DENIED: 'BIZSIM_CLI_WRAPPER_WRITE_DENIED',
  HITL_SHELL_WRITE_DENIED: 'BIZSIM_HITL_SHELL_WRITE_DENIED',
  CLI_WRAPPER_SHELL_WRITE_DENIED: 'BIZSIM_CLI_WRAPPER_SHELL_WRITE_DENIED',
  RESEARCH_PLAN_WRITE_DENIED: 'BIZSIM_RESEARCH_PLAN_WRITE_DENIED',
  DECISIONS_WRITE_DENIED: 'BIZSIM_DECISIONS_WRITE_DENIED',
  ASK_RECEIPT_WRITE_DENIED: 'BIZSIM_ASK_RECEIPT_WRITE_DENIED',
  STATE_WRITE_DENIED: 'BIZSIM_STATE_WRITE_DENIED',
  SHELL_UNBOUND_RESTRICTED: 'BIZSIM_SHELL_UNBOUND_RESTRICTED',
  WEB_UNBOUND_CASE: 'BIZSIM_WEB_UNBOUND_CASE',
  WEB_PLAN_UNRECORDED: 'BIZSIM_WEB_PLAN_UNRECORDED',
  WEB_POSTURE_UNREADABLE: 'BIZSIM_WEB_POSTURE_UNREADABLE',
  WEB_BP_ONLY: 'BIZSIM_WEB_BP_ONLY',
  WEB_LEDGER_UNREADABLE: 'BIZSIM_WEB_LEDGER_UNREADABLE',
  WEB_SENSITIVE_SOURCE: 'BIZSIM_WEB_SENSITIVE_SOURCE',
  WEB_STATE_UNREADABLE: 'BIZSIM_WEB_STATE_UNREADABLE',
  WEB_V2_LEDGER_UNREADABLE: 'BIZSIM_WEB_V2_LEDGER_UNREADABLE',
  WEB_V2_LEDGER_INVALID: 'BIZSIM_WEB_V2_LEDGER_INVALID',
  WEB_SEARCH_DENIED: 'BIZSIM_WEB_SEARCH_DENIED',
  WEB_PHASE_FROZEN: 'BIZSIM_WEB_PHASE_FROZEN',
  WEB_PLAN_ABSENT: 'BIZSIM_WEB_PLAN_ABSENT',
  WEB_PLAN_UNREADABLE: 'BIZSIM_WEB_PLAN_UNREADABLE',
  WEB_PLAN_UNAPPROVED: 'BIZSIM_WEB_PLAN_UNAPPROVED',
  WEB_URL_MISSING: 'BIZSIM_WEB_URL_MISSING',
  WEB_PLAN_URLS_INVALID: 'BIZSIM_WEB_PLAN_URLS_INVALID',
  WEB_PLAN_ENTRY_INVALID: 'BIZSIM_WEB_PLAN_ENTRY_INVALID',
  WEB_URL_NOT_APPROVED: 'BIZSIM_WEB_URL_NOT_APPROVED',
  WORKSPACE_UNREADABLE: 'BIZSIM_WORKSPACE_UNREADABLE',
  EGRESS_FAIL_CLOSED: 'BIZSIM_EGRESS_FAIL_CLOSED',
  TOOL_ROLE_DENIED: 'BIZSIM_TOOL_ROLE_DENIED',
  ROLE_WRITE_SCOPE: 'BIZSIM_ROLE_WRITE_SCOPE',
  PANELIST_BLIND_READ: 'BIZSIM_PANELIST_BLIND_READ',
  VALIDATOR_BLIND_READ: 'BIZSIM_VALIDATOR_BLIND_READ',
  MINEFIELD_ROLE_WRITE: 'BIZSIM_MINEFIELD_ROLE_WRITE',
  PRE_H2_FINAL_WRITE: 'BIZSIM_PRE_H2_FINAL_WRITE',
  PRE_H2_PRESENT: 'BIZSIM_PRE_H2_PRESENT',
  RETRY_CIRCUIT_BREAKER: 'BIZSIM_RETRY_CIRCUIT_BREAKER',
  GATE_FAILED: 'BIZSIM_GATE_FAILED',
  PROJECTION_INVALID: 'BIZSIM_PROJECTION_INVALID',
} as const

export interface HitlSpec {
  type?: string | undefined
  phase?: string | undefined
  options?: string | undefined
  reason?: string | undefined
  question?: string | undefined
}

export interface RecordedDecision {
  option?: string | undefined
  owner?: string | undefined
  note?: string | undefined
}

import type {
  IngestNoticeCode,
  MaterialReadabilityLevel,
  ProjectionMaterialsReadability,
} from './ingest-contract.ts'
import type { StudioFunnelCohortData } from './methods/funnel-cohort.ts'
import type { StudioInventoryWorkingCapitalData } from './methods/inventory-working-capital.ts'
import type { StudioCashflowData } from './methods/multi-period-cashflow.ts'
import type { StudioPricingChannelMixData } from './methods/pricing-channel-mix.ts'
import type { StudioCausalData } from './methods/what-if-causal.ts'

export type { ProjectionMaterialsReadability }

export interface AskOptionItem {
  label?: string | undefined
  labelKey?: string | undefined
  protocol_option?: string | undefined
  consequence?: string | undefined
  consequenceKey?: string | undefined
}

export interface AskSpec {
  question?: string | null | undefined
  options?: readonly AskOptionItem[] | undefined
  recommended?: string | null | undefined
  hitl?: HitlSpec | null | undefined
  recorded?: RecordedDecision | null | undefined
}

export interface ValidationCondition {
  id?: string | undefined
  severity?: string | undefined
  status?: string | undefined
  text?: string | undefined
}

export interface MissingFieldItem {
  field?: string | undefined
  why?: string | undefined
  owner_file?: string | undefined
  next_action?: string | undefined
}

/** Finding counts grouped by normalized PEV severity. */
export interface ValidationFindingsBySeverity {
  readonly critical: number
  readonly major: number
  readonly minor: number
}

export interface ReliabilitySummary {
  evidence?: {
    state?: string | undefined
    usable?: number | undefined
    conditional?: number | undefined
    missing?: number | undefined
    conflicting?: number | undefined
    total?: number | undefined
  } | undefined
  panel?: {
    state?: string | undefined
    seats?: number | undefined
    distribution?: Readonly<Record<string, number>> | undefined
  } | undefined
  validation?: {
    state?: string | undefined
    verdict?: string | undefined
    iteration?: string | undefined
    lane?: string | undefined
    candidate?: string | undefined
    hooks_passed?: number | null | undefined
    hooks_total?: number | null | undefined
    findings_by_severity?: ValidationFindingsBySeverity | null | undefined
  } | undefined
}

export interface ProjectionStep {
  id: string
  state: string
}

export interface SensitivityRow {
  variable?: string | undefined
  metric_id?: string | undefined
  scenario_id?: string | undefined
  strategy_id?: string | undefined
  formula_ref?: string | undefined
  current?: string | number | undefined
  baseline?: string | number | undefined
  refs?: readonly string[] | undefined
  threshold?: string | number | undefined
  effect?: string | number | undefined
  effect_kind?: string | undefined
  unit?: string | undefined
  period?: string | undefined
  source?: string | undefined
  verification_step?: string | undefined
  not_computed?: boolean | string | undefined
  reason?: string | undefined
}

export interface BriefCruxItem {
  id?: string | undefined
  claim?: string | undefined
  why?: string | undefined
  falsifier?: string | undefined
  status?: string | undefined
  refs?: readonly string[] | undefined
  formula_ref?: string | undefined
  owner?: string | undefined
  route?: string | undefined
}

export interface BriefGapItem {
  gap?: string | undefined
  impact?: string | undefined
  why?: string | undefined
  route?: string | undefined
  route_kind?: string | undefined
  owner?: string | undefined
  due?: string | undefined
  critical?: boolean | undefined
  basis_ref?: string | undefined
}

export interface DissentRow {
  lens?: string | undefined
  claim?: string | undefined
  /** Legacy v7..v12 spelling of `claim`, read-only normalized by the brief parser. */
  dissent?: string | undefined
  what_would_resolve?: string | undefined
  resolved_by?: string | undefined
}

export interface RedTeamRow {
  failure_mode?: string | undefined
  kill_criterion?: string | undefined
  /** Legacy v7..v12 spelling read as both failure mode and kill criterion. */
  criterion?: string | undefined
}

export interface ProjectionCall {
  recommendation?: string | undefined
  confidence?: string | undefined
  confidence_reason?: string | undefined
  owner?: string | undefined
  clock?: string | undefined
  reversibility?: string | undefined
  review_date?: string | undefined
  trigger?: string | undefined
}

export interface ProjectionBrief {
  schema?: string | undefined
  brief_digest?: string | null | undefined
  call?: ProjectionCall | undefined
  criteria?: {
    opposite_branch?: string | undefined
    used?: readonly string[] | undefined
    risk_posture?: string | undefined
  } | undefined
  crux?: readonly BriefCruxItem[] | undefined
  against?: {
    dissent?: readonly DissentRow[] | undefined
    red_team?: readonly RedTeamRow[] | undefined
  } | undefined
  gaps?: readonly BriefGapItem[] | undefined
  change?: readonly SensitivityRow[] | undefined
  instrument?: {
    inputs?: string | undefined
    analysis?: string | undefined
    not_done?: string | undefined
    panel?: {
      nature?: string | undefined
      confidence?: number | undefined
      scale?: string | undefined
      verdicts?: number | undefined
    } | undefined
    validation?: {
      assessment?: string | undefined
      candidate?: string | undefined
      conditions?: readonly ValidationCondition[] | undefined
    } | undefined
  } | undefined
  ask?: AskSpec | undefined
  provenance?: {
    as_of?: string | undefined
    decisions_recorded?: readonly string[] | undefined
    source_iteration?: number | undefined
    source_basis_digest?: string | null | undefined
    brief_digest?: string | null | undefined
  } | undefined
}

export interface ProjectionPackCompat {
  readonly status: 'matched' | 'compatible_drift' | 'incompatible' | 'legacy' | 'unknown'
  readonly recordedVersion?: string | null | undefined
  readonly installedVersion?: string | null | undefined
  readonly acceptedVersion?: string | null | undefined
  readonly recoverable?: boolean | undefined
  readonly commands?: readonly string[] | undefined
}

export interface ProjectionBlocker {
  readonly kind: string
  readonly code?: string | null | undefined
  readonly message: string
  readonly recoverable?: boolean | undefined
}

export interface ProjectionCandidateSummary {
  readonly id: string
  readonly inSet: boolean
  readonly pevCount: number
  readonly latestVerdict?: string | null | undefined
  readonly planDigest?: string | null | undefined
  readonly pevDigest?: string | null | undefined
  readonly retryExhausted?: boolean | undefined
}

export interface ProjectionCandidatesState {
  readonly comparisonSet: readonly string[]
  readonly retryRound: number
  readonly retryExhausted: boolean
  readonly items: readonly ProjectionCandidateSummary[]
}

export interface ProjectionResearchState {
  readonly status: string
  readonly urlCount: number
  readonly approved: boolean
}

interface ProjectionPublishStateBase {
  readonly verified: boolean
  readonly finalExists: boolean
  readonly receiptCount: number
  readonly status?: string | undefined
}

/** The publish lifecycle state: a published (accepted working view) record or an unpublished one. */
export type ProjectionPublishState =
  | (ProjectionPublishStateBase & {
    readonly published: true
    readonly acceptedWorkingView: true
    readonly closedUnpublished?: false | undefined
  })
  | (ProjectionPublishStateBase & {
    readonly published: false
    readonly acceptedWorkingView?: false | undefined
    readonly closedUnpublished: boolean
  })

export interface ProjectionLineage {
  readonly parentRun?: string | null | undefined
  readonly iteration: number
  readonly rerunCount: number
}

export interface ProjectionDecisionRow {
  readonly id: string
  readonly type: string
  readonly phase: string
  readonly option: string
  readonly candidate: string
  readonly owner: string
  readonly status: string
  readonly call_id?: string | null | undefined
}

export interface ProjectionFeedbackEntry {
  readonly index: number
  readonly source: string
  readonly disposition: string
  readonly route: string
  readonly text: string
}

export interface ProjectionFeedbackNotes {
  readonly count: number
  readonly pendingBlock: string | null
  readonly entries: readonly ProjectionFeedbackEntry[]
}

export interface ProjectionBreakerSnapshot {
  readonly active: boolean
  readonly signature: string
  readonly count: number
  readonly threshold: number
  readonly kind?: 'tool' | 'gate' | undefined
  readonly gate?: string | undefined
  readonly warning?: boolean | undefined
}

export interface ProjectionData {
  code?: string | undefined
  error?: unknown
  legacy?: boolean | undefined
  schema_compat?: 'supported' | 'retired' | 'future' | undefined
  session?: string | undefined
  observed_at?: string | undefined
  has_deterministic_calc?: boolean | undefined
  simulation?: {
    method?: string | null | undefined
    method_version?: number | null | undefined
  } | undefined
  run?: {
    id?: string | undefined
    path?: string | undefined
    type?: string | undefined
    phase?: string | undefined
    status?: string | undefined
    revision?: number | undefined
    question?: string | null | undefined
    iteration?: number | undefined
    schema?: number | null | undefined
    updated_at?: string | null | undefined
    as_of?: string | null | undefined
  } | undefined
  specimen?: {
    readonly id: string
    readonly readonly: true
  } | undefined
  readiness?: {
    state?: ReadinessState | (string & {}) | undefined
    completeness?: string | undefined
    evidence?: string | undefined
    judgments?: string | undefined
  } | undefined
  missing?: readonly MissingFieldItem[] | undefined
  brief?: ProjectionBrief | null | undefined
  process?: {
    level?: string | undefined
    steps?: readonly ProjectionStep[] | undefined
    refusals?: readonly string[] | undefined
    gates?: readonly string[] | undefined
    conditions?: readonly ValidationCondition[] | undefined
  } | undefined
  ask?: AskSpec | null | undefined
  final?: {
    path?: string | undefined
    exists?: boolean | undefined
  } | undefined
  reliability?: ReliabilitySummary | undefined
  provenance?: {
    source_digest?: string | null | undefined
    sources?: readonly string[] | undefined
    reviewed_by?: string | null | undefined
    as_of?: string | null | undefined
  } | undefined
  audit?: {
    dids?: number | undefined
    sources?: number | undefined
    decisions?: number | undefined
    checks?: number | undefined
  } | undefined
  pack_compat?: ProjectionPackCompat | undefined
  blockers?: readonly ProjectionBlocker[] | undefined
  candidates?: ProjectionCandidatesState | undefined
  research?: ProjectionResearchState | undefined
  publish?: ProjectionPublishState | undefined
  lineage?: ProjectionLineage | undefined
  decisions?: readonly ProjectionDecisionRow[] | undefined
  feedback_notes?: ProjectionFeedbackNotes | undefined
  breaker?: ProjectionBreakerSnapshot | null | undefined
  materials?: ProjectionMaterialsReadability | null | undefined
  errors?: readonly string[] | undefined
  /** The subset of `errors` that came from an unreadable artifact, not a gate. */
  readErrors?: readonly string[] | undefined
}

/** One validated scenario preset entry projected from `scenarios/model.json.scenarios[]`. */
export interface StudioModelScenario {
  readonly id: string
  readonly label?: string | undefined
  readonly overrides?: Readonly<Record<string, number>> | undefined
  readonly outputs?: Readonly<Record<string, number | null>> | undefined
  readonly deltas?: Readonly<Record<string, number | null>> | undefined
  readonly uncomputed_reason?: string | undefined
  readonly conditional_refs?: readonly string[] | undefined
}

/** One row from `## Run posture` in `frame/GOAL.md`. */
export interface StudioPostureRow {
  readonly field: string
  readonly value: string
  readonly source: string
  readonly note: string
}

/** Effective run posture read from `frame/GOAL.md` for read-only Studio display. */
export interface StudioPosture {
  readonly present: boolean
  readonly family: string | null
  readonly evidence: string | null
  readonly output: string | null
  readonly conventions: string | null
  readonly summary: string
  readonly rows: readonly StudioPostureRow[]
  readonly errors: readonly string[]
}

/** One changed `B-*` row between two iterations. */
export interface IterationBasisChange {
  readonly id: string
  readonly change: 'added' | 'removed' | 'modified'
  readonly before?: {
    readonly value: string | null
    readonly unit: string | null
    readonly status: string | null
    readonly use_mode: string | null
  } | undefined
  readonly after?: {
    readonly value: string | null
    readonly unit: string | null
    readonly status: string | null
    readonly use_mode: string | null
  } | undefined
}

/** One changed derived metric or strategy summary value between two iterations. */
export interface IterationMetricChange {
  readonly id: string
  readonly source: string
  readonly unit: string | null
  readonly before: number | null
  readonly after: number | null
  readonly delta: number | null
}

/** One changed panelist seat verdict/confidence between two iterations. */
export interface IterationPanelChange {
  readonly lens: string
  readonly beforeVerdict: string | null
  readonly afterVerdict: string | null
  readonly beforeConfidence: number | null
  readonly afterConfidence: number | null
}

/** Top-level `DECISION.json` call recommendation and confidence transition. */
export interface IterationCallChange {
  readonly beforeRecommendation: string | null
  readonly afterRecommendation: string | null
  readonly beforeConfidence: string | null
  readonly afterConfidence: string | null
  readonly changed: boolean
}

/** Complete read-only diff report comparing two iterations of one case. */
export interface IterationDiffReport {
  readonly available: boolean
  readonly from: number | null
  readonly to: number | null
  readonly reason?: string | undefined
  readonly basis: {
    readonly available: boolean
    readonly note?: string | undefined
    readonly changes: readonly IterationBasisChange[]
  }
  readonly metrics: readonly IterationMetricChange[]
  readonly panel: readonly IterationPanelChange[]
  readonly decision: IterationCallChange
}

/** One gate row returned by the host process projection. */
export interface ProcessGateEntry {
  gate: string
  last: string | null
  attempts: number
  fails: number
  at?: string | null | undefined
}

/** Localized summary recipe (`key` + interpolation params) for a process phase. */
export interface ProcessSummaryRecipe {
  key?: string | undefined
  params?: Readonly<Record<string, unknown>> | undefined
}

export interface ProcessPhaseEntry {
  id: string
  stage?: string | undefined
  state: string
  summary?: ProcessSummaryRecipe | null | undefined
  exception?: ProcessSummaryRecipe | null | undefined
  gates?: readonly ProcessGateEntry[] | undefined
  artifacts?: readonly { readonly id: string; readonly present: boolean; readonly na?: boolean | undefined }[] | undefined
}

export interface ProcessCheckRow {
  at: string
  gate: string
  result: string
}

export interface ProcessVerdictRow {
  lens: string
  verdict?: string | null | undefined
  confidence?: number | null | undefined
  dissent?: string | undefined
  risks?: number | undefined
}

export interface ProcessFindingRow {
  id: string
  severity?: string | undefined
  summary: string
  location?: string | undefined
}

export interface ProcessHitlRow {
  id: string
  type: string
  option: string
  owner: string
  status: string
  node?: string | undefined
  candidate?: string | undefined
}

export interface SubagentEntry {
  sessionId: string
  role?: string | undefined
  mode?: string | undefined
  available?: boolean | undefined
}

/** Bounded read-only process document (`detail=process`) and its client view. */
export interface ProcessDetail {
  schema?: string | undefined
  scope?: {
    kind?: string | undefined
    owners?: readonly string[] | undefined
    counts?: Readonly<Record<string, number>> | undefined
    status?: string | null | undefined
  } | undefined
  phases?: readonly ProcessPhaseEntry[] | undefined
  gates?: readonly ProcessGateEntry[] | undefined
  checks?: {
    total?: number | undefined
    shown?: number | undefined
    rows?: readonly ProcessCheckRow[] | undefined
  } | undefined
  truncated?: boolean | undefined
  verdicts?: readonly ProcessVerdictRow[] | undefined
  pev?: {
    lane?: 'a' | 'c' | null | undefined
    iteration?: number | string | null | undefined
    verdict?: string | null | undefined
    findings?: {
      total?: number | undefined
      minor?: number | undefined
      major?: number | undefined
      critical?: number | undefined
    } | undefined
    items?: readonly ProcessFindingRow[] | undefined
    truncated?: boolean | undefined
  } | undefined
  hitl?: readonly ProcessHitlRow[] | undefined
  subagents?: readonly SubagentEntry[] | undefined
  errors?: readonly string[] | undefined
}

/** Studio representation of one normalized Basis item. */
export interface StudioBasisItem {
  id: string
  label?: string | undefined
  role?: string | undefined
  value?: string | number | undefined
  unit?: string | undefined
  scope?: string | undefined
  status?: string | undefined
  source_ref?: string | undefined
  materiality?: string | undefined
  route?: string | undefined
}

/** Studio representation of one evidence source row. */
export interface StudioSourceItem {
  id: string
  kind?: string | undefined
  locator?: string | undefined
  readiness?: string | undefined
  sensitivity?: string | undefined
  readability?: MaterialReadabilityLevel | undefined
  notices?: readonly IngestNoticeCode[] | undefined
}

/** Studio representation of one derived metric entry. */
export interface StudioDerivedEntry {
  metric_id?: string | undefined
  label?: string | undefined
  formula_ref: string
  output?: number | null | undefined
  unit?: string | undefined
  time_scope?: string | undefined
  inputs?: Readonly<Record<string, string>> | undefined
  conditional_refs?: readonly string[] | undefined
}

/** Studio representation of one scenario matrix row. */
export interface StudioScenarioRow {
  scenario?: string | undefined
  outputs?: string | undefined
  delta?: string | undefined
  trigger?: string | undefined
  human_owner?: string | undefined
}

/** Studio representation of one panel seat verdict. */
export interface StudioVerdictRow {
  lens?: string | undefined
  verdict?: string | undefined
  bucket?: string | undefined
  confidence?: number | null | undefined
  top_strengths?: readonly string[] | undefined
  top_risks?: readonly string[] | undefined
  must_answer?: readonly string[] | undefined
  kill_criteria?: readonly string[] | undefined
  basis_refs?: readonly string[] | undefined
  dissent_note?: string | undefined
  subagent_session_id?: string | null | undefined
  subagent_mode?: 'one-shot' | 'continuable' | 'unknown' | undefined
}

export interface StudioCriterionItem {
  id?: string | undefined
  kind?: string | undefined
  label?: string | undefined
}

export interface StudioDriverSpec {
  basis_id: string
  min: number
  max: number
  step: number
}

/** Read-only Decision Studio visual payload (`detail=studio`) and its client view. */
export interface StudioData {
  schema?: string | undefined
  method?: string | undefined
  conditional_refs?: readonly string[] | undefined
  basis?: {
    items?: readonly StudioBasisItem[] | undefined
    counts?: ReliabilitySummary['evidence'] | undefined
    truncated?: boolean | undefined
  } | undefined
  sources?: readonly StudioSourceItem[] | undefined
  model?: {
    derived?: readonly StudioDerivedEntry[] | undefined
    numericBasis?: Readonly<Record<string, number>> | undefined
    drivers?: readonly StudioDriverSpec[] | undefined
    scenarios?: readonly StudioModelScenario[] | undefined
    causal?: StudioCausalData | undefined
    cashflow?: StudioCashflowData | undefined
    funnelCohort?: StudioFunnelCohortData | undefined
    inventoryWorkingCapital?: StudioInventoryWorkingCapitalData | undefined
    pricingChannelMix?: StudioPricingChannelMixData | undefined
  } | undefined
  verdicts?: readonly StudioVerdictRow[] | undefined
  scenarios?: readonly StudioScenarioRow[] | undefined
  criteria?: readonly StudioCriterionItem[] | undefined
  iterationDiff?: IterationDiffReport | null | undefined
  posture?: StudioPosture | undefined
  errors?: readonly string[] | undefined
}

/** One run row in the cockpit cases list. */
export interface CaseRunRow {
  slug?: string | undefined
  path: string
  isRun?: boolean | undefined
  phase?: string | null | undefined
  status?: string | null | undefined
  pending?: string | null | undefined
  ready?: boolean | string | null | undefined
  question?: string | null | undefined
  recommendation?: string | null | undefined
  updatedAt?: string | null | undefined
  session?: string | undefined
  sessionId?: string | null | undefined
  error?: string | null | undefined
  legacyRun?: boolean | undefined
}

/**
 * One workspace group row in the cockpit cases list: a normal workspace row,
 * a legacy-run / run-set marker, or a degraded error row.
 */
export type WorkspaceCasesRow =
  | {
    readonly path: string
    readonly isWorkspace: boolean
    readonly runs: readonly CaseRunRow[]
    readonly isDefaultWorkspace?: true | undefined
    readonly error?: undefined
    readonly legacyRun?: undefined
    readonly runSet?: undefined
    readonly workspace?: undefined
  }
  | {
    readonly path: string
    readonly isWorkspace: false
    readonly runs: readonly CaseRunRow[]
    readonly legacyRun: true
    readonly error?: undefined
    readonly isDefaultWorkspace?: undefined
    readonly runSet?: undefined
    readonly workspace?: undefined
  }
  | {
    readonly path: string
    readonly isWorkspace: false
    readonly runs: readonly CaseRunRow[]
    readonly runSet: true
    readonly workspace: string
    readonly error?: undefined
    readonly isDefaultWorkspace?: undefined
    readonly legacyRun?: undefined
  }
  | {
    readonly path: string | null
    readonly isWorkspace: boolean
    readonly runs: readonly CaseRunRow[]
    readonly error: string
    readonly isDefaultWorkspace?: undefined
    readonly legacyRun?: undefined
    readonly runSet?: undefined
    readonly workspace?: undefined
  }

/** Metadata summary for one validated bundled specimen returned by `GET /bizsim/specimens`. */
export interface BundledSpecimenSummary {
  readonly id: string
  readonly method: string
  readonly method_version: number
  readonly question: string | null
  readonly phase: string | null
  readonly recommendation: string | null
  readonly readonly: true
}

/** Workspace-level run settings (`_run-settings.json`), the one declaration. */
export interface RunSettings {
  readonly v?: number | undefined
  pace?: string | undefined
  pace_text?: string | undefined
  evidence?: string | undefined
  evidence_text?: string | undefined
  output?: string | undefined
  output_text?: string | undefined
  simulation_method?: string | undefined
  locale?: string | null | undefined
  updatedAt?: string | null | undefined
  [key: string]: string | number | null | undefined
}

/** A deterministic JSON form: object keys sort recursively while array order is kept. */
export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableStringify(record[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/**
 * The one exhaustiveness helper for discriminated unions and closed enums.
 * @param value - Unreachable value in exhaustive branch checks.
 * @param context - Label describing the switched value domain.
 */
export function assertNever(value: never, context = 'value'): never {
  throw new Error(`unexpected ${context}: ${JSON.stringify(value)}`)
}

/** Coarse lifecycle class derived exhaustively from `RUN_STATUSES`. */
export type RunStatusClass = 'working' | 'human_wait' | 'blocked' | 'superseded'

/** Classify a known `RunStatus` exhaustively so new terminal states cannot fall into an active default. */
export function classifyRunStatus(status: RunStatus): RunStatusClass {
  switch (status) {
    case 'draft_by_agent':
    case 'accepted_working_view':
    case 'closed_unpublished':
      return 'working'
    case 'human_review_needed':
      return 'human_wait'
    case 'blocked':
      return 'blocked'
    case 'superseded':
      return 'superseded'
    default:
      return assertNever(status)
  }
}

/** Narrow an arbitrary runtime status string into a known `RunStatus`. */
export function isKnownRunStatus(value: unknown): value is RunStatus {
  return typeof value === 'string' && (RUN_STATUSES as readonly string[]).includes(value)
}
