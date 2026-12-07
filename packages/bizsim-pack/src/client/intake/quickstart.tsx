import { useEffect, useState, type ReactElement } from 'react'
import { BizSimMark } from '../contract/brand.tsx'
import { DshButton, dshIcon } from '../contract/dsh-primitives.tsx'
import { useDefaultWorkspaceName } from '../contract/format.ts'
import {
  canShowBlankIntake,
  clearHeroLeadActive,
  clearIntakeState,
  intakeErrorKey,
  isDshDefaultWorkspacePath,
  resetIntakeState,
  resolveLeadAgentPreset,
  setHeroLeadActive,
  setIntakeError,
  setOptionalRemote,
  setQuickstartGuideActive,
  useIntakeState,
  usePresetViewSubscriptions,
  useSessionBlankMeta,
  type ImportFolderOptions,
  type IntakeState,
  type RemoteAgentPresetsLike,
} from '../contract/intake-actions.tsx'
import { heroPaceLabel } from '../contract/settings-labels.ts'
import { useLocaleValue, useRunSettings } from '../contract/settings.ts'
import { onStoreReset, useCases } from '../contract/store.ts'
import { fill, tr } from '../contract/style.ts'
import {
  asList,
  isArrayOf,
  type ComposerBlockState,
  type DraftAttachment,
  type HeroOptionsSlotProps,
  type InputActions,
  type InputSnapshot,
  type SessionSummary,
  type SessionsSnapshot,
  type Translator,
} from '../contract/types.ts'

let dismissedBySession: Record<string, boolean> = {}

export function resetQuickstartState(): void {
  dismissedBySession = {}
  resetIntakeState()
}

export { setOptionalRemote }

onStoreReset(resetQuickstartState)

function attachmentName(att: DraftAttachment): string {
  if (typeof att.file?.name === 'string') return att.file.name
  return att.name || att.filename || att.fileName || att.path || ''
}

const EXCEL_FILE_RE = /\.(xlsx|xls|xlsm|xlsb|csv)$/i
const NARRATIVE_PLAN_RE = /\.(pdf|pptx|docx|md|markdown|txt)$/i
const RESUME_CASE_DRAFT_RE = /runs[/\\](?![._])[^/\\\s)\uFF09]+/i

function hasExcelAttachment(
  attachments: readonly DraftAttachment[] | null | undefined,
  draft: string,
  inboxReady: boolean,
): boolean {
  if (inboxReady) return false
  if (isArrayOf(attachments) && attachments.length > 0) {
    const hasExcel = attachments.some(att => EXCEL_FILE_RE.test(attachmentName(att)))
    if (!hasExcel) return false
    const hasNarrative = attachments.some(att => NARRATIVE_PLAN_RE.test(attachmentName(att)))
    return !hasNarrative
  }
  return /\b[^\s]+\.(xlsx|xls)\b/i.test(draft)
    && !/\b[^\s]+\.(pdf|pptx|docx|md|markdown|txt)\b/i.test(draft)
}

function hasAnyAttachment(
  input: InputSnapshot | null | undefined,
  resolvedAttachments: readonly DraftAttachment[] | null,
  hookAttCount: number,
): boolean {
  if (isArrayOf(resolvedAttachments) && resolvedAttachments.length > 0) return true
  if (input && isArrayOf(input.attachments) && input.attachments.length > 0) return true
  if (input && isArrayOf(input.attachmentIds) && input.attachmentIds.length > 0) return true
  return hookAttCount > 0
}

function triggerWorkspaceSwitch(sid: string, onUseDefaultWorkspace?: () => Promise<unknown> | void): void {
  if (typeof onUseDefaultWorkspace !== 'function') return
  try {
    void Promise.resolve(onUseDefaultWorkspace())
      .then(() => { clearIntakeState(sid) })
      .catch((err: unknown) => {
        setIntakeError(sid, 'workspace-switch', err instanceof Error ? err.message : String(err))
      })
  } catch (err: unknown) {
    setIntakeError(sid, 'workspace-switch', err instanceof Error ? err.message : String(err))
  }
}

function switchWorkspaceLabel(t: Translator, defaultWsName: string): string {
  if (!defaultWsName || defaultWsName === 'default-bsim-workspace') {
    return tr(t, 'intake.switchWorkspace')
  }
  return fill(tr(t, 'intake.switchWorkspaceNamed'), { name: defaultWsName })
}

