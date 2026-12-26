import type { CSSProperties, ComponentType, ReactElement, ReactNode, RefObject } from 'react'
import type {
  AskOptionItem,
  AskSpec,
  BriefCruxItem,
  BriefGapItem,
  DissentRow,
  HitlSpec,
  IterationDiffReport,
  MissingFieldItem,
  ProjectionBlocker,
  ProjectionBrief,
  ProjectionCall,
  ProjectionData,
  ProjectionStep,
  RecordedDecision,
  RedTeamRow,
  ReliabilitySummary,
  SensitivityRow,
  StudioModelScenario,
  StudioPosture,
  ValidationCondition,
} from '../../shared/contracts.ts'

import type { IngestNoticeCode, MaterialReadabilityLevel } from '../../shared/ingest-contract.ts'
import type { StudioCashflowData, StudioCashflowStrategy } from '../../shared/methods/multi-period-cashflow.ts'

export type {
  IterationDiffReport,
  StudioCashflowData,
  StudioCashflowStrategy,
  StudioModelScenario,
  StudioPosture,
}

export type Translator = (key: string, fallback?: string) => string

export type LocaleGetter = (() => string) | string

export type LocaleSubscriber = (listener: () => void) => () => void

export type TagTone = 'neutral' | 'success' | 'warn' | 'warning' | 'danger' | 'info' | 'outline' | 'solid' | 'quiet'

export interface StoreEntry<T> {
  value: T
}

export interface StoreList<TSnapshot> {
  getSnapshot?: (() => TSnapshot | null) | undefined
  subscribe?: ((listener: () => void) => () => void) | undefined
}

export interface SessionSummary {
  id?: string | undefined
  sessionId?: string | undefined
  cwd?: string | undefined
  blank?: boolean | undefined
  archived?: boolean | undefined
  running?: boolean | undefined
  status?: string | undefined
  retainedBy?: {
    mainView?: number | undefined
  } | undefined
  projectionValues?: {
    workingDirectory?: string | undefined
    agentPreset?: string | undefined
    subagentCatalog?: readonly SubagentCatalogItem[] | undefined
  } | undefined
  subagent?: {
    address?: {
      mode?: string | undefined
    } | undefined
  } | undefined
}

export interface SubagentCatalogItem {
  id?: string | undefined
  name?: string | undefined
  mode?: string | undefined
}

export interface SessionsSnapshot {
  ids?: readonly string[] | undefined
  phase?: string | undefined
  byId?: Readonly<Record<string, SessionSummary | undefined>> | undefined
  projectionsBySession?: Readonly<Record<string, {
    values?: {
      subagentCatalog?: readonly SubagentCatalogItem[] | undefined
    } | undefined
  } | undefined>> | undefined
}

export interface SessionsService {
  list?: StoreList<SessionsSnapshot> | undefined
  create?: ((opts: { workspaceId?: string; cwd?: string; agentPreset?: string }) => Promise<string> | string) | undefined
  refreshProjections?: ((sessionId: string) => Promise<void> | void) | undefined
  /** Live retained Session generation; the DSH composer draft is addressed by this binding. */
  binding?: ((id: string) => unknown) | undefined
}

export interface WorkspaceItem {
  workspaceId?: string | undefined
  id?: string | undefined
  title?: string | undefined
  path?: string | undefined
  sessionIds?: readonly string[] | undefined
}

export interface WorkspacesSnapshot {
  phase?: string | undefined
  error?: { message?: string | undefined } | string | undefined
  items?: readonly WorkspaceItem[] | undefined
  archivedSessionIds?: readonly string[] | undefined
}

export interface WorkspacesService {
  list?: StoreList<WorkspacesSnapshot> | undefined
  create?: ((opts: { path: string }) => Promise<WorkspaceItem> | WorkspaceItem) | undefined
  archiveSession?: ((sessionId: string) => Promise<void> | void) | undefined
}

export interface OpenTabEntry {
  id?: string | undefined
  tabId?: string | undefined
  kind?: string | undefined
  sessionId?: string | undefined
  navigation?: {
    params?: { section?: string | undefined } | undefined
    revision?: unknown
  } | undefined
}

