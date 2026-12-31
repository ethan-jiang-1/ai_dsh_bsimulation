import { useEffect, useState, type ReactElement } from 'react'
import { rowNeedsHuman } from '../contract/cases.ts'
import { DshButton, dshIcon } from '../contract/dsh-primitives.tsx'
import { useDefaultWorkspaceName } from '../contract/format.ts'
import {
  canShowBlankIntake,
  classifyIngestFileReadability,
  clearHeroLeadActive,
  clearIntakeState,
  deriveIngestFileNotices,
  intakeErrorKey,
  isDshDefaultWorkspacePath,
  isGatingIngestNotice,
  resetIntakeState,
  resolveLeadAgentPreset,
  setComposerPlaceholderMode,
  setHeroLeadActive,
  setIntakeError,
  setOptionalRemote,
  setQuickstartGuideActive,
  useComposerPlaceholderMode,
  useIntakeState,
  usePresetViewSubscriptions,
  useSessionBlankMeta,
  type ImportFolderOptions,
  type IngestNoticeCode,
  type IntakeImportResult,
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

export function resetQuickstartState(): void {
  resetIntakeState()
}

export { setOptionalRemote }

onStoreReset(resetQuickstartState)

function focusComposerEditor(trigger?: Element | null): void {
  if (typeof document === 'undefined') return
  const seat = trigger?.closest('[data-composer-seat]') ?? document.querySelector('[data-composer-seat]')
  const scope = seat ?? document
  const editor = scope.querySelector('[contenteditable="true"], textarea')
  if (editor instanceof HTMLElement && typeof editor.focus === 'function') {
    editor.focus()
  }
}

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

function collectReceiptIssueRows(res: IntakeImportResult): {
  readonly rows: readonly { readonly relPath: string; readonly notices: readonly IngestNoticeCode[] }[]
  readonly partialCount: number
  readonly rawOnlyCount: number
  readonly scannedCount: number
  readonly skippedCount: number
} {
  const sum = res.summary ?? {}
  const omitted = (res.omittedFromBp ?? []).map(p => p.trim()).filter(Boolean)
  const omittedSet = new Set(omitted)
  const rows: { relPath: string; notices: IngestNoticeCode[] }[] = []
  const seen = new Set<string>()
  let partialCount = 0
  let rawOnlyFromFiles = 0
  let scannedFromFiles = 0
  let skippedFromFiles = 0

  for (const file of res.files ?? []) {
    const notices: IngestNoticeCode[] = []
    for (const code of [...(file.notices ?? []), ...deriveIngestFileNotices(file)]) {
      if (isGatingIngestNotice(code) && !notices.includes(code)) notices.push(code)
    }
    if (omittedSet.has(file.relPath) && !notices.includes('bp_assembled_truncated')) {
      notices.push('bp_assembled_truncated')
    }
    seen.add(file.relPath)
    const level = classifyIngestFileReadability({ ...file, notices })
    if (level === 'partial') partialCount += 1
    if (file.status === 'raw_only' || file.rawOnly === true) rawOnlyFromFiles += 1
    else if (file.status === 'scanned_pdf') scannedFromFiles += 1
    else if (file.status === 'skipped') skippedFromFiles += 1
    if (level !== 'full' && notices.length > 0) rows.push({ relPath: file.relPath, notices })
  }
  for (const relPath of omitted) {
    if (seen.has(relPath)) continue
    partialCount += 1
    rows.push({ relPath, notices: ['bp_assembled_truncated'] })
    seen.add(relPath)
  }
  if (res.bpTruncated === true && !rows.some(r => r.notices.includes('bp_assembled_truncated'))) {
    partialCount += 1
    rows.push({ relPath: 'BP.md', notices: ['bp_assembled_truncated'] })
  }
  return {
    rows,
    partialCount,
    rawOnlyCount: Math.max(sum.rawOnly ?? 0, rawOnlyFromFiles),
    scannedCount: Math.max(sum.scannedPdf ?? 0, scannedFromFiles),
    skippedCount: Math.max(sum.skipped ?? 0, skippedFromFiles),
  }
}

function renderImportReadyCue(t: Translator, sid: string, res: IntakeImportResult): ReactElement {
  const sum = res.summary ?? {}
  const receipt = collectReceiptIssueRows(res)
  const bpTruncated = res.bpTruncated === true
  const hasIssues = receipt.rawOnlyCount > 0
    || receipt.scannedCount > 0
    || receipt.skippedCount > 0
    || receipt.partialCount > 0
    || bpTruncated
  const parts = [fill(tr(t, 'intake.importReady'), { name: res.sourceName ?? '', converted: sum.converted ?? 0 })]
  if (receipt.rawOnlyCount > 0) parts.push(fill(tr(t, 'intake.importRawOnly'), { count: receipt.rawOnlyCount }))
  if (receipt.partialCount > 0) parts.push(fill(tr(t, 'intake.importPartial'), { count: receipt.partialCount }))
  if (receipt.scannedCount > 0) parts.push(fill(tr(t, 'intake.importScanned'), { count: receipt.scannedCount }))
  if (receipt.skippedCount > 0) parts.push(fill(tr(t, 'intake.importSkipped'), { count: receipt.skippedCount }))
  if (bpTruncated) parts.push(tr(t, 'intake.importTruncated'))
  if (!hasIssues) parts.push(tr(t, 'intake.importAllClear'))
  return (
    <div className={hasIssues ? 'bsim-intake-cue bsim-intake-cue--warn' : 'bsim-intake-cue bsim-intake-cue--ready'}>
      <div className="bsim-intake-receipt-head">
        <span>{parts.join(' · ')}</span>
        <DshButton variant="ghost" size="sm" onClick={() => { clearIntakeState(sid) }}>
          {tr(t, 'intake.importClear')}
        </DshButton>
      </div>
      {hasIssues && receipt.rows.length > 0
        ? (
          <details className="bsim-intake-receipt-details">
            <summary>{tr(t, 'intake.importDetailsToggle')}</summary>
            <ul className="bsim-intake-receipt-list">
              {receipt.rows.map(row => (
                <li key={row.relPath}>
                  <strong>{row.relPath}</strong>
                  {' — '}
                  {row.notices.map(code => tr(t, `intake.notice.${code}`)).join(' · ')}
                </li>
              ))}
            </ul>
            <p className="bsim-intake-receipt-tip">{tr(t, 'intake.importTip')}</p>
          </details>
        )
        : null}
    </div>
  )
}

function renderCueBanner(props: {
  t: Translator
  intake: IntakeState | null
  sid: string
  isDefaultWs: boolean
  defaultWsName: string
  onUseDefaultWorkspace?: (() => Promise<unknown> | void) | undefined
  onClearDraft?: (() => void) | undefined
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
    return renderImportReadyCue(t, sid, intake.result)
  }
  if (props.excelWarn) {
    return <div className="bsim-intake-cue bsim-intake-cue--warn"><span>{tr(t, 'intake.cue.excelWarn')}</span></div>
  }
  if (props.hasDoc && !props.hasDraft) {
    return <div className="bsim-intake-cue bsim-intake-cue--ready"><span>{tr(t, 'intake.cue.docReady')}</span></div>
  }
  if (props.hasDraft && !props.hasDoc) {
    return (
      <div className="bsim-intake-cue">
        <span>{tr(t, 'intake.cue.draftReady')}</span>
        {typeof props.onClearDraft === 'function'
          ? (
            <DshButton
              variant="ghost"
              size="sm"
              onClick={() => { props.onClearDraft?.() }}
            >
              {tr(t, 'intake.draftClear')}
            </DshButton>
          )
          : null}
      </div>
    )
  }
  return null
}

export function ComposerPlaceholder(props: {
  t?: Translator | undefined
  sessionId?: string | undefined
  matched?: string | undefined
}): ReactElement {
  const t: Translator = props.t ?? (k => k)
  const sid = props.sessionId || props.matched || ''
  const mode = useComposerPlaceholderMode(sid)
  return (
    <span className="bsim-composer-placeholder" data-bizsim-placeholder={mode}>
      {tr(t, mode === 'idea' ? 'intake.placeholder.idea' : 'intake.placeholder.blank')}
    </span>
  )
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
  onPreview?: (() => boolean) | undefined
  onUseDefaultWorkspace?: (() => Promise<unknown> | void) | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  useInput?: (<R>(selector: (state: InputSnapshot) => R) => R) | undefined
  useProjection?: ((key: string) => unknown) | undefined
  useComposerBlock?: (<R>(selector: (state: ComposerBlockState | undefined) => R) => R) | undefined
}): ReactElement | null {
  const t: Translator = props.t ?? (k => k)
  const [previewFailed, setPreviewFailed] = useState(false)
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
  const placeholderMode = useComposerPlaceholderMode(sid)
  const ideaActive = placeholderMode === 'idea'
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
  const showEmptyGuide = allowIntake && isLead && canDraft && !hasDraft && !hasDoc && !isDefaultWs

  useEffect(() => {
    setQuickstartGuideActive(sid, showEmptyGuide)
    return () => { setQuickstartGuideActive(sid, false) }
  }, [sid, showEmptyGuide])

  if (!allowIntake) return null

  const showNonLeadDefaultWsCue = !isLead && isDefaultWs && typeof props.onUseDefaultWorkspace === 'function'
  const showNonLeadErrCue = !isLead && intake?.status === 'error'
  if (!isLead && !showNonLeadDefaultWsCue && !showNonLeadErrCue) return null
  if (isLead && !canDraft) return null

  const excelWarn = isLead ? hasExcelAttachment(effectiveAttachments, draft, intake?.status === 'ready') : false
  const handleClearDraft = canDraft
    ? () => {
      props.inputActions?.setDraft?.('')
      props.inputActions?.persistDraft?.()
      setComposerPlaceholderMode(sid, 'default')
      focusComposerEditor()
    }
    : undefined
  const cueNode = renderCueBanner({
    t,
    intake,
    sid,
    isDefaultWs,
    defaultWsName,
    onUseDefaultWorkspace: props.onUseDefaultWorkspace,
    onClearDraft: handleClearDraft,
    excelWarn,
    hasDoc: isLead ? hasDoc : false,
    hasDraft: isLead ? (hasDraft && !RESUME_CASE_DRAFT_RE.test(draft)) : false,
  })

  if (!cueNode && !showEmptyGuide) return null

  const isPicking = intake?.status === 'picking'
  const importBusy = isPicking || intake?.status === 'importing'

  return (
    <section
      className={showEmptyGuide ? 'bsim-intake-strip' : 'bsim-intake-strip bsim-intake-strip--cue-only'}
      aria-label={tr(t, 'intake.title')}
    >
      {cueNode}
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
              className={ideaActive ? 'bsim-v7-card bsim-v7-card--active' : 'bsim-v7-card'}
              aria-pressed={ideaActive}
              onClick={(event) => {
                const nextMode = ideaActive ? 'default' : 'idea'
                setComposerPlaceholderMode(sid, nextMode)
                if (nextMode === 'idea') focusComposerEditor(event.currentTarget)
              }}
            >
              <span className="bsim-v7-card-title">{tr(t, 'intake.v7.ideaTitle')}</span>
              <span className="bsim-v7-card-desc">{tr(t, 'intake.v7.ideaDesc')}</span>
            </button>
            <button type="button" className="bsim-v7-card" onClick={() => { setPreviewFailed(!props.onPreview?.()) }}>
              <span className="bsim-v7-card-title">{tr(t, 'intake.v7.demoTitle')}</span>
              <span className="bsim-v7-card-desc">{tr(t, 'intake.v7.demoDesc')}</span>
            </button>
          </div>
        )
        : null}
      {showEmptyGuide && previewFailed ? <div role="alert">{tr(t, 'guide.unavailable')}</div> : null}
    </section>
  )
}

