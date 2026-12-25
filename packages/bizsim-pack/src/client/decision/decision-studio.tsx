import { useEffect, useState, type ReactElement } from 'react'
import { localeOf } from '../contract/format.ts'
import {
  cwdKey,
  retainDecisionView,
  useConnectionConnected,
  useProjection,
  useSessionUserQuestions,
} from '../contract/store.ts'
import { useStudio } from '../contract/studio-store.ts'
import type {
  InputActions,
  LocaleGetter,
  OpenDocumentFn,
  OpenResourceFn,
  ProjectionData,
  ResumePendingCaseFn,
  SessionSummary,
  SessionsSnapshot,
  StudioData,
  Translator,
  UserQuestionLiveState,
} from '../contract/types.ts'
import { deriveCaseViewModel } from '../contract/view-model.ts'
import { isResumedSession } from '../contract/viewer-lock.ts'
import { renderCaseStatusOrNotReady } from './brief-not-ready.tsx'
import { renderFullDossier } from './dossier-sections.tsx'
import { CashflowLab, STUDIO_LABS, WhatIfLab, resolveStudioLab } from './studio-labs.tsx'

export { CashflowLab, STUDIO_LABS, WhatIfLab, resolveStudioLab }

export interface DecisionDocumentProps {
  t: Translator
  p?: ProjectionData | null | undefined
  syncStale?: boolean | undefined
  studio?: StudioData | null | undefined
  studioError?: string | null | undefined
  cwd?: string | undefined
  sessionId?: string | undefined
  locale?: string | undefined
  wsConnected?: boolean | undefined
  userQuestions?: UserQuestionLiveState | null | undefined
  stayInDesk?: boolean | undefined
  draftAck?: { readonly filled: boolean; readonly onFilled: () => void } | undefined
  openDocument?: OpenDocumentFn | undefined
  openResource?: OpenResourceFn | undefined
  inputActions?: InputActions | null | undefined
  openView?: ((view: string, arg: string) => void) | undefined
  readonly?: boolean | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
  onRevealQuestion?: ((sessionId: string, callId?: string) => boolean) | undefined
}

export function decisionDocument(props: DecisionDocumentProps): ReactElement {
  return renderFullDossier({ ...props, mode: 'desk' })
}

export function DecisionView(props: {
  t?: Translator | undefined
  cwd?: string | undefined
  sessionId?: string | undefined
  session?: SessionSummary | undefined
  embedded?: boolean | undefined
  locale?: LocaleGetter | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  openDocument?: OpenDocumentFn | undefined
  openResource?: OpenResourceFn | undefined
  inputActions?: InputActions | null | undefined
  openView?: ((view: string, arg: string) => void) | undefined
  onResumePendingCase?: ResumePendingCaseFn | undefined
  onRevealQuestion?: ((sessionId: string, callId?: string) => boolean) | undefined
}): ReactElement {
  const t: Translator = props.t ?? (key => key)
  const cwd = props.cwd
  const key = cwdKey(props, cwd)
  const view = useProjection(key)
  const studioView = useStudio(key)
  const wsConnected = useConnectionConnected()
  const userQuestions = useSessionUserQuestions(props.sessionId)
  const [draftFilledRun, setDraftFilledRun] = useState<string | null>(null)
  const sessionObj = props.useSessions
    ? props.useSessions(state => (state.byId && props.sessionId ? state.byId[props.sessionId] : undefined))
    : undefined
  useEffect(() => (props.embedded ? undefined : retainDecisionView(props.sessionId)), [props.embedded, props.sessionId])
  const p = view.data
  const runId = p?.run?.id ?? ''
  const draftAck = { filled: draftFilledRun === runId && runId !== '', onFilled: () => { setDraftFilledRun(runId || 'active') } }
  const vm = deriveCaseViewModel({
    view,
    session: props.session ?? sessionObj,
    isResumed: isResumedSession(props.sessionId),
    cwd,
    missingWorkspace: !cwd && !props.sessionId,
    wsConnected,
    userQuestions,
    inputActions: props.inputActions,
    onResumePendingCase: props.onResumePendingCase,
  })
  const isBlankViewer = vm.capabilities.readonly
  const body = renderCaseStatusOrNotReady({
    t,
    vm,
    projection: p,
    studio: studioView.data,
    studioError: studioView.error,
    cwd,
    sessionId: props.sessionId,
    locale: localeOf(props),
    wsConnected,
    userQuestions,
    stayInDesk: true,
    draftAck,
    openDocument: props.openDocument,
    inputActions: isBlankViewer ? null : props.inputActions,
    openView: props.openView,
    onResumePendingCase: props.onResumePendingCase,
    onRevealQuestion: props.onRevealQuestion,
  }) ?? decisionDocument({
    t,
    p,
    syncStale: vm.syncStale,
    studio: studioView.data,
    studioError: studioView.error,
    cwd,
    sessionId: props.sessionId,
    locale: localeOf(props),
    wsConnected,
    userQuestions,
    stayInDesk: true,
    draftAck,
    openDocument: props.openDocument,
    openResource: props.openResource,
    inputActions: isBlankViewer ? null : props.inputActions,
    openView: props.openView,
    readonly: isBlankViewer,
    onResumePendingCase: props.onResumePendingCase,
    onRevealQuestion: props.onRevealQuestion,
  })
  return <div className="bsim-view bsim-view--wide">{body}</div>
}
