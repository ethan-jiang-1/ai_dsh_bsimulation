import type { ReactElement } from 'react'
import { DshButton } from '../contract/dsh-primitives.tsx'
import { nextStepLabel } from '../contract/format.ts'
import { renderCaseGuardState } from '../contract/helpers.tsx'
import { AskOptions, FinalLink, LiveStepStrip, NotReadyTechDetails, StateBox, Tag, missingCategoryKey } from '../contract/primitives.tsx'
import { text, tr } from '../contract/style.ts'
import { deriveStageSpine } from '../contract/stage-spine.ts'
import {
  asList,
  type BriefPreviewRenderProps,
  type InputActions,
  type OpenDocumentFn,
  type ProjectionData,
  type ResumePendingCaseFn,
  type Translator,
} from '../contract/types.ts'
import { deriveCaseViewModel, type CaseViewModel } from '../contract/view-model.ts'

export function renderCaseStatusOrNotReady(opts: {
  t: Translator
  vm: CaseViewModel
  projection: ProjectionData | null
  cwd?: string | undefined
  sessionId?: string | undefined
  openDocument?: OpenDocumentFn | undefined
  inputActions?: InputActions | null | undefined
  openView?: ((view: string, arg: string) => void) | undefined
  draftAck?: { readonly filled: boolean; readonly onFilled: () => void } | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
}): ReactElement | null {
  const guardBody = renderCaseGuardState({
    t: opts.t,
    status: opts.vm.status,
    workspace: opts.vm.workspace,
    cwd: opts.cwd,
    sessionId: opts.sessionId,
    runPath: opts.vm.runPath,
    finalExists: opts.vm.finalExists,
    openDocument: opts.openDocument,
  })
  if (guardBody) return guardBody
  if (opts.vm.status !== 'not_ready') return null
  const isBlankViewer = opts.vm.capabilities.readonly
  return briefNotReady({
    t: opts.t,
    p: opts.projection ?? {},
    cwd: opts.cwd ?? '',
    sessionId: opts.sessionId ?? null,
    readonly: isBlankViewer,
    openDocument: opts.openDocument,
    inputActions: isBlankViewer ? null : opts.inputActions,
    openView: opts.openView,
    draftAck: opts.draftAck,
    onResumePendingCase: opts.onResumePendingCase,
  })
}

export function objectRows<T extends object>(value: unknown): T[] {
  return Array.isArray(value)
    ? value.filter((item): item is T => Boolean(item) && typeof item === 'object')
    : []
}

