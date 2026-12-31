import { useRef, useState, type ReactElement } from 'react'
import { DEFAULT_SIMULATION_METHOD } from '../../shared/methods/types.ts'
import { acceptCasePack } from '../contract/actions.ts'
import { caseQuestion } from '../contract/cases.ts'
import { STUDIO_LAB_HOST_FACTORY } from '../contract/constants.ts'
import {
  DshButton,
  DshDisclosureRow,
  DshHoverCardGroup,
  DshMarkdown,
  DshStateDot,
  PRIMITIVES,
  hasDshPrimitives,
  isHostPrimitive,
} from '../contract/dsh-primitives.tsx'
import { localeOf, nextStepLabel, relativeTime, toneForRecommendation } from '../contract/format.ts'
import {
  AskOptions,
  EvidenceFooter,
  FinalLink,
  LiveStepStrip,
  Meter,
  NotReadyTechDetails,
  Paragraph,
  Section,
  Tag,
  ValidationConditions,
  missingCategoryKey,
} from '../contract/primitives.tsx'
import { deriveStageSpine } from '../contract/stage-spine.ts'
import { fill, reliabilityText, reversibilityLabel, text, tr, trParams } from '../contract/style.ts'
import {
  asList,
  isArrayOf,
  type DissentRow,
  type InputActions,
  type MissingFieldItem,
  type OpenDocumentFn,
  type OpenResourceFn,
  type ProjectionBlocker,
  type ProjectionData,
  type RedTeamRow,
  type RenderFactorySlotFn,
  type ResumePendingCaseFn,
  type StudioData,
  type StudioLabProps,
  type StudioScenarioRow,
  type StudioSourceItem,
  type TagTone,
  type Translator,
  type UserQuestionLiveState,
} from '../contract/types.ts'
import { deriveCaseViewModel, type CaseViewModel } from '../contract/view-model.ts'
import {
  canonicalSeatLabel,
  decisionOptionLabelKey,
  decisionStatusLabelKey,
  decisionTypeLabelKey,
  deriveHeroProvenance,
  deriveTrustProof,
  isSpecimenOfflineProjection,
  trustProofTone,
  type TrustProofStatus,
} from '../contract/trust-proof.ts'
import { BasisRefChip, EvidenceCoverageBar, PanelSpectrumMatrix, ProvenanceBadge, SensitivityTornado } from './charts.tsx'
import { formatWhatIfMetricLabel } from '../contract/what-if-calc.ts'
import { IterationDiffCard } from './iteration-diff-card.tsx'
import { resolveStudioLab } from './studio-labs.tsx'
import studioStyles from './decision-studio.module.css'

export function indexById<T extends { id?: string | undefined }>(items?: readonly T[]): Record<string, T> {
  const map: Record<string, T> = {}
  for (const item of items ?? []) {
    if (item.id) map[item.id] = item
  }
  return map
}