function renderCueBanner(props: {
  t: Translator
  intake: IntakeState | null
  sid: string
  dismissed: boolean
  isDefaultWs: boolean
  defaultWsName: string
  onUseDefaultWorkspace?: (() => Promise<unknown> | void) | undefined
  excelWarn: boolean
  hasDoc: boolean
  hasDraft: boolean
}): ReactElement | null {
  const { t, intake, sid, isDefaultWs, defaultWsName } = props
  if (intake && (intake.status === 'picking' || intake.status === 'importing')) {
    return (
      <div className="bsim-intake-cue">
        <span>{tr(t, intake.status === 'picking' ? 'cases.picking' : 'intake.importing')}</span>
      </div>
    )
  }
  if (intake?.status === 'error') {
    const errKey = intakeErrorKey(intake.errorCode)
    const msg = errKey === 'intake.err.generic'
      ? fill(tr(t, errKey), { detail: intake.errorMessage })
      : tr(t, errKey)
    const showSwitch = (intake.errorCode === 'dsh-default-workspace' || isDefaultWs)
      && typeof props.onUseDefaultWorkspace === 'function'
    return (
      <div className="bsim-intake-cue bsim-intake-cue--warn">
        <span>{msg}</span>
        <div className="bsim-intake-actions">
          {showSwitch
            ? (
              <DshButton
                variant="primary"
                size="sm"
                onClick={() => { triggerWorkspaceSwitch(sid, props.onUseDefaultWorkspace) }}
              >
                {switchWorkspaceLabel(t, defaultWsName)}
              </DshButton>
            )
            : null}
          <DshButton variant="ghost" size="sm" onClick={() => { clearIntakeState(sid) }}>
            {tr(t, 'intake.importClear')}
          </DshButton>
        </div>
      </div>
    )
  }
  if (isDefaultWs && typeof props.onUseDefaultWorkspace === 'function') {
    return (
      <div className="bsim-intake-cue bsim-intake-cue--warn">
        <span>{tr(t, 'intake.cue.defaultWorkspace')}</span>
        <DshButton
          variant="primary"
          size="sm"
          onClick={() => { triggerWorkspaceSwitch(sid, props.onUseDefaultWorkspace) }}
        >
          {switchWorkspaceLabel(t, defaultWsName)}
        </DshButton>
      </div>
    )
  }
  if (intake?.status === 'ready') {
    const res = intake.result
    const sum = res.summary ?? {}
    const parts = [fill(tr(t, 'intake.importReady'), { name: res.sourceName ?? '', converted: sum.converted ?? 0 })]
    if ((sum.scannedPdf ?? 0) > 0) parts.push(fill(tr(t, 'intake.importScanned'), { count: sum.scannedPdf ?? 0 }))
    if ((sum.skipped ?? 0) > 0) parts.push(fill(tr(t, 'intake.importSkipped'), { count: sum.skipped ?? 0 }))
    return (
      <div className="bsim-intake-cue bsim-intake-cue--ready">
        <span>{parts.join(' · ')}</span>
        <DshButton variant="ghost" size="sm" onClick={() => { clearIntakeState(sid) }}>
          {tr(t, 'intake.importClear')}
        </DshButton>
      </div>
    )
  }
  if (props.dismissed) return null
  if (props.excelWarn) {
    return <div className="bsim-intake-cue bsim-intake-cue--warn"><span>{tr(t, 'intake.cue.excelWarn')}</span></div>
  }
  if (props.hasDoc && !props.hasDraft) {
    return <div className="bsim-intake-cue bsim-intake-cue--ready"><span>{tr(t, 'intake.cue.docReady')}</span></div>
  }
  if (props.hasDraft && !props.hasDoc) {
    return <div className="bsim-intake-cue"><span>{tr(t, 'intake.cue.ideaOnly')}</span></div>
  }
  return null
}