export function HeroOptionsEntry(props: HeroOptionsSlotProps): ReactElement | null {
  const t = props.t
  usePresetViewSubscriptions()
  const { sid, hookSession, hookPreset, hookWorkingDir, cwd, view } = useSessionBlankMeta(props)
  const casesView = useCases(props.workspaces)
  const [failed, setFailed] = useState(false)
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
  let casesCount = 0
  let needsYouCount = 0
  for (const g of groups) {
    for (const run of asList(g.runs)) {
      casesCount += 1
      if (!run.error && rowNeedsHuman(run)) needsYouCount += 1
    }
  }
  const casesLabel = needsYouCount > 0
    ? fill(tr(t, 'intake.hero.casesLinkPending'), { count: casesCount, pending: needsYouCount })
    : fill(tr(t, 'intake.hero.casesLink'), { count: casesCount })
  const paceText = heroPaceLabel(t, runView)

  return (
    <div className="bsim-hero-options">
      {casesCount > 0 && typeof props.onOpenCases === 'function'
        ? (
          <DshButton variant="ghost" size="sm" onClick={props.onOpenCases}>
            {casesLabel}
          </DshButton>
        )
        : null}
      {props.onOpenGuide && <DshButton variant="ghost" size="sm" onClick={() => { setFailed(!props.onOpenGuide?.()) }}>{tr(t, 'guide.link')}</DshButton>}
      {failed && <span role="alert">{tr(t, 'guide.unavailable')}</span>}
      {typeof props.onOpenSettings === 'function'
        ? <DshButton variant="ghost" size="sm" onClick={props.onOpenSettings}>{paceText}</DshButton>
        : null}
    </div>
  )
}