function objectRowsList<T extends object>(raw: unknown): T[] {
  return Array.isArray(raw)
    ? raw.filter((item): item is T => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
    : []
}

/** The unique, order-stable artifact paths named by gate errors (e.g. "human/FEEDBACK.md"). */
export function gateFileNames(errors: readonly string[]): string {
  const names: string[] = []
  for (const line of errors) {
    const name = line.split(':')[0]?.trim() ?? ''
    if (!name || !/^[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(name) || names.includes(name)) continue
    names.push(name)
  }
  return names.join(' · ')
}

/** Localized gate-error line; pathless errors get a generic summary instead of empty parentheses. */
export function gateErrorText(t: Translator, errors: readonly string[]): string {
  const files = gateFileNames(errors)
  return files ? fill(tr(t, 'brief.gateErrors'), { files }) : tr(t, 'brief.gateErrorsNoFile')
}

function activeCompatBannerOf(
  compat?: ProjectionData['pack_compat'],
  terminal?: boolean,
): ProjectionData['pack_compat'] | null {
  if (!compat) return null
  if (compat.status === 'incompatible') return compat
  if (!terminal && (compat.status === 'compatible_drift' || compat.status === 'legacy')) return compat
  return null
}

function isTerminalRun(p: ProjectionData): boolean {
  return p.run?.phase === 'closed' || p.run?.status === 'superseded'
}

function cleanBriefHrefOf(
  runPath: string | null | undefined,
  cwd: string | null | undefined,
  sessionId?: string | null,
  preferRunHref?: boolean,
): string | null {
  if (typeof runPath === 'string' && runPath.startsWith('specimen:')) {
    return `bizsim/final?specimen=${encodeURIComponent(runPath.slice('specimen:'.length))}&format=clean`
  }
  if (sessionId && !preferRunHref) {
    return `bizsim/final?session=${encodeURIComponent(sessionId)}&format=clean`
  }
  const target = (cwd && cwd.trim()) || (runPath && runPath.trim()) || ''
  return target ? `bizsim/final?run=${encodeURIComponent(target)}&format=clean` : null
}

/** Render compatibility and retry-breaker banners for a case view model. */
export function renderCaseCompatBanners(props: {
  t: Translator
  p: ProjectionData
  vm: CaseViewModel
  readonly?: boolean | undefined
}): ReactElement | null {
  return CompatBreakerBanners({
    t: props.t,
    syncStale: props.vm.syncStale,
    compat: props.p.pack_compat,
    breaker: props.p.breaker,
    runPath: props.p.run?.path ?? null,
    readonly: props.readonly,
    terminal: isTerminalRun(props.p),
    canResume: props.vm.canResumeInChat,
  })
}

function humanMissingKeys(missing: readonly MissingFieldItem[]): string[] {
  const seen: Record<string, boolean> = {}
  const keys: string[] = []
  for (const item of missing) {
    const k = missingCategoryKey(item.field)
    if (!seen[k]) {
      seen[k] = true
      keys.push(k)
    }
  }
  return keys.length > 0 ? keys : ['brief.missingOther']
}

function faultTagTone(fault: string): TagTone {
  return (fault === 'corrupt' || fault === 'breaker_tripped' || fault === 'blocked') ? 'danger' : 'warn'
}

function sourceReadinessTone(readiness?: string | null): TagTone {
  if (readiness === 'verified' || readiness === 'evidence_ready') return 'success'
  if (readiness === 'reference_only') return 'warn'
  if (readiness === 'missing') return 'danger'
  return 'neutral'
}

function publishSummaryText(t: Translator, p: ProjectionData): { tone: TagTone; label: string } {
  if (p.run?.status === 'superseded') return { tone: 'neutral', label: tr(t, 'dossier.publishStatus.superseded') }
  const pub = p.publish
  if (isSpecimenOfflineProjection(p) && !pub?.verified) {
    return { tone: 'info', label: tr(t, 'dossier.publishStatus.specimen') }
  }
  if (!pub) return { tone: 'neutral', label: tr(t, 'dossier.publishStatus.draft') }
  if (pub.verified) {
    return { tone: 'success', label: trParams(t, 'dossier.publishStatus.published', { count: String(pub.receiptCount) }) }
  }
  if (pub.acceptedWorkingView) return { tone: 'warn', label: tr(t, 'dossier.publishStatus.acceptedWorkingView') }
  if (pub.closedUnpublished) return { tone: 'warn', label: tr(t, 'dossier.publishStatus.closedUnpublished') }
  return { tone: 'neutral', label: tr(t, 'dossier.publishStatus.draft') }
}

/** Shared callback hooks for rendering dossier links and composer actions. */
export interface DossierActionCallbacks {
  openDocument?: OpenDocumentFn | undefined
  openResource?: OpenResourceFn | undefined
  inputActions?: InputActions | null | undefined
  openView?: ((view: string, arg: string) => void) | undefined
  renderFactorySlot?: RenderFactorySlotFn | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
  onRevealQuestion?: ((sessionId: string, callId?: string) => boolean) | undefined
}

/** Shared props for rendering the full-lifecycle six-section dossier. */
export interface DossierRenderProps extends DossierActionCallbacks {
  t: Translator
  p: ProjectionData
  syncStale?: boolean | undefined
  studio?: StudioData | null | undefined
  studioError?: string | null | undefined
  cwd?: string | undefined
  sessionId?: string | null | undefined
  locale?: string | undefined
  mode?: 'desk' | 'preview' | undefined
  readonly?: boolean | undefined
  preferRunHref?: boolean | undefined
  notReady?: boolean | undefined
  stayInDesk?: boolean | undefined
  wsConnected?: boolean | undefined
  userQuestions?: UserQuestionLiveState | null | undefined
  draftAck?: { filled: boolean; onFilled: () => void } | undefined
}

export function ScenariosTableCard(props: {
  t: Translator
  scenarios?: readonly StudioScenarioRow[] | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  openDocument?: OpenDocumentFn | undefined
}): ReactElement | null {
  const t = props.t
  const scenarios = isArrayOf(props.scenarios) ? props.scenarios : []
  if (scenarios.length === 0) return null
  const openDoc = props.openDocument
  const runPath = props.runPath
  const openScenarios = openDoc && runPath
    ? () => { openDoc(props.sessionId ?? '', runPath, 'scenarios/SCENARIOS.md') }
    : undefined
  return (
    <section className="bsim-card bsim-card--plain">
      <div className="bsim-card-head">
        <div className="bsim-card-title">{tr(t, 'studio.scenariosTitle')}</div>
        {openScenarios
          ? (
            <DshButton type="button" variant="ghost" size="sm" title="scenarios/SCENARIOS.md" onClick={openScenarios}>
              {tr(t, 'doc.scenarios')}
            </DshButton>
          )
          : null}
      </div>
      <div className="bsim-table-wrap">
        <table className="bsim-table">
          <thead>
            <tr>
              <th>{tr(t, 'studio.scenarioCol')}</th>
              <th>{tr(t, 'studio.outputCol')}</th>
              <th>{tr(t, 'view.trigger')}</th>
              <th>{tr(t, 'view.owner')}</th>
            </tr>
          </thead>
          <tbody>
            {scenarios.map((row, idx) => (
              <tr key={`sc-${idx}`}>
                <td><strong>{text(row.scenario, '')}</strong></td>
                <td>{text(row.outputs, text(row.delta, '—'))}</td>
                <td>{text(row.trigger, '—')}</td>
                <td>{text(row.human_owner, '—')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function StudioChatButtons(props: {
  t: Translator
  canChat: boolean
  canResumeInChat: boolean
  canAct: boolean
  resumeHitl: { type: string; question: string } | null
  runPath: string | null
  openView?: ((view: string, arg: string) => void) | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
}): ReactElement {
  const resumeHitl = props.resumeHitl
  return (
    <>
      {props.canChat
        ? (
          <DshButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => { props.openView?.('chat', '') }}
          >
            {tr(props.t, 'studio.backToChat')}
          </DshButton>
        )
        : null}
      {props.canResumeInChat && resumeHitl
        ? (
          <DshButton
            type="button"
            variant="primary"
            size="sm"
            disabled={!props.canAct}
            onClick={() => { void props.onResumePendingCase?.(props.runPath, resumeHitl) }}
          >
            {tr(props.t, 'viewer.resumePendingInChat')}
          </DshButton>
        )
        : null}
    </>
  )
}

function dossierTopbarActions(props: DossierRenderProps, vm: CaseViewModel): ReactElement {
  const { t } = props
  const canChat = !props.readonly && typeof props.openView === 'function'
  const resumeHitl = vm.pendingHitl?.type
    ? { type: vm.pendingHitl.type, question: vm.pendingHitl.question || vm.ask.question || '' }
    : null
  return (
    <div className="bsim-studio-actions">
      <FinalLink
        cwd={props.cwd}
        sessionId={props.sessionId}
        preferRunHref={props.preferRunHref}
        runPath={vm.runPath}
        finalExists={vm.finalExists}
        openDocument={props.openDocument}
        label={tr(t, 'brief.final')}
        failedLabel={tr(t, 'doc.openFailed')}
      />
      {StudioChatButtons({
        t,
        canChat,
        canResumeInChat: vm.canResumeInChat,
        canAct: vm.situation.canAct,
        resumeHitl,
        runPath: vm.runPath,
        openView: props.openView,
        onResumePendingCase: props.onResumePendingCase,
      })}
    </div>
  )
}

function dossierErrorBanners(t: Translator, vm: CaseViewModel): ReactElement {
  return (
    <>
      {vm.degraded ? <div className="bsim-state bsim-state--error">{tr(t, 'brief.degraded')}</div> : null}
      {!vm.degraded && vm.errors.gate.length
        ? (
          <div className="bsim-state bsim-state--error">
            {gateErrorText(t, vm.errors.gate)}
          </div>
        )
        : null}
      {vm.errors.studioLoad ? <div className="bsim-state bsim-state--error">{tr(t, 'studio.loadError')}</div> : null}
      <StudioErrorNotice t={t} errors={vm.errors.studio} />
    </>
  )
}

function blockerMessageKey(b: ProjectionBlocker): string {
  if (b.kind === 'pack_compat') {
    return b.code === 'incompatible' ? 'dossier.blocker.packCompatIncompatible' : 'dossier.blocker.packCompatDrift'
  }
  if (b.kind === 'blocked') return 'dossier.blocker.blocked'
  if (b.kind === 'unreadable') return 'dossier.blocker.unreadable'
  return 'dossier.blocker.default'
}

/** Studio validation failure: localized summary, raw parser detail only on demand. */
export function StudioErrorNotice(props: { t: Translator; errors: readonly string[] }): ReactElement | null {
  if (props.errors.length === 0) return null
  return (
    <div className="bsim-state bsim-state--error">
      {tr(props.t, 'studio.partialError')}
      <details className="bsim-tech" style={{ marginTop: 6, paddingTop: 4, borderTop: 0 }}>
        <summary>{tr(props.t, 'process.techDetail')}</summary>
        <div className={studioStyles.dossierCodeLine} style={{ marginTop: 4 }}>
          {props.errors.join('; ')}
        </div>
      </details>
    </div>
  )
}

function BlockerAlertList(props: {
  t: Translator
  blockers?: readonly ProjectionBlocker[] | undefined
  hasCompatBanner?: boolean | undefined
}): ReactElement | null {
  const list = asList(props.blockers).filter(b => Boolean(b) && !(props.hasCompatBanner && b.kind === 'pack_compat'))
  if (list.length === 0) return null
  return (
    <ul className="bsim-notready-list" style={{ margin: 0 }}>
      {list.map((b, idx) => (
        <li key={`blk-${idx}`} title={b.message}>{tr(props.t, blockerMessageKey(b))}</li>
      ))}
    </ul>
  )
}

function CompatAcceptControl(props: {
  t: Translator
  runPath: string
  disabled?: boolean | undefined
}): ReactElement {
  const { t, runPath, disabled = false } = props
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const onAccept = (): void => {
    if (disabled || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError(null)
    void acceptCasePack(runPath)
      .then(() => {
        busyRef.current = false
        setBusy(false)
      })
      .catch((err: unknown) => {
        busyRef.current = false
        setBusy(false)
        setError(err instanceof Error ? err.message : String(err))
      })
  }
  return (
    <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
      <DshButton variant="primary" size="sm" disabled={busy || disabled} onClick={onAccept}>
        {tr(t, busy ? 'dossier.compatAcceptPending' : 'dossier.compatAcceptAction')}
      </DshButton>
      {error
        ? <span className="bsim-state--error">{trParams(t, 'dossier.compatAcceptFailed', { msg: error })}</span>
        : null}
    </div>
  )
}

export function CompatBreakerBanners(props: {
  t: Translator
  syncStale?: boolean | undefined
  compat?: ProjectionData['pack_compat'] | undefined
  breaker?: ProjectionData['breaker'] | undefined
  runPath?: string | null | undefined
  readonly?: boolean | undefined
  terminal?: boolean | undefined
  canResume?: boolean | undefined
}): ReactElement {
  const { t, syncStale, compat, breaker, runPath, readonly, terminal, canResume } = props
  const compatBanner = activeCompatBannerOf(compat, terminal)
  const sameVersion = Boolean(compatBanner
    && compatBanner.status === 'compatible_drift'
    && compatBanner.recordedVersion !== undefined
    && compatBanner.recordedVersion === compatBanner.installedVersion)
  const canAcceptPack = Boolean(
    !readonly
    && typeof runPath === 'string'
    && runPath.trim() !== ''
    && compatBanner?.recoverable
    && (compatBanner.status === 'compatible_drift' || compatBanner.status === 'legacy'),
  )
  return (
    <>
      {syncStale
        ? <div className="bsim-state bsim-state--error">{tr(t, 'dossier.syncStaleBanner')}</div>
        : null}
      {breaker?.active
        ? (
          <div className="bsim-state bsim-state--error">
            {trParams(t, 'dossier.breakerBanner', {
              sig: breaker.signature,
              count: String(breaker.count),
              threshold: String(breaker.threshold),
            })}
          </div>
        )
        : null}
      {compatBanner
        ? (
          <div className="bsim-state">
            <div>
              {sameVersion
                ? trParams(t, 'dossier.compatBannerSameVersion', {
                  version: compatBanner.recordedVersion ?? tr(t, 'view.unknown'),
                })
                : trParams(t, 'dossier.compatBanner', {
                  recorded: compatBanner.recordedVersion ?? tr(t, 'view.unknown'),
                  installed: compatBanner.installedVersion ?? tr(t, 'view.unknown'),
                })}
            </div>
            {readonly && canResume
              ? <div className="bsim-note">{tr(t, 'dossier.compatReadonlyHint')}</div>
              : null}
            {!canAcceptPack && compatBanner.commands?.[0]
              ? (
                <details className="bsim-tech" style={{ marginTop: 6, paddingTop: 4, borderTop: 0 }}>
                  <summary>{tr(t, 'process.techDetail')}</summary>
                  <div className={studioStyles.dossierCodeLine} style={{ marginTop: 4 }}>
                    {trParams(t, 'dossier.compatCommand', { cmd: compatBanner.commands[0] })}
                  </div>
                </details>
              )
              : null}
            {canAcceptPack && runPath
              ? <CompatAcceptControl t={t} runPath={runPath} disabled={Boolean(syncStale)} />
              : null}
          </div>
        )
        : null}
    </>
  )
}

function DossierNowSection(props: DossierRenderProps & { vm: CaseViewModel }): ReactElement {
  const { t, p, vm } = props
  const sit = vm.situation
  const activeCallId = sit.activeCallId
  const canReveal = Boolean(activeCallId && props.sessionId && props.onRevealQuestion && !props.readonly)
  const missing = asList(p.missing)
  const humanItems = props.notReady ? humanMissingKeys(missing) : []
  const liveSteps = deriveStageSpine(p).steps.filter(s => s.state !== 'n/a')
  const isLiveWaiting = !props.readonly && Boolean(p.run?.phase && p.run.phase !== 'closed') && Boolean(vm.pendingHitl)

  return (
    <section className="bsim-card bsim-card--plain" data-dossier-section="now">
      <div className={studioStyles.dossierSectionHead}>
        <div className="bsim-card-title">{tr(t, 'dossier.now')}</div>
        <div className={studioStyles.dossierTagRow}>
          <Tag tone={sit.owner === 'human' ? 'warn' : 'info'}>{tr(t, `situation.stage.${sit.stage}`, sit.stage)}</Tag>
          <Tag tone={sit.owner === 'human' ? 'warn' : 'neutral'}>{tr(t, `situation.owner.${sit.owner}`, sit.owner)}</Tag>
          {sit.fault !== 'none'
            ? <Tag tone={faultTagTone(sit.fault)}>{tr(t, `situation.fault.${sit.fault}`, sit.fault)}</Tag>
            : null}
        </div>
      </div>

      {renderCaseCompatBanners({ t, p, vm, readonly: props.readonly })}

      <BlockerAlertList
        t={t}
        blockers={p.blockers}
        hasCompatBanner={Boolean(activeCompatBannerOf(p.pack_compat, isTerminalRun(p)))}
      />
      {liveSteps.length > 0 ? <LiveStepStrip t={t} steps={liveSteps} className="bsim-live-steps" /> : null}
      {props.notReady
        ? <p className="bsim-notready-lead">{tr(t, isLiveWaiting ? 'brief.notReadyWaiting' : 'brief.notReadyLead')}</p>
        : null}
      {humanItems.length > 0
        ? (
          <ul className="bsim-notready-list">
            {humanItems.map(key => <li key={key}>{tr(t, key)}</li>)}
          </ul>
        )
        : null}

      {canReveal || (vm.canDraftInComposer && !vm.pendingHitl && props.notReady)
        ? (
          <div className="bsim-notready-actions">
            {canReveal && activeCallId && props.sessionId
              ? (
                <DshButton
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={!sit.canAct}
                  data-reveal-question={activeCallId}
                  onClick={() => { props.onRevealQuestion?.(props.sessionId ?? '', activeCallId) }}
                >
                  {tr(t, 'dossier.revealQuestion')}
                </DshButton>
              )
              : null}
            {vm.canDraftInComposer && !vm.pendingHitl && props.notReady
              ? (
                <DshButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={!sit.canAct}
                  onClick={() => {
                    props.inputActions?.setDraft?.(tr(t, 'brief.notReadyDraft'))
                    if (typeof props.openView === 'function' && !props.stayInDesk) props.openView('chat', '')
                    else props.draftAck?.onFilled()
                  }}
                >
                  {tr(t, 'brief.askInChat')}
                </DshButton>
              )
              : null}
            {props.draftAck?.filled
              ? <span className="bsim-note" role="status" style={{ margin: 0 }}>{tr(t, 'brief.draftReady')}</span>
              : null}
          </div>
        )
        : null}
    </section>
  )
}

function trustDotState(status: TrustProofStatus): string {
  if (status === 'verified') return 'done'
  if (status === 'partial') return 'rework'
  return 'idle'
}

function TrustProofStrip(props: {
  t: Translator
  projection: ProjectionData
  studio?: StudioData | null | undefined
}): ReactElement {
  const { t, projection, studio } = props
  const [open, setOpen] = useState(false)
  const summary = deriveTrustProof(projection, studio)
  return (
    <section className="bsim-trust-strip" data-trust-proof-strip="true" aria-label={tr(t, 'trustProof.stripTitle')}>
      <div className="bsim-trust-row">
        <div className="bsim-trust-pills">
          {summary.items.map(item => (
            <span key={item.id} className="bsim-trust-pill" data-trust-proof={item.id}>
              <DshStateDot state={trustDotState(item.status)} size={6} />
              <strong>{tr(t, item.labelKey)}</strong>
              <Tag tone={trustProofTone(item.status)}>{tr(t, item.statusKey)}</Tag>
            </span>
          ))}
          {summary.isSpecimenOffline
            ? <span className="bsim-trust-pill-note">{tr(t, 'trustProof.specimenOfflineSummary')}</span>
            : null}
        </div>
        <DshButton
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={open}
          onClick={() => { setOpen(prev => !prev) }}
        >
          {tr(t, open ? 'trustProof.collapse' : 'trustProof.expand')}
        </DshButton>
      </div>
      {open
        ? (
          <div className="bsim-trust-drawer" data-trust-proof-drawer="true">
            {summary.items.map(item => (
              <div key={item.id} className="bsim-trust-item">
                <div className="bsim-trust-item-head">
                  <strong>{tr(t, item.labelKey)}</strong>
                  <Tag tone={trustProofTone(item.status)}>{tr(t, item.statusKey)}</Tag>
                </div>
                <div>{trParams(t, item.summaryKey, item.summaryParams ?? {})}</div>
                <div className="bsim-sens-sub">{trParams(t, item.detailKey, item.detailParams ?? {})}</div>
              </div>
            ))}
          </div>
        )
        : null}
    </section>
  )
}

function DossierConclusionSection(props: DossierRenderProps & { vm: CaseViewModel }): ReactElement {
  const { t, p, studio, vm } = props
  const b = p.brief ?? {}
  const call = b.call ?? {}
  const runPath = vm.runPath
  const basisMap = indexById(studio?.basis?.items)
  const sourceMap = indexById(studio?.sources)
  const resolvedMethod = studio?.method ?? p.simulation?.method ?? DEFAULT_SIMULATION_METHOD
  const studioLab = resolveStudioLab(resolvedMethod)
  const hasDirectLab = Boolean(studioLab?.hasData(studio))
  const LabComponent = studioLab?.component ?? null
  const canRenderLab = hasDirectLab || (studioLab === null && typeof props.renderFactorySlot === 'function' && Boolean(studio?.model))
  const recommendation = vm.recommendation ? tr(t, `recommendation.${vm.recommendation}`, vm.recommendation) : null
  const confidence = vm.confidence ? tr(t, `confidence.${vm.confidence}`, vm.confidence) : null
  const heroTone = call.recommendation ? ` bsim-studio-hero--${call.recommendation.replace(/[^a-z_]/gi, '')}` : ''
  const covData = studio?.basis?.counts && (studio.basis.counts.total ?? 0) > 0
    ? studio.basis.counts
    : p.reliability?.evidence
  const criteriaText = isArrayOf(studio?.criteria) && studio.criteria.length
    ? studio.criteria.slice(0, 2).map(c => c.label || c.id).filter(Boolean).join(' · ')
    : tr(t, 'view.none')

  return (
    <div className={studioStyles.dossierBandGrid} data-dossier-section="conclusion">
      <div className="bsim-card-title">{tr(t, 'dossier.conclusion')}</div>
      {vm.canShowRecommendation
        ? (
          <section className={`bsim-studio-hero${heroTone}`}>
            <div>
              <div className="bsim-hero-meta">
                {recommendation ? <Tag tone={toneForRecommendation(call.recommendation)}>{recommendation}</Tag> : null}
                <ProvenanceBadge t={t} kind={deriveHeroProvenance(p, studio)} />
                {confidence
                  ? (
                    <span className="bsim-hero-confidence">
                      {confidence}
                      <Meter level={call.confidence} label={confidence} />
                    </span>
                  )
                  : null}
              </div>
              {hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText)
                ? <DshMarkdown className="bsim-studio-headline" text={text(call.confidence_reason, '')} t={t} />
                : <p className="bsim-studio-headline">{text(call.confidence_reason, '')}</p>}
              {call.trigger
                ? (
                  <p className="bsim-note" style={{ marginTop: 6 }}>
                    <strong>{`${tr(t, 'view.trigger')}: `}</strong>
                    {call.trigger}
                  </p>
                )
                : null}
            </div>
            <div className="bsim-studio-meta-grid">
              <div className="bsim-meta-tile">
                <div className="bsim-meta-k">{tr(t, 'view.owner')}</div>
                <div className="bsim-meta-v">{text(call.owner, '—')}</div>
              </div>
              <div className="bsim-meta-tile">
                <div className="bsim-meta-k">{tr(t, 'view.clock')}</div>
                <div className="bsim-meta-v">{text(call.clock, '—')}</div>
              </div>
              <div className="bsim-meta-tile">
                <div className="bsim-meta-k">{`${tr(t, 'view.reversibility')} · ${tr(t, 'view.review')}`}</div>
                <div className="bsim-meta-v">
                  {[call.reversibility ? reversibilityLabel(t, call.reversibility) : null, call.review_date].filter(Boolean).join(' · ') || '—'}
                </div>
              </div>
              <div className="bsim-meta-tile">
                <div className="bsim-meta-k">{tr(t, 'studio.criteriaTitle')}</div>
                <div className="bsim-meta-v">{criteriaText}</div>
              </div>
              <div className="bsim-meta-tile bsim-meta-tile--full">
                <div className="bsim-meta-k">{`${tr(t, 'process.reliability')}: ${reliabilityText(t, p.reliability)}`}</div>
                <EvidenceCoverageBar t={t} evidence={covData} />
              </div>
            </div>
          </section>
        )
        : <div className="bsim-state">{tr(t, 'dossier.recommendationLocked')}</div>}

      {isArrayOf(b.change) && b.change.length > 0
        ? (
          <section className="bsim-card">
            <div className="bsim-card-head">
              <div className="bsim-card-title">{tr(t, 'view.change')}</div>
            </div>
            <SensitivityTornado
              t={t}
              change={b.change}
              basisMap={basisMap}
              sourceMap={sourceMap}
              sessionId={props.sessionId}
              runPath={runPath}
              openDocument={props.openDocument}
            />
          </section>
        )
        : null}
      {canRenderLab
        ? (() => {
          const labProps: StudioLabProps = {
            t,
            studio: studio ?? {},
            basisMap,
            sourceMap,
            sessionId: props.sessionId,
            runPath,
            openDocument: props.openDocument,
            openResource: props.openResource,
            inputActions: props.readonly || !vm.situation.canAct ? null : props.inputActions,
            openView: props.stayInDesk ? undefined : props.openView,
            draftAck: props.draftAck,
          }
          const directLab = hasDirectLab && LabComponent ? <LabComponent key={runPath || resolvedMethod} {...labProps} /> : null
          return typeof props.renderFactorySlot === 'function'
            ? props.renderFactorySlot(STUDIO_LAB_HOST_FACTORY, {
              method: resolvedMethod,
              labProps,
              fallback: directLab,
            })
            : directLab
        })()
        : null}
    </div>
  )
}

function DossierEvidenceSection(props: DossierRenderProps & { vm: CaseViewModel }): ReactElement {
  const { t, p, studio, vm } = props
  const sources: readonly StudioSourceItem[] = isArrayOf(studio?.sources) ? studio.sources : []
  const basisMap = indexById(studio?.basis?.items)
  const sourceMap = indexById(sources)
  const covData = studio?.basis?.counts && (studio.basis.counts.total ?? 0) > 0
    ? studio.basis.counts
    : p.reliability?.evidence
  const research = p.research
  const isSpecimenOffline = isSpecimenOfflineProjection(p)
  return (
    <div className={studioStyles.dossierBandGrid} data-dossier-section="evidence">
      <div className="bsim-card-title">{tr(t, 'dossier.evidence')}</div>
      <section className="bsim-card bsim-card--plain">
        {covData
          ? (
            <EvidenceCoverageBar
              t={t}
              evidence={covData}
              items={studio?.basis?.items}
              sourceMap={sourceMap}
              sessionId={props.sessionId}
              runPath={vm.runPath}
              openDocument={props.openDocument}
            />
          )
          : null}
        {sources.length > 0
          ? (
            <ul className="bsim-notready-list" style={{ marginTop: 8 }}>
              {sources.map(src => (
                <li key={src.id} className={studioStyles.dossierTagRow}>
                  <span>{`${src.id}: ${text(src.locator, src.kind ?? '')}`}</span>
                  {src.readiness
                    ? (
                      <Tag tone={sourceReadinessTone(src.readiness)}>
                        {tr(t, `dossier.sourceReadiness.${src.readiness}`, src.readiness)}
                      </Tag>
                    )
                    : null}
                </li>
              ))}
            </ul>
          )
          : null}
        {research && research.status !== 'absent'
          ? (
            <p className="bsim-note" style={{ marginTop: 6 }}>
              <strong>{`${tr(t, 'dossier.researchTitle')}: `}</strong>
              {trParams(t, 'dossier.researchSummary', {
                status: research.status,
                urls: String(research.urlCount),
                approved: tr(t, research.approved ? 'dossier.researchApproved' : 'dossier.researchUnapproved'),
              })}
            </p>
          )
          : null}
      </section>
      <PanelSpectrumMatrix
        t={t}
        verdicts={studio?.verdicts}
        basisMap={basisMap}
        sourceMap={sourceMap}
        sessionId={props.sessionId}
        runPath={vm.runPath}
        readonlySpecimen={isSpecimenOffline}
        openDocument={props.openDocument}
        openResource={props.openResource}
      />
      <ScenariosTableCard
        t={t}
        scenarios={studio?.scenarios}
        sessionId={props.sessionId}
        runPath={vm.runPath}
        openDocument={props.openDocument}
      />
    </div>
  )
}

function DossierAgainstGapsSection(props: DossierRenderProps & { vm: CaseViewModel }): ReactElement {
  const { t, p, studio, vm } = props
  const b = p.brief ?? {}
  const basisMap = indexById(studio?.basis?.items)
  const sourceMap = indexById(studio?.sources)
  const dissentItems = objectRowsList<DissentRow>(b.against?.dissent).map(item => (
    `${tr(t, 'brief.againstDissent')} ${canonicalSeatLabel(t, item.lens)}: ${text(item.claim, '')} — `
      + `${tr(t, 'view.resolve', 'resolve')}: ${text(item.what_would_resolve, text(item.resolved_by, tr(t, 'view.none')))}`
  ))
  const redTeamItems = objectRowsList<RedTeamRow>(b.against?.red_team).map(item => (
    `${tr(t, 'brief.againstRedTeam')}: ${text(item.failure_mode, '')} — ${tr(t, 'view.kill', 'kill')}: ${text(item.kill_criterion, '')}`
  ))
  const againstItems = dissentItems.concat(redTeamItems)
  const cands = p.candidates
  return (
    <div className={studioStyles.dossierBandGrid} data-dossier-section="against">
      <div className="bsim-card-title">{tr(t, 'dossier.against')}</div>
      <div className="bsim-studio-grid-2">
        <section className="bsim-card bsim-card--plain">
          <div className="bsim-card-title" style={{ marginBottom: 8 }}>{tr(t, 'view.crux')}</div>
          {(b.crux ?? []).length
            ? (b.crux ?? []).map((item, idx) => (
              <div key={`crux-${idx}`} className="bsim-crux">
                <div className={studioStyles.dossierTagRow}>
                  <span className="bsim-crux-claim">{`${text(item.claim, '')} — ${text(item.why, '')}`}</span>
                  {item.status
                    ? <Tag tone={item.status === 'verified' ? 'success' : 'warn'}>{tr(t, `dossier.cruxStatus.${item.status}`, item.status)}</Tag>
                    : null}
                </div>
                {item.falsifier
                  ? <div className="bsim-note">{`${tr(t, 'dossier.cruxFalsifier')}: ${item.falsifier}`}</div>
                  : null}
                {(item.refs ?? []).map(refId => (
                  <BasisRefChip
                    key={refId}
                    t={t}
                    refId={refId}
                    basisMap={basisMap}
                    sourceMap={sourceMap}
                    sessionId={props.sessionId}
                    runPath={vm.runPath}
                    openDocument={props.openDocument}
                  />
                ))}
              </div>
            ))
            : <Paragraph muted>{tr(t, 'view.none')}</Paragraph>}
        </section>
        <section className="bsim-card bsim-card--plain">
          <div className="bsim-card-title" style={{ marginBottom: 8 }}>{tr(t, 'view.against')}</div>
          {againstItems.length
            ? againstItems.map((line, idx) => <Paragraph key={`ag-${idx}`}>{line}</Paragraph>)
            : <Paragraph muted>{tr(t, 'view.none')}</Paragraph>}
        </section>
      </div>
      <section className="bsim-card bsim-card--plain">
        <Section title={tr(t, 'view.gaps')}>
          {(b.gaps ?? []).length
            ? (b.gaps ?? []).map((item, idx) => (
              <Paragraph key={`gap-${idx}`}>
                {`${text(item.gap, '')}${item.critical ? ` (${tr(t, 'process.critical', 'critical')})` : ''} — ${text(item.owner, '')} / ${text(item.route, '')} / ${text(item.due, '')}${item.impact ? ` · ${tr(t, 'dossier.gapImpact')}: ${item.impact}` : ''}`}
              </Paragraph>
            ))
            : <Paragraph muted>{tr(t, 'view.none')}</Paragraph>}
        </Section>
        <Section title={tr(t, 'view.instrument')}>
          <Paragraph muted>{text(b.instrument?.not_done, tr(t, 'view.none'))}</Paragraph>
        </Section>
        <ValidationConditions t={t} conditions={vm.conditions} />
      </section>
      {cands && (cands.comparisonSet.length > 0 || cands.items.length > 0)
        ? (
          <section className="bsim-card bsim-card--plain">
            <div className={studioStyles.dossierSectionHead}>
              <div className="bsim-card-title">{tr(t, 'dossier.candidatesTitle')}</div>
              <Tag tone={cands.retryExhausted ? 'danger' : 'neutral'}>
                {trParams(t, 'dossier.candidatesRound', { round: String(cands.retryRound) })}
              </Tag>
            </div>
            <ul className="bsim-notready-list">
              {cands.items.map((c) => {
                const checkCount = trParams(t, 'dossier.candidateChecks', { count: String(c.pevCount) })
                return (
                  <li key={c.id}>
                    {`${c.id}${c.inSet ? ' ★' : ''} · ${checkCount} · ${text(c.latestVerdict, tr(t, 'view.none'))}`}
                  </li>
                )
              })}
            </ul>
          </section>
        )
        : null}
    </div>
  )
}

function hasCriticalOpenOf(vm: CaseViewModel): boolean {
  return vm.conditions.some(
    c => (c.severity ?? '').toLowerCase() === 'critical'
      && ['open', 'unsatisfied', 'pending'].includes((c.status ?? '').toLowerCase()),
  )
}

function decisionRowStatusTone(status: string): TagTone {
  const norm = status.toLowerCase()
  if (norm === 'confirmed' || norm === 'adopted') return 'success'
  if (norm === 'rejected' || norm === 'blocked') return 'danger'
  if (norm === 'pending') return 'warn'
  return 'neutral'
}

function DossierDecisionSection(props: DossierRenderProps & { vm: CaseViewModel }): ReactElement {
  const { t, p, vm } = props
  const ask = vm.ask
  const canChat = !props.readonly && typeof props.openView === 'function'
  const resumeHitl = vm.pendingHitl?.type
    ? { type: vm.pendingHitl.type, question: vm.pendingHitl.question || ask.question || '' }
    : null
  const decisions = asList(p.decisions)
  const feedbackNotes = p.feedback_notes
  const notDone = text(p.brief?.instrument?.not_done, '')
  const hasCriticalOpen = hasCriticalOpenOf(vm)
  const hasAdoptOption = asList(ask.options).some(opt => opt.protocol_option === 'adopt')

  return (
    <section className="bsim-card bsim-ask" data-dossier-section="decision">
      <div className={studioStyles.dossierSectionHead}>
        <div className="bsim-card-title">{tr(t, 'dossier.decision')}</div>
        {!(isSpecimenOfflineProjection(p) && vm.situation.pendingQuestionState === 'none')
          ? (
            <Tag
              tone={vm.situation.pendingQuestionState === 'open' || vm.situation.pendingQuestionState === 'continued'
                ? 'warn'
                : 'neutral'}
            >
              {tr(t, `dossier.questionState.${vm.situation.pendingQuestionState}`)}
            </Tag>
          )
          : null}
      </div>
      {p.ask?.hitl?.type
        ? (
          <div className="bsim-hitl-cue">
            <Tag tone="warn">
              {p.ask.hitl.type === 'blocked' ? tr(t, 'hitl.blocked') : tr(t, `hitl.${p.ask.hitl.type}`, p.ask.hitl.type)}
            </Tag>
            {p.ask.hitl.type !== 'blocked'
              ? <span className="bsim-note" style={{ margin: 0 }}>{tr(t, 'brief.hitlFocus')}</span>
              : null}
          </div>
        )
        : null}
      <div className="bsim-ask-banner">
        <div style={{ flex: '1 1 320px' }}>
          <p className="bsim-ask-question">{text(ask.question, '')}</p>
          {p.ask?.hitl?.type === 'blocked' || p.legacy
            ? null
            : <AskOptions t={t} ask={ask} expanded footnote={props.readonly || ask.recorded ? null : tr(t, 'view.answerInComposer')} />}
          {hasCriticalOpen || notDone
            ? (
              <div className="bsim-decision-boundary" data-decision-boundary="true">
                {hasCriticalOpen
                  ? (
                    <div className="bsim-state bsim-state--error" style={{ margin: 0 }}>
                      {tr(t, 'dossier.criticalOpenBlocksAdopt')}
                      {hasAdoptOption ? ` ${tr(t, 'dossier.decisionAdoptLockedHint')}` : ''}
                    </div>
                  )
                  : null}
                {notDone
                  ? (
                    <div className="bsim-note" style={{ margin: 0 }}>
                      <strong>{`${tr(t, 'dossier.decisionBoundaryTitle')}: `}</strong>
                      {notDone}
                    </div>
                  )
                  : null}
              </div>
            )
            : null}
          <p className="bsim-next">
            <strong>{`${tr(t, 'brief.next')}: `}</strong>
            {nextStepLabel(t, p)}
          </p>
        </div>
        {StudioChatButtons({
          t,
          canChat,
          canResumeInChat: vm.canResumeInChat,
          canAct: vm.situation.canAct,
          resumeHitl,
          runPath: vm.runPath,
          openView: props.openView,
          onResumePendingCase: props.onResumePendingCase,
        })}
      </div>
      {decisions.length > 0
        ? (
          <div style={{ marginTop: 8 }}>
            <div className="bsim-note" style={{ margin: 0, fontWeight: 600 }}>{tr(t, 'dossier.ledgerTitle')}</div>
            <ul className="bsim-decision-ledger">
              {decisions.map((row) => {
                const badgeTitle = row.call_id
                  ? trParams(t, 'dossier.decisionCallTooltip', { callId: row.call_id })
                  : row.id
                const typeLabel = tr(t, decisionTypeLabelKey(row.type), row.type)
                const optionLabel = tr(t, decisionOptionLabelKey(row.option), row.option)
                const statusLabel = tr(
                  t,
                  decisionStatusLabelKey(row.status),
                  tr(t, `hitl.status.${row.status}`, row.status),
                )
                return (
                  <li key={row.id} className="bsim-decision-row">
                    <span>{typeLabel}</span>
                    <span className="bsim-sens-sub">·</span>
                    <strong>{optionLabel}</strong>
                    <Tag tone={decisionRowStatusTone(row.status)}>{statusLabel}</Tag>
                    <span className="bsim-decision-badge" title={badgeTitle}>{row.id}</span>
                  </li>
                )
              })}
            </ul>
          </div>
        )
        : null}
      {p.lineage && p.lineage.rerunCount > 0
        ? (
          <p className="bsim-note" style={{ marginTop: 6 }}>
            {trParams(t, 'dossier.rerunLineage', {
              iteration: String(p.lineage.iteration),
              count: String(p.lineage.rerunCount),
            })}
          </p>
        )
        : null}
      {feedbackNotes && feedbackNotes.count > 0
        ? (
          <div title="human/FEEDBACK.md">
            <DshDisclosureRow title={trParams(t, 'dossier.feedbackNotesSummary', { count: String(feedbackNotes.count) })}>
              <ul className="bsim-notready-list">
                {feedbackNotes.entries.map(item => (
                  <li key={`fb-${item.index}`}>{`[${item.source}/${item.route}] ${item.text}`}</li>
                ))}
              </ul>
            </DshDisclosureRow>
          </div>
        )
        : null}
    </section>
  )
}

function DossierDeliverySection(props: DossierRenderProps & { vm: CaseViewModel }): ReactElement {
  const { t, p, vm } = props
  const pub = publishSummaryText(t, p)
  const locale = localeOf({ locale: props.locale })
  const asOf = p.observed_at ?? p.run?.as_of ?? null
  const asOfText = relativeTime(asOf, locale) ?? text(asOf, '—')
  return (
    <section className="bsim-card bsim-card--plain" data-dossier-section="delivery">
      <div className={studioStyles.dossierSectionHead}>
        <div className="bsim-card-title">{tr(t, 'dossier.delivery')}</div>
        <Tag tone={pub.tone}>{pub.label}</Tag>
      </div>
      <div>
        <span className="bsim-note">{`${tr(t, 'view.source')}: ${(p.provenance?.sources ?? []).join(', ')}`}</span>
        <span className="bsim-note" style={{ marginLeft: 12 }} title="D-ID">
          {`${tr(t, 'view.settledJudgments')}: ${String(p.audit ? (p.audit.dids ?? 0) : 0)}`}
        </span>
        <span className="bsim-note" style={{ marginLeft: 12 }} title="DEC">
          {`${tr(t, 'view.recordedDecisions')}: ${String(p.audit ? (p.audit.decisions ?? 0) : 0)}`}
        </span>
        <EvidenceFooter
          t={t}
          cwd={props.cwd}
          sessionId={props.sessionId}
          preferRunHref={props.preferRunHref}
          runPath={vm.runPath}
          finalExists={props.notReady || props.mode === 'preview' ? vm.finalExists : false}
          openDocument={props.openDocument}
          finalLabel={tr(t, 'brief.final')}
          steps={p.process?.steps}
        />
        {(() => {
          const cleanHref = vm.finalExists
            ? cleanBriefHrefOf(vm.runPath, props.cwd, props.sessionId, props.preferRunHref)
            : null
          return cleanHref
            ? (
              <div style={{ marginTop: 6 }}>
                <a className="bsim-link" target="_blank" rel="noreferrer" href={cleanHref}>
                  {tr(t, 'dossier.cleanBriefLink')}
                </a>
              </div>
            )
            : null
        })()}
      </div>
      <DshDisclosureRow title={tr(t, 'dossier.provenanceToggle')}>
        <div className={studioStyles.dossierCodeLine} title={text(p.run?.id, '') || undefined}>
          {[
            p.run?.revision !== undefined ? `rev ${p.run.revision}` : '',
            p.simulation?.method ?? '',
            p.pack_compat?.status ? `pack:${p.pack_compat.status}` : '',
            asOfText,
          ].filter(Boolean).join(' · ')}
        </div>
        <NotReadyTechDetails t={t} missing={p.missing} />
      </DshDisclosureRow>
    </section>
  )
}

/**
 * Full-lifecycle six-section dossier shared across `DecisionView` (ready & not_ready) and readonly `preview` surfaces.
 */
export function FullLifecycleDossier(props: DossierRenderProps): ReactElement {
  const { t, p, studio } = props
  const vm = deriveCaseViewModel({
    projection: p,
    syncStale: props.syncStale,
    allowImplicitReadiness: !props.notReady && props.mode !== 'preview',
    studioDetail: studio,
    studioError: props.studioError,
    readonly: props.readonly,
    wsConnected: props.wsConnected,
    userQuestions: props.userQuestions,
    inputActions: props.inputActions,
    onResumePendingCase: props.onResumePendingCase,
  })
  const asOf = p.run?.as_of ?? null
  const asOfText = relativeTime(asOf, props.locale || 'zh') ?? text(asOf, '—')
  const showTopActions = props.mode !== 'preview'
  const secProps = { ...props, vm }
  const metricLabels: Record<string, string> = {}
  for (const d of studio?.model?.derived ?? []) {
    if (d.metric_id) {
      metricLabels[d.metric_id] = formatWhatIfMetricLabel(t, {
        metric_id: d.metric_id,
        formula_ref: d.formula_ref,
        label: d.label ?? '',
      })
    }
  }
  const hideSpecimenZeroDiff = isSpecimenOfflineProjection(p) && (studio?.iterationDiff?.from ?? 0) === 0

  return (
    <DshHoverCardGroup className={`bsim-studio ${studioStyles.studioSurface}`}>
      {dossierErrorBanners(t, vm)}
      {props.mode === 'preview'
        ? (
          <div className="bsim-studio-titlewrap">
            <time className="bsim-note" dateTime={asOf ?? undefined} title={asOf ?? undefined} style={{ margin: 0 }}>
              {`${tr(t, 'brief.updated')} ${asOfText}`}
            </time>
          </div>
        )
        : (
          <div className="bsim-studio-topbar">
            <div className="bsim-studio-titlewrap">
              <strong title={text(p.run?.id, '') || undefined}>
                {`${tr(t, 'view.decision')} · ${p.run ? caseQuestion(t, p.run.question) : ''}`}
              </strong>
              <time className="bsim-note" dateTime={asOf ?? undefined} title={asOf ?? undefined} style={{ margin: 0 }}>
                {`${tr(t, 'brief.updated')} ${asOfText}`}
              </time>
            </div>
            {showTopActions ? dossierTopbarActions(props, vm) : null}
          </div>
        )}

      <TrustProofStrip t={t} projection={p} studio={studio} />
      {DossierNowSection(secProps)}
      {!hideSpecimenZeroDiff
        ? IterationDiffCard({
          t,
          iteration: typeof p.run?.iteration === 'number' ? p.run.iteration : (studio?.iterationDiff?.to ?? 0),
          diff: studio?.iterationDiff,
          metricLabels,
        })
        : null}
      {DossierConclusionSection(secProps)}
      {DossierEvidenceSection(secProps)}
      {DossierAgainstGapsSection(secProps)}
      {DossierDecisionSection(secProps)}
      {DossierDeliverySection(secProps)}
    </DshHoverCardGroup>
  )
}

/** Shared prop adapter mapping `BriefPreviewRenderProps` into `FullLifecycleDossier`. */
export function renderFullDossier(
  props: Omit<DossierRenderProps, 'p'> & { p?: ProjectionData | null | undefined },
): ReactElement {
  return FullLifecycleDossier({ ...props, p: props.p ?? {} })
}