export function QuickstartDock(props: {
  t?: Translator | undefined
  sessionId?: string | undefined
  session?: SessionSummary | undefined
  cwd?: string | undefined
  input?: InputSnapshot | undefined
  inputActions?: InputActions | undefined
  composerBlock?: ComposerBlockState | undefined
  hostDefaultPreset?: string | undefined
  remote?: RemoteAgentPresetsLike | undefined
  resolveRemote?: (() => RemoteAgentPresetsLike | undefined) | undefined
  resolveDraftAttachments?: ((ids: readonly string[]) => readonly DraftAttachment[]) | undefined
  onImportFolder?: ((opts: ImportFolderOptions) => void) | undefined
  onOpenCases?: (() => void) | undefined
  onUseDefaultWorkspace?: (() => Promise<unknown> | void) | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  useInput?: (<R>(selector: (state: InputSnapshot) => R) => R) | undefined
  useProjection?: ((key: string) => unknown) | undefined
  useComposerBlock?: (<R>(selector: (state: ComposerBlockState | undefined) => R) => R) | undefined
}): ReactElement | null {
  const t: Translator = props.t ?? (k => k)
  const [, setTick] = useState(0)
  usePresetViewSubscriptions()
  const { sid, hookSession, hookPreset, hookWorkingDir, cwd, view } = useSessionBlankMeta(props)

  const hookDraft = typeof props.useInput === 'function'
    ? props.useInput(state => state.draft)
    : undefined
  const hookAttIds = typeof props.useInput === 'function'
    ? props.useInput(state => (isArrayOf(state.attachmentIds) ? state.attachmentIds : null))
    : null
  const hookAttList = typeof props.useInput === 'function'
    ? props.useInput(state => (isArrayOf(state.attachments) ? state.attachments : null))
    : null

  const intake = useIntakeState(sid)
  const isDefaultWs = isDshDefaultWorkspacePath(cwd)
  const defaultWsName = useDefaultWorkspaceName(isDefaultWs)

  const hookComposerBlock = typeof props.useComposerBlock === 'function'
    ? props.useComposerBlock(s => s)
    : undefined
  const composerBlock = props.composerBlock !== undefined ? props.composerBlock : hookComposerBlock

  const allowIntake = canShowBlankIntake({
    sid,
    propSession: props.session,
    hookSession,
    hookWorkingDir,
    cwd,
    view,
    composerBlock,
    t,
  })
  const isLead = resolveLeadAgentPreset({
    hookSession,
    propSession: props.session,
    hookPreset,
    hostDefaultPreset: props.hostDefaultPreset,
    remote: props.remote,
    resolveRemote: props.resolveRemote,
  })

  useEffect(() => {
    if (!allowIntake) return undefined
    const heroKey = sid || '__hero__'
    setHeroLeadActive(heroKey, isLead)
    return () => { clearHeroLeadActive(heroKey) }
  }, [allowIntake, sid, isLead])

  const dismissed = Boolean(sid && dismissedBySession[sid])
  const draft = typeof props.input?.draft === 'string'
    ? props.input.draft
    : (typeof hookDraft === 'string' ? hookDraft : '')
  const resolvedAttachments = isArrayOf(hookAttIds) && hookAttIds.length > 0 && typeof props.resolveDraftAttachments === 'function'
    ? props.resolveDraftAttachments(hookAttIds)
    : null
  const effectiveAttachments = resolvedAttachments && resolvedAttachments.length > 0
    ? resolvedAttachments
    : (props.input && isArrayOf(props.input.attachments) ? props.input.attachments : hookAttList)
  const hookAttCount = isArrayOf(hookAttIds) ? hookAttIds.length : (isArrayOf(hookAttList) ? hookAttList.length : 0)
  const hasDraft = draft.trim() !== ''
  const hasDoc = hasAnyAttachment(props.input, resolvedAttachments, hookAttCount) || intake?.status === 'ready'
  const canDraft = typeof props.inputActions?.setDraft === 'function'
  const showEmptyGuide = allowIntake && isLead && canDraft && !dismissed && !hasDraft && !hasDoc && !isDefaultWs

  useEffect(() => {
    setQuickstartGuideActive(sid, showEmptyGuide)
    return () => { setQuickstartGuideActive(sid, false) }
  }, [sid, showEmptyGuide])

  if (!allowIntake) return null
  if (dismissed && !intake && !isDefaultWs) return null

  const showNonLeadDefaultWsCue = !isLead && isDefaultWs && typeof props.onUseDefaultWorkspace === 'function'
  const showNonLeadErrCue = !isLead && intake?.status === 'error'
  if (!isLead && !showNonLeadDefaultWsCue && !showNonLeadErrCue) return null
  if (isLead && !canDraft) return null

  const excelWarn = isLead ? hasExcelAttachment(effectiveAttachments, draft, intake?.status === 'ready') : false
  const cueNode = renderCueBanner({
    t,
    intake,
    sid,
    dismissed: isLead ? dismissed : true,
    isDefaultWs,
    defaultWsName,
    onUseDefaultWorkspace: props.onUseDefaultWorkspace,
    excelWarn,
    hasDoc: isLead ? hasDoc : false,
    hasDraft: isLead ? (hasDraft && !RESUME_CASE_DRAFT_RE.test(draft)) : false,
  })

  if (!cueNode && !showEmptyGuide) return null

  const isPicking = intake?.status === 'picking'
  const importBusy = isPicking || intake?.status === 'importing'
  const warnSubmit = (err: unknown): void => {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn('bizsim: quickstart sample submit failed', err)
    }
  }
  const runSampleDemo = (): void => {
    props.inputActions?.setDraft?.(tr(t, 'intake.draft.sample'))
    if (!composerBlock && typeof props.inputActions?.submit === 'function') {
      try {
        void Promise.resolve(props.inputActions.submit()).catch(warnSubmit)
      } catch (err: unknown) {
        warnSubmit(err)
      }
    }
  }

  return (
    <section
      className={showEmptyGuide ? 'bsim-intake-strip' : 'bsim-intake-strip bsim-intake-strip--cue-only'}
      aria-label={tr(t, 'intake.title')}
    >
      {cueNode}
      {showEmptyGuide
        ? (
          <div className="bsim-v7-head">
            <span className="bsim-v7-title">
              <BizSimMark size={14} />
              <span>{tr(t, 'intake.title')}</span>
            </span>
            <DshButton
              variant="ghost"
              size="sm"
              aria-label={tr(t, 'quickstart.dismiss')}
              onClick={() => {
                if (sid) dismissedBySession[sid] = true
                setTick(v => v + 1)
              }}
            >
              {dshIcon('IconCloseOutlineRegular', { size: 14 }) ?? tr(t, 'quickstart.dismiss')}
            </DshButton>
          </div>
        )
        : null}
      {showEmptyGuide
        ? (
          <div className="bsim-v7-cards">
            {typeof props.onImportFolder === 'function'
              ? (
                <button
                  type="button"
                  className="bsim-v7-card bsim-v7-card--primary"
                  disabled={importBusy}
                  onClick={() => {
                    if (importBusy) return
                    props.onImportFolder?.({ sessionId: sid, workspace: cwd, inputActions: props.inputActions })
                  }}
                >
                  <span className="bsim-v7-card-title">
                    {dshIcon('IconFolderOpenOutlineRegular', { size: 13 })}
                    {tr(t, isPicking ? 'cases.picking' : importBusy ? 'intake.importing' : 'intake.v7.uploadTitle')}
                  </span>
                  <span className="bsim-v7-card-desc">{tr(t, 'intake.v7.uploadDesc')}</span>
                </button>
              )
              : null}
            <button
              type="button"
              className="bsim-v7-card"
              onClick={() => { props.inputActions?.setDraft?.(tr(t, 'intake.draft.noDoc')) }}
            >
              <span className="bsim-v7-card-title">{tr(t, 'intake.v7.ideaTitle')}</span>
              <span className="bsim-v7-card-desc">{tr(t, 'intake.v7.ideaDesc')}</span>
            </button>
            <button type="button" className="bsim-v7-card" onClick={runSampleDemo}>
              <span className="bsim-v7-card-title">{tr(t, 'intake.v7.demoTitle')}</span>
              <span className="bsim-v7-card-desc">{tr(t, 'intake.v7.demoDesc')}</span>
            </button>
          </div>
        )
        : null}
      {showEmptyGuide ? <div className="bsim-intake-formats">{tr(t, 'intake.singleHint')}</div> : null}
    </section>
  )
}