export function briefNotReady(props: BriefPreviewRenderProps): ReactElement {
  const draftAck = props.draftAck ?? null
  const t = props.t
  const p = props.p
  const missing = asList(p.missing)
  const completeness = p.readiness?.completeness
  const briefMissing = missing.find(item => item.field === 'brief')
  const unreadable = Boolean(
    briefMissing
    && (completeness === 'unreadable:brief'
      || (!completeness && /unreadable|not valid JSON|Unexpected end|parse/i.test(briefMissing.why ?? ''))),
  )
  const vm = deriveCaseViewModel({
    projection: p,
    readonly: props.readonly,
    inputActions: props.inputActions,
    onResumePendingCase: props.onResumePendingCase,
  })
  const runPath = vm.runPath
  const finalExists = vm.finalExists
  if (unreadable && briefMissing) {
    return (
      <StateBox>
        <div>{tr(t, 'brief.unreadable')}</div>
        <div>{tr(t, 'brief.unreadableHint')}</div>
        <div className="bsim-note">{briefMissing.why ?? ''}</div>
        <FinalLink
          cwd={props.cwd}
          sessionId={props.sessionId}
          preferRunHref={props.preferRunHref}
          runPath={runPath}
          finalExists={finalExists}
          openDocument={props.openDocument}
          label={tr(t, 'brief.final')}
          failedLabel={tr(t, 'doc.openFailed')}
        />
      </StateBox>
    )
  }
  const seen: Record<string, boolean> = {}
  const humanItems: string[] = []
  for (const item of missing) {
    const key = missingCategoryKey(item.field)
    if (!seen[key]) {
      seen[key] = true
      humanItems.push(key)
    }
  }
  if (humanItems.length === 0) humanItems.push('brief.missingOther')
  const phase = p.run?.phase ? tr(t, `phase.${p.run.phase}`, p.run.phase) : null
  const isLive = !props.readonly && Boolean(p.run?.phase && p.run.phase !== 'closed')
  const question = typeof p.run?.question === 'string' && p.run.question.trim() ? p.run.question.trim() : null
  const liveSteps = deriveStageSpine(p).steps.filter(step => step.state !== 'n/a')
  const canDraft = vm.canDraftInComposer
  const canResumePending = vm.canResumeInChat
  const pendingHitl = vm.pendingHitl
  const pendingAsk = vm.pendingAsk
  const pendingType = pendingHitl?.type ?? ''
  return (
    <StateBox>
      <div className="bsim-notready-head">
        <strong>{tr(t, isLive ? 'brief.inProgress' : 'brief.notReady')}</strong>
        {phase ? <Tag tone={isLive ? 'info' : 'neutral'}>{phase}</Tag> : null}
        {pendingHitl
          ? <Tag tone="warn">{pendingType === 'blocked' ? tr(t, 'hitl.blocked') : tr(t, `hitl.${pendingType}`, pendingType)}</Tag>
          : null}
      </div>
      {question ? <p className="bsim-live-question">{question}</p> : null}
      <LiveStepStrip t={t} steps={liveSteps} className="bsim-live-steps" />
      <p className="bsim-notready-lead">{tr(t, isLive && pendingHitl ? 'brief.notReadyWaiting' : 'brief.notReadyLead')}</p>
      <ul className="bsim-notready-list">
        {humanItems.map(key => <li key={key}>{tr(t, key)}</li>)}
      </ul>
      {pendingAsk
        ? (
          <div className="bsim-ask" style={{ marginTop: 8 }}>
            <p className="bsim-ask-question">{text(pendingAsk.question, tr(t, `hitl.question.${pendingType}`, ''))}</p>
            <AskOptions t={t} ask={pendingAsk} footnote={props.readonly ? null : tr(t, 'brief.answer')} />
            <p className="bsim-next">
              <strong>{`${tr(t, 'brief.next')}: `}</strong>
              {nextStepLabel(t, p)}
            </p>
          </div>
        )
        : null}
      {canResumePending
        ? (
          <div className="bsim-notready-actions">
            <DshButton
              variant="primary"
              size="sm"
              onClick={() => {
                void props.onResumePendingCase?.(runPath, {
                  type: pendingType,
                  question: pendingHitl?.question || pendingAsk?.question || '',
                })
              }}
            >
              {tr(t, 'viewer.resumePendingInChat')}
            </DshButton>
          </div>
        )
        : null}
      {canDraft && !pendingHitl
        ? (
          <div className="bsim-notready-actions">
            <DshButton
              variant="primary"
              size="sm"
              onClick={() => {
                props.inputActions?.setDraft?.(tr(t, 'brief.notReadyDraft'))
                // The full-width Decision view gets a real `openView` from the host;
                // the right-sidebar tab does not (BUG-712), so it acknowledges inline
                // instead of pretending the view changed.
                if (typeof props.openView === 'function') props.openView('chat', '')
                else draftAck?.onFilled()
              }}
            >
              {tr(t, 'brief.askInChat')}
            </DshButton>
            {draftAck?.filled
              ? <p className="bsim-note" role="status" style={{ margin: 0 }}>{tr(t, 'brief.draftReady')}</p>
              : null}
          </div>
        )
        : null}
      <NotReadyTechDetails t={t} missing={missing} />
      <FinalLink
        cwd={props.cwd}
        sessionId={props.sessionId}
        preferRunHref={props.preferRunHref}
        runPath={runPath}
        finalExists={finalExists}
        openDocument={props.openDocument}
        label={tr(t, 'brief.final')}
        failedLabel={tr(t, 'doc.openFailed')}
      />
    </StateBox>
  )
}
