import { useEffect, useState, type ReactElement } from 'react'
import { BizSimMark, BizSimName } from './brand.tsx'
import { DshPathLabel, hasDshPrimitives } from './dsh-primitives.tsx'
import {
  ASK_LIMIT,
  DEFAULT_HITL_OPTIONS,
  allowedHitlOptions,
  askOptions,
  askWithRecorded,
  confidenceDisplay,
  hasResumablePendingHitl,
  localeOf,
  nextStepLabel,
  openCockpitTab,
  pickDirectoryFromHost,
  projectionState,
  relativeTime,
  resetDefaultWorkspaceName,
  toneForReadiness,
  toneForRecommendation,
  useDefaultWorkspaceName,
  projectionFailureHint,
} from './format.ts'
import { useHeroLeadActive } from './intake-actions.tsx'
import { FinalLink, Skeleton, StateBox } from './primitives.tsx'
import { tr } from './style.ts'
import type { OpenDocumentFn, SessionsService, Translator } from './types.ts'
import { isViewSession, subscribeViewSessions } from './viewer-lock.ts'
import { isActiveReadonlyHeroViewer, useViewHeroSync } from './viewer-tabs.ts'

export {
  ASK_LIMIT,
  BizSimMark,
  BizSimName,
  DEFAULT_HITL_OPTIONS,
  allowedHitlOptions,
  askOptions,
  askWithRecorded,
  confidenceDisplay,
  hasResumablePendingHitl,
  localeOf,
  nextStepLabel,
  openCockpitTab,
  pickDirectoryFromHost,
  projectionState,
  relativeTime,
  resetDefaultWorkspaceName,
  toneForReadiness,
  toneForRecommendation,
  useDefaultWorkspaceName,
}

export function RunSetState(props: {
  t: Translator
  workspace?: string | null | undefined
  runSet?: string | null | undefined
}): ReactElement {
  const renderPath = (value: string): ReactElement => (hasDshPrimitives()
    ? <DshPathLabel path={value} className="bsim-path" />
    : <code className="bsim-path">{value}</code>)
  return (
    <StateBox>
      <div>{tr(props.t, 'brief.runSet')}</div>
      <div>
        {tr(props.t, 'brief.runSetHint')}
        {props.runSet ? renderPath(props.runSet) : null}
        {props.workspace ? renderPath(props.workspace) : null}
      </div>
    </StateBox>
  )
}

export function renderCaseGuardState(opts: {
  t: Translator
  status: string
  failureCode?: string | null | undefined
  workspace?: string | null | undefined
  cwd?: string | null | undefined
  sessionId?: string | null | undefined
  runPath?: string | null | undefined
  finalExists?: boolean | undefined
  openDocument?: OpenDocumentFn | undefined
}): ReactElement | null {
  const { t, status } = opts
  if (status === 'no-workspace') return <StateBox>{tr(t, 'brief.noWorkspace')}</StateBox>
  if (status === 'loading') return <Skeleton />
  if (status === 'run-set') return <RunSetState t={t} workspace={opts.workspace} runSet={opts.cwd} />
  if (status === 'no-case') {
    return (
      <StateBox>
        <div>{tr(t, 'brief.noCase')}</div>
        <div>{tr(t, 'brief.noCaseHint')}</div>
      </StateBox>
    )
  }
  if (status === 'error') {
    // One hint per failure class; the raw parser text is not the sentence a
    // person reads (BUG-777).
    const key = `brief.${projectionFailureHint(opts.failureCode ?? null)}`
    return <StateBox error>{tr(t, key, tr(t, 'brief.error'))}</StateBox>
  }
  if (status === 'future' || status === 'legacy') {
    return (
      <StateBox>
        <div>{tr(t, status === 'future' ? 'brief.futureSchema' : 'brief.legacy')}</div>
        <FinalLink
          cwd={opts.cwd}
          sessionId={opts.sessionId}
          runPath={opts.runPath}
          finalExists={opts.finalExists}
          openDocument={opts.openDocument}
          label={tr(t, 'brief.final')}
          failedLabel={tr(t, 'doc.openFailed')}
        />
      </StateBox>
    )
  }
  return null
}

/**
 * Blank-session Hero occupant rendering the BizSim mark and bilingual headline/badge.
 */
export function BizSimHeroMark(props: {
  t?: Translator | undefined
  size?: number | undefined
  sessionId?: string | undefined
  sessions?: SessionsService | undefined
  showSubtitle?: boolean | undefined
  preset?: string | undefined
  trackPreset?: boolean | undefined
  onOpenGuide?: () => boolean
}): ReactElement {
  const t = props.t
  const [failed, setFailed] = useState(false)
  const size = props.size ?? 34
  const trackedLead = useHeroLeadActive()
  useViewHeroSync({ useState, useEffect }, props.sessions, subscribeViewSessions)
  let showSubtitle = true
  if (props.showSubtitle !== undefined) {
    showSubtitle = props.showSubtitle
  } else if (isActiveReadonlyHeroViewer({ sessionId: props.sessionId, sessions: props.sessions }, isViewSession)) {
    showSubtitle = false
  } else if (typeof props.preset === 'string' && props.preset) {
    showSubtitle = props.preset === 'lead'
  } else if (props.trackPreset) {
    showSubtitle = trackedLead === true
  }
  return (
    <span data-bizsim-hero-mark="" style={{ display: 'contents' }}>
      <span className="bsim-hero-brand-stack">
        <span className="bsim-hero-brand-row">
          <span className="bsim-hero-brand-icon">
            <BizSimMark size={size} />
          </span>
          <span className="bsim-hero-brand-title-group">
            <span>{tr(t, 'hero.headline')}</span>
            <span className="bsim-hero-brand-badge">{tr(t, 'hero.badge')}</span>
          </span>
        </span>
        {showSubtitle
          ? <span className="bsim-hero-brand-subtitle">{tr(t, 'hero.subtitle')}</span>
          : null}
        {props.onOpenGuide && !props.sessionId && !trackedLead && <span className="bsim-guide-start">
          <button type="button" onClick={() => { setFailed(!props.onOpenGuide?.()) }}>{tr(t, 'guide.link')}</button>
          {failed && <span role="alert">{tr(t, 'guide.unavailable')}</span>}
        </span>}
      </span>
    </span>
  )
}