export function HeroOptionsEntry(props: HeroOptionsSlotProps): ReactElement | null {
  const t = props.t
  usePresetViewSubscriptions()
  const { sid, hookSession, hookPreset, hookWorkingDir, cwd, view } = useSessionBlankMeta(props)
  const casesView = useCases(props.workspaces)
  const locale = useLocaleValue(props.locale, props.localeSubscribe)
  const runView = useRunSettings(cwd, locale)

  if (!canShowBlankIntake({ sid, propSession: props.session, hookSession, hookWorkingDir, cwd, view, t })) {
    return null
  }

  const remote = props.remote as RemoteAgentPresetsLike | undefined
  const isLead = resolveLeadAgentPreset({
    hookSession,
    propSession: props.session,
    hookPreset,
    hostDefaultPreset: props.hostDefaultPreset,
    remote,
    resolveRemote: props.resolveRemote as (() => RemoteAgentPresetsLike | undefined) | undefined,
  })
  if (!isLead) return null

  const groups = asList(casesView.view.rows)
  const casesCount = groups.reduce((sum, g) => sum + asList(g.runs).length, 0)
  const paceText = heroPaceLabel(t, runView)

  return (
    <div className="bsim-hero-options">
      {casesCount > 0 && typeof props.onOpenCases === 'function'
        ? (
          <DshButton variant="ghost" size="sm" onClick={props.onOpenCases}>
            {fill(tr(t, 'intake.hero.casesLink'), { count: casesCount })}
          </DshButton>
        )
        : null}
      {typeof props.onOpenSettings === 'function'
        ? <DshButton variant="ghost" size="sm" onClick={props.onOpenSettings}>{paceText}</DshButton>
        : null}
    </div>
  )
}