export interface SidebarRightService {
  mounted?: StoreList<string | null> | undefined
  openTabs?: StoreList<readonly OpenTabEntry[]> | undefined
  tabsIn?: ((sessionId: string) => readonly OpenTabEntry[] | undefined) | undefined
  focus?: ((tabId: string) => void) | undefined
  openTab: (kind: string, options?: { params?: { section?: string | undefined } | undefined }) => void
  openResource?: ((address: string, options?: { preferNewPane?: boolean | undefined }) => void) | undefined
  commandTarget?: ((target: unknown) => unknown) | undefined
  openTabFromTarget?: ((kind: string, target: unknown) => void) | undefined
}

export interface InputActions {
  setDraft?: ((value: string) => void) | undefined
  submit?: (() => Promise<unknown> | void) | undefined
  captureInsertion?: (() => unknown) | undefined
  insertText?: ((text: string, span?: unknown) => boolean | void) | undefined
}

export interface InputSnapshot {
  draft?: string | undefined
  attachmentIds?: readonly string[] | undefined
  attachments?: readonly DraftAttachment[] | undefined
}

export interface DraftAttachment {
  file?: { name?: string | undefined } | undefined
  name?: string | undefined
  filename?: string | undefined
  fileName?: string | undefined
  path?: string | undefined
}

export interface ComposerBlockState {
  reason?: string | undefined
}

export type {
  AskOptionItem,
  AskSpec,
  BriefCruxItem,
  BriefGapItem,
  DissentRow,
  HitlSpec,
  MissingFieldItem,
  ProjectionBlocker,
  ProjectionBrief,
  ProjectionCall,
  ProjectionData,
  ProjectionStep,
  RecordedDecision,
  RedTeamRow,
  ReliabilitySummary,
  SensitivityRow,
  ValidationCondition,
}

export interface NormalizedAskOption {
  index: number
  label: string
  labelKey: string
  consequence: string
  consequenceKey: string
  protocol: string
  recommended: boolean
  recorded: boolean
}

export type CaseLifecycleStage =
  | 'no_run'
  | 'intake'
  | 'framed'
  | 'basis_frozen'
  | 'simulated'
  | 'reviewed'
  | 'candidate_review'
  | 'decided'
  | 'closed'
  | 'published'
  | 'stopped'

export type ActionOwner = 'human' | 'agent' | 'operator' | 'none'

export type FaultKind =
  | 'none'
  | 'disconnected'
  | 'sync_stale'
  | 'pack_drift'
  | 'blocked'
  | 'breaker_tripped'
  | 'corrupt'
  | 'pending_timeout'

export interface UserQuestionLiveState {
  readonly timedOut?: boolean | undefined
  readonly answered?: boolean | undefined
  readonly active?: readonly {
    readonly callId?: string | undefined
    readonly state?: string | undefined
    readonly questions?: readonly { readonly id?: string | undefined }[] | undefined
  }[] | undefined
}

export interface CaseSituation {
  readonly stage: CaseLifecycleStage
  readonly owner: ActionOwner
  readonly fault: FaultKind
  readonly canAct: boolean
  readonly tone: TagTone
  readonly headlineKey: string
  readonly detailKey: string
  readonly ownerKey: string
  readonly faultKey: string | null
  readonly activeQuestionId: string | null
  readonly activeCallId: string | null
  readonly pendingQuestionState: 'open' | 'continued' | 'timed_out' | 'answered' | 'none'
}

export interface ProjectionFailure {
  code: string
  status: number
  workspace?: string | undefined
}

export interface ProjectionViewState {
  loading: boolean
  data: ProjectionData | null
  error: string | null
  failure?: ProjectionFailure | null | undefined
  syncStale?: boolean | undefined
  lastSuccessAt?: number | null | undefined
  reload?: (() => void) | undefined
}

export interface ProcessGateEntry {
  gate: string
  last: string
  attempts: number
  fails: number
}

