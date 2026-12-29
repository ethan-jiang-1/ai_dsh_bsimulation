import { useEffect, useId, useState, type ComponentType, type ReactElement } from 'react'
import { caseQuestion } from './cases.ts'
import { DshButton, DshSegmentedTabs, dshIcon } from './dsh-primitives.tsx'
import { toneForReadiness } from './format.ts'
import { SurfaceHeader } from './primitives.tsx'
import { CockpitShell } from './shell.tsx'
import { cwdKey, useProjection } from './store.ts'
import { tr } from './style.ts'
import type { HubSectionViewProps } from './types.ts'

const HUB_SECTIONS = ['brief', 'process', 'settings'] as const
export type HubSection = (typeof HUB_SECTIONS)[number]

export function normalizeHubSection(value: unknown): HubSection {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return HUB_SECTIONS.includes(raw as HubSection) ? (raw as HubSection) : 'brief'
}

export interface CockpitHubProps extends HubSectionViewProps {
  section?: string | undefined
  params?: { section?: string | undefined } | undefined
  navigation?: { params?: { section?: string | undefined } | undefined; revision?: unknown } | undefined
  useTabInfo?: (() => {
    tab?: { navigation?: { params?: { section?: string | undefined } | undefined; revision?: unknown } | undefined } | undefined
  } | null) | undefined
  BriefComponent?: ComponentType<HubSectionViewProps> | undefined
  ProcessComponent?: ComponentType<HubSectionViewProps> | undefined
  SettingsComponent?: ComponentType<HubSectionViewProps> | undefined
}

function readNavigation(
  props: CockpitHubProps,
  tabInfo: ReturnType<NonNullable<CockpitHubProps['useTabInfo']>> | null,
): { explicit: boolean; section: HubSection; revision: unknown } {
  const tabNav = tabInfo?.tab?.navigation ?? null
  const directNav = props.navigation ?? null
  const params = tabNav?.params ?? directNav?.params ?? props.params ?? null
  const rawSection = params?.section ?? props.section ?? null
  const revision = tabNav?.revision !== undefined
    ? tabNav.revision
    : directNav?.revision
  return {
    explicit: Boolean(rawSection),
    section: normalizeHubSection(rawSection),
    revision,
  }
}

export function CockpitHub(props: CockpitHubProps): ReactElement {
  const t = props.t
  const tabInfo = typeof props.useTabInfo === 'function' ? props.useTabInfo() : null
  const nav = readNavigation(props, tabInfo)
  const [section, setSection] = useState<HubSection>(nav.section)
  // The right-sidebar tab cannot switch the conversation view (BUG-712), so a
  // draft handoff is acknowledged in place. Keyed by run id, so switching cases
  // clears it without an extra effect.
  const [draftFilledFor, setDraftFilledFor] = useState<string | null>(null)
  const sessionInfo = props.useSessions
    ? props.useSessions(s => (s.byId && props.sessionId ? s.byId[props.sessionId] : undefined))
    : undefined
  const cwd = sessionInfo?.cwd
  const proj = useProjection(cwdKey(props, cwd))
  const p = proj.data
  const level = p?.process?.level ? tr(t, `level.${p.process.level}`, p.process.level) : null
  const caseLabel = p?.run ? caseQuestion(t, p.run.question) : null
  const readiness = p?.readiness?.state
    ? { label: tr(t, `readiness.${p.readiness.state}`, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
    : null

  useEffect(() => {
    if (nav.explicit || nav.revision !== undefined) {
      setSection(nav.section)
    }
  }, [nav.explicit, nav.section, nav.revision])

  const uid = useId()
  const items = [
    { value: 'brief', label: tr(t, 'hub.brief'), id: `${uid}-tab-brief`, panelId: `${uid}-panel-brief` },
    { value: 'process', label: tr(t, 'process.title'), id: `${uid}-tab-process`, panelId: `${uid}-panel-process` },
  ]

  const effectiveSection: HubSection = section === 'process' || section === 'settings' ? section : 'brief'
  const isSecondary = effectiveSection === 'settings'
  const secondaryTitle = tr(t, 'settings.title')
  const runId = p?.run?.id ?? ''
  const draftAck = props.openView === undefined
    ? { filled: draftFilledFor === runId, onFilled: () => { setDraftFilledFor(runId) } }
    : undefined
  const childProps: HubSectionViewProps = { ...props, embedded: true, ...(draftAck ? { draftAck } : {}) }
  const { BriefComponent, ProcessComponent, SettingsComponent } = props
  let activePanel: ReactElement | null = null
  if (effectiveSection === 'process') {
    activePanel = ProcessComponent ? <ProcessComponent {...childProps} /> : null
  } else if (effectiveSection === 'settings') {
    activePanel = SettingsComponent ? <SettingsComponent {...childProps} /> : null
  } else {
    activePanel = BriefComponent ? <BriefComponent {...childProps} /> : null
  }

  return (
    <CockpitShell
      kind="cockpit"
      header={(
        <SurfaceHeader
          t={t}
          title={tr(t, 'tab.title')}
          level={[level, caseLabel].filter(Boolean).join(' · ') || null}
          levelTitle={p?.run?.id || undefined}
          readiness={readiness}
          asOf={p?.run?.as_of ?? null}
          locale={props.locale}
          actions={!isSecondary && props.SettingsComponent
            ? (
              <DshButton
                type="button"
                variant="ghost"
                size="sm"
                data-bsim-action="open-settings"
                aria-label={tr(t, 'settings.title')}
                title={tr(t, 'settings.title')}
                onClick={() => { setSection('settings') }}
              >
                {dshIcon('IconSettingsOutlineRegular', { size: 14 }) ?? tr(t, 'settings.title')}
              </DshButton>
            )
            : null}
        />
      )}
    >
      <div className="bsim-hub">
        {isSecondary
          ? (
            <div className="bsim-hub-subbar">
              <DshButton
                variant="ghost"
                size="sm"
                onClick={() => { setSection('brief') }}
              >
                {tr(t, 'hub.backToBrief')}
              </DshButton>
              <span className="bsim-hub-subbar-title">{secondaryTitle}</span>
            </div>
          )
          : (
            <div className="bsim-segmented">
              <DshSegmentedTabs
                items={items}
                value={effectiveSection}
                onChange={(val) => { setSection(normalizeHubSection(val)) }}
                label={tr(t, 'tab.title')}
              />
            </div>
          )}
        {isSecondary
          ? <div role="region" aria-label={secondaryTitle}>{activePanel}</div>
          : (
            <div
              role="tabpanel"
              id={`${uid}-panel-${effectiveSection}`}
              aria-labelledby={`${uid}-tab-${effectiveSection}`}
            >
              {activePanel}
            </div>
          )}
      </div>
    </CockpitShell>
  )
}