export interface ProcessPhaseEntry {
  id: string
  stage?: string | undefined
  state: string
  summary?: {
    key?: string | undefined
    params?: Readonly<Record<string, string | number>> | undefined
  } | undefined
  exception?: {
    key?: string | undefined
    params?: Readonly<Record<string, string | number>> | undefined
  } | undefined
  gates?: readonly ProcessGateEntry[] | undefined
}

export interface ProcessCheckRow {
  at: string
  gate: string
  result: string
}

export interface ProcessVerdictRow {
  lens: string
  verdict?: string | undefined
  confidence?: number | undefined
  dissent?: string | undefined
}

export interface ProcessHitlRow {
  id: string
  type: string
  option: string
  owner: string
  status: string
}

export interface SubagentEntry {
  sessionId: string
  role?: string | undefined
  mode?: string | undefined
  available?: boolean | undefined
}

export interface ProcessDetail {
  scope?: {
    kind?: string | undefined
    counts?: {
      operator?: number | undefined
      user?: number | undefined
    } | undefined
  } | undefined
  phases?: readonly ProcessPhaseEntry[] | undefined
  gates?: readonly {
    gate?: string | undefined
    last?: string | null | undefined
    attempts?: number | undefined
    fails?: number | undefined
  }[] | undefined
  checks?: {
    total?: number | undefined
    shown?: number | undefined
    rows?: readonly ProcessCheckRow[] | undefined
  } | undefined
  truncated?: boolean | undefined
  verdicts?: readonly ProcessVerdictRow[] | undefined
  pev?: {
    iteration?: number | string | undefined
    verdict?: string | undefined
    findings?: {
      total?: number | undefined
      minor?: number | undefined
      major?: number | undefined
      critical?: number | undefined
    } | undefined
    items?: readonly {
      id: string
      severity?: string | undefined
      summary: string
    }[] | undefined
  } | undefined
  conditions?: readonly ValidationCondition[] | undefined
  hitl?: readonly ProcessHitlRow[] | undefined
  subagents?: readonly SubagentEntry[] | undefined
  errors?: readonly string[] | undefined
}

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
}

export interface StudioSourceItem {
  id: string
  kind?: string | undefined
  locator?: string | undefined
  readiness?: string | undefined
  sensitivity?: string | undefined
  readability?: MaterialReadabilityLevel | undefined
  notices?: readonly IngestNoticeCode[] | undefined
}

export interface StudioDerivedEntry {
  metric_id?: string | undefined
  label?: string | undefined
  formula_ref: string
  unit?: string | undefined
  time_scope?: string | undefined
  inputs?: Readonly<Record<string, string>> | undefined
  conditional_refs?: readonly string[] | undefined
}

export interface StudioScenarioRow {
  scenario?: string | undefined
  outputs?: string | undefined
  delta?: string | undefined
  trigger?: string | undefined
  human_owner?: string | undefined
}

export interface StudioVerdictRow {
  lens?: string | undefined
  verdict?: string | undefined
  bucket?: string | undefined
  confidence?: number | undefined
  top_strengths?: readonly string[] | undefined
  top_risks?: readonly string[] | undefined
  must_answer?: readonly string[] | undefined
  kill_criteria?: readonly string[] | undefined
  basis_refs?: readonly string[] | undefined
  dissent_note?: string | undefined
  subagent_session_id?: string | null | undefined
  subagent_mode?: 'one-shot' | 'continuable' | 'unknown' | undefined
}

export interface StudioDriverSpec {
  basis_id: string
  min: number
  max: number
  step: number
}

export interface StudioData {
  method?: string | undefined
  conditional_refs?: readonly string[] | undefined
  basis?: {
    items?: readonly StudioBasisItem[] | undefined
    counts?: ReliabilitySummary['evidence'] | undefined
  } | undefined
  sources?: readonly StudioSourceItem[] | undefined
  model?: {
    derived?: readonly StudioDerivedEntry[] | undefined
    numericBasis?: Readonly<Record<string, number>> | undefined
    drivers?: readonly StudioDriverSpec[] | undefined
    scenarios?: readonly StudioModelScenario[] | undefined
    cashflow?: StudioCashflowData | undefined
  } | undefined
  verdicts?: readonly StudioVerdictRow[] | undefined
  scenarios?: readonly StudioScenarioRow[] | undefined
  criteria?: readonly { id?: string | undefined; label?: string | undefined }[] | undefined
  iterationDiff?: IterationDiffReport | null | undefined
  posture?: StudioPosture | undefined
  errors?: readonly string[] | undefined
}

/** Shared props passed to every registered Cockpit Studio simulation lab component. */
export interface StudioLabProps {
  t: Translator
  studio?: StudioData | null | undefined
  basisMap?: Readonly<Record<string, StudioBasisItem>> | undefined
  sourceMap?: Readonly<Record<string, StudioSourceItem>> | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  openDocument?: OpenDocumentFn | undefined
  openResource?: OpenResourceFn | undefined
  inputActions?: InputActions | null | undefined
  openView?: ((view: string, arg: string) => void) | undefined
  draftAck?: DraftAck | undefined
}

/** Component signature for one method-specific Studio lab view. */
export type StudioLabComponent = (props: StudioLabProps) => ReactElement | null

/** Registry entry associating a Studio lab component with its applicability check. */
export interface StudioLabEntry {
  readonly component: StudioLabComponent
  readonly hasData: (studio?: StudioData | null) => boolean
}

export interface CaseRunRow {
  slug?: string | undefined
  path: string
  phase?: string | undefined
  status?: string | undefined
  pending?: string | undefined
  ready?: boolean | string | undefined
  question?: string | null | undefined
  recommendation?: string | undefined
  updatedAt?: string | undefined
  session?: string | undefined
  sessionId?: string | undefined
  isRun?: boolean | undefined
  error?: string | undefined
  legacyRun?: boolean | undefined
}

export interface CaseWorkspaceGroupRow {
  path?: string | undefined
  isWorkspace?: boolean | undefined
  isDefaultWorkspace?: boolean | undefined
  error?: string | undefined
  legacyRun?: boolean | undefined
  runs?: readonly CaseRunRow[] | undefined
}

export interface JoinedCaseItem {
  workspace: WorkspaceItem
  row: CaseRunRow
}

export interface RunSettings {
  pace?: string | undefined
  pace_text?: string | undefined
  evidence?: string | undefined
  evidence_text?: string | undefined
  output?: string | undefined
  output_text?: string | undefined
  locale?: string | undefined
  [key: string]: string | undefined
}

export interface SettingsViewState {
  loading: boolean
  settings: RunSettings | null
  persisted?: RunSettings | null | undefined
  error: string | null
  unavailable: string | null
  saving: boolean
  saved: boolean
  saveError: string | null
  failedDraft: RunSettings | null
  failedPatch: Partial<RunSettings> | null
  localeError: string | null
}

export interface OpenDocumentFn {
  (sessionId: string, runPath: string, relPath: string): boolean
}

export interface OpenResourceFn {
  (address: string, options?: { preferNewPane?: boolean | undefined }): boolean
}

export interface ResumePendingCaseFn {
  (runPath: string | null, hitl: { type: string; question: string }): Promise<unknown> | void
}

export interface HubSectionViewProps {
  t: Translator
  sessionId?: string | undefined
  cwd?: string | undefined
  embedded?: boolean | undefined
  locale?: LocaleGetter | undefined
  localeSubscribe?: LocaleSubscriber | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  inputActions?: InputActions | undefined
  openDocument?: OpenDocumentFn | undefined
  openResource?: OpenResourceFn | undefined
  openView?: ((view: string, arg: string) => void) | undefined
  draftAck?: DraftAck | undefined
  onUseDefaultWorkspace?: (() => Promise<unknown> | void) | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
  onOpenCases?: (() => void) | undefined
}

/** In-panel acknowledgement that a draft was handed to the composer (no view jump). */
export interface DraftAck {
  readonly filled: boolean
  readonly onFilled: () => void
}

export interface BriefPreviewRenderProps {
  t: Translator
  p: ProjectionData
  syncStale?: boolean | undefined
  cwd: string
  sessionId: string | null
  preferRunHref?: boolean | undefined
  mode?: 'desk' | 'preview' | undefined
  readonly?: boolean | undefined
  studio?: StudioData | null | undefined
  studioError?: string | null | undefined
  locale?: string | undefined
  wsConnected?: boolean | undefined
  userQuestions?: UserQuestionLiveState | null | undefined
  stayInDesk?: boolean | undefined
  openDocument?: OpenDocumentFn | undefined
  openView?: ((view: string, arg: string) => void) | undefined
  inputActions?: InputActions | null | undefined
  draftAck?: DraftAck | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
  onRevealQuestion?: ((sessionId: string, callId?: string) => boolean) | undefined
}

export interface ClientPluginContext {
  locale: {
    bind: (ns: string) => Translator
    register: (ns: string, dicts: { zh: Record<string, string>; en: Record<string, string> }) => () => void
    getLocale?: (() => { active?: string | undefined; id?: string | undefined } | null) | undefined
    subscribe?: ((listener: () => void) => () => void) | undefined
  }
  effect: (fn: () => (() => void) | void, label?: string) => void
  slots: {
    inject: (name: string, fn: () => () => void) => () => void
    register: (meta: Record<string, unknown>, comp: unknown) => () => void
  }
  sidebarRightTabs: {
    register: (tab: Record<string, unknown>) => () => void
  }
  sidebarRight: SidebarRightService
  sessions?: SessionsService | undefined
  workspaces?: WorkspacesService | undefined
  layout?: {
    selectPanel?: ((id: string | null) => void) | undefined
    panelInfo?: { getSnapshot: () => { activePanelId: string | null } }
  } | undefined
  uiWorkspace?: {
    openSession?: ((id: string) => void) | undefined
    openWorkspace?: (
    (id?: string, beforeOpen?: (sid: string) => void, opts?: Record<string, unknown>) => Promise<unknown> | void
  ) | undefined
    startSession?: ((wsId?: string, opts?: Record<string, unknown>) => Promise<unknown> | void) | undefined
    pickDirectory?: (() => Promise<string | null> | string | null) | undefined
  } | undefined
  conversation?: {
    blocks?: { set: (id: string, value: ComposerBlockState | undefined) => void } | undefined
    resolveDraftAttachments?: ((ids: readonly string[]) => readonly DraftAttachment[]) | undefined
    input?: {
      requestDraftInitialization?: (
        binding: unknown,
        options: {
          prompt?: string | undefined
          clearPreviousDraft?: boolean | undefined
          whenDraftExists?: 'replace' | 'append' | 'keep' | undefined
        },
      ) => 'applied' | 'preserved' | 'blocked'
    } | undefined
  } | undefined
  get?: ((name: string) => unknown) | undefined
  inject?: ((deps: readonly string[], fn: (scope: ClientPluginContext) => void) => void) | undefined
  on?: ((event: string, fn: () => void) => () => void) | undefined
}

export interface HeroOptionsSlotProps {
  t: Translator
  sessionId?: string | undefined
  session?: SessionSummary | undefined
  cwd?: string | undefined
  workspaces?: WorkspacesService | undefined
  locale?: LocaleGetter | undefined
  localeSubscribe?: LocaleSubscriber | undefined
  remote?: unknown
  resolveRemote?: (() => unknown) | undefined
  hostDefaultPreset?: string | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  useProjection?: ((key: string) => unknown) | undefined
  onOpenCases?: (() => void) | undefined
  onOpenGuide?: (() => boolean) | undefined
  onOpenSettings?: (() => void) | undefined
}

export type HeroOptionsComponent = ComponentType<HeroOptionsSlotProps>

export type ButtonRefLike = RefObject<HTMLButtonElement | null>

export interface CommonStyleProps {
  className?: string | undefined
  style?: CSSProperties | undefined
  children?: ReactNode | undefined
}

export function isArrayOf<T>(value: readonly T[] | null | undefined): value is readonly T[] {
  return Array.isArray(value)
}

export function asList<T>(value: readonly T[] | null | undefined): readonly T[] {
  return isArrayOf(value) ? value : []
}
