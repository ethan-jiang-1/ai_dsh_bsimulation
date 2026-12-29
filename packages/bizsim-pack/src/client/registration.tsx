import type { ReactElement } from 'react'
import { DEFAULT_SIMULATION_METHOD } from '../shared/methods/types.ts'
import { CaseProgressDock, DeliverableTurnCard, SessionHeaderChip, SessionRowHover, SessionRowMark } from './ambient/ambient.tsx'
import { Cases, CasesNavIcon } from './cases/cases.tsx'
import {
  chooseProject,
  installReadOnlyViewerComposerLock,
  installViewerReuseGuard,
  openCase,
  resolveTargetWorkspace,
  resumePendingCaseInChat,
  retireWorkspaceViewers,
  activateDefaultBsimWorkspace,
} from './contract/actions.ts'
import { BizSimMark, BizSimName } from './contract/brand.tsx'
import { reportClientWarn, resetClientWarnings } from './contract/diagnostics.ts'
import { CockpitHub, type CockpitHubProps } from './contract/cockpit-hub.tsx'
import { CASES_ID, ID, KIND, NS, STUDIO_LAB_HOST_FACTORY, STUDIO_LAB_SLOT, VIEW_ID } from './contract/constants.ts'
import { EN } from './contract/dictionaries-en.ts'
import { ZH } from './contract/dictionaries-zh.ts'
import { openCaseDocument } from './contract/dsh-primitives.tsx'
import { installHeadlessLocaleSync, mountEnhancements } from './contract/enhancements.tsx'
import { openCockpitTab } from './contract/format.ts'
import { BizSimHeroMark } from './contract/helpers.tsx'
import {
  ImportFolderEntry,
  importFolderForSession,
  resetIntakeState,
  selectBlankLeadPlaceholder,
  subscribeHostDefaultPreset,
  type ImportFolderOptions,
} from './contract/intake-actions.tsx'
import { chipNode } from './contract/primitives.tsx'
import { resetSettings } from './contract/settings.ts'
import { injectSurfaceStyles } from './contract/shell.tsx'
import { cwdKey, onStoreData, resetStore, store } from './contract/store.ts'
import { subscribeViewSessions } from './contract/viewer-lock.ts'
import type { ClientPluginContext, RenderFactorySlotFn, RenderSlotFn, StudioLabProps } from './contract/types.ts'
import { Brief } from './decision/brief.tsx'
import { briefNotReady, isUnreadableBrief } from './decision/brief-not-ready.tsx'
import { DecisionView } from './decision/decision-studio.tsx'
import { renderFullDossier } from './decision/dossier-sections.tsx'
import { STUDIO_LABS } from './decision/studio-labs.tsx'
import { CaseDocActions } from './doc-actions/doc-actions.tsx'
import { registerExpertToolViews, registerTypedToolViews } from './expert/tool-views.tsx'
import { ComposerPlaceholder, HeroOptionsEntry, QuickstartDock, resetQuickstartState } from './intake/quickstart.tsx'
import { createGuide, GuideFooter, GuidePage, GUIDE_ID } from './intake/guide.tsx'
import { ProcessTab } from './process/process.tsx'
import { EngineCatalogSettingsSection, SettingsEntry, SettingsTab } from './settings/settings.tsx'

/** Unique root-scoped SlotFactory host dispatching keyed `bizsim.studio.lab` entries. */
function StudioLabHost(props: {
  method?: string | undefined
  labProps?: StudioLabProps | undefined
  fallback?: ReactElement | null | undefined
  renderSlot?: RenderSlotFn | undefined
}): ReactElement | null {
  const method = typeof props.method === 'string' && props.method.trim() !== ''
    ? props.method.trim()
    : DEFAULT_SIMULATION_METHOD
  if (typeof props.renderSlot !== 'function' || !props.labProps) return props.fallback ?? null
  return props.renderSlot(STUDIO_LAB_SLOT, props.labProps, {
    entryKey: method,
    fallback: props.fallback ?? null,
  })
}

export function apply(ctx: ClientPluginContext): void {
  const t = ctx.locale.bind(NS)
  let tearingDown = false
  const guide = createGuide(() => (typeof ctx.get === 'function' ? ctx.get('layout') : ctx.layout) as ClientPluginContext['layout'])
  const workspaces = ctx.workspaces ?? (typeof ctx.get === 'function' ? (ctx.get('workspaces') as ClientPluginContext['workspaces']) : undefined)
  const openSelected = (workspaceId: string, runPath: string, options?: Record<string, unknown>): Promise<unknown> => (
    openCase(ctx, workspaceId, runPath, options)
  )
  const openDocument = (sessionId: string, runPath: string, relPath: string): boolean => (
    openCaseDocument(ctx.sidebarRight, sessionId, runPath, relPath)
  )
  const openResource = (address: string, options?: { preferNewPane?: boolean | undefined }): boolean => {
    if (typeof ctx.sidebarRight.openResource === 'function') {
      ctx.sidebarRight.openResource(address, options ?? { preferNewPane: true })
      return true
    }
    return false
  }
  const revealQuestionPanel = (sessionId: string, callId?: string): boolean => {
    const panels = (typeof ctx.get === 'function' ? ctx.get('userQuestionPanels') : null) as {
      reveal?: ((sid: string, cid?: string) => boolean | void) | undefined
    } | null
    if (!panels || typeof panels.reveal !== 'function') return false
    try {
      return panels.reveal(sessionId, callId) !== false
    } catch (err: unknown) {
      reportClientWarn('reveal question panel failed', err)
      return false
    }
  }
  const openCasesHub = (): void => {
    const layout = (typeof ctx.get === 'function' ? ctx.get('layout') : ctx.layout) as ClientPluginContext['layout']
    if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(CASES_ID)
  }
  const localeId = (): string => {
    try {
      const snap = typeof ctx.locale.getLocale === 'function' ? ctx.locale.getLocale() : null
      if (snap?.active) return snap.active
      return snap?.id || 'zh'
    } catch {
      return 'zh'
    }
  }
  const localeSubscribe = (listener: () => void): (() => void) => {
    try {
      return typeof ctx.locale.subscribe === 'function' ? ctx.locale.subscribe(listener) : () => {}
    } catch {
      return () => {}
    }
  }

  ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'bizsim: locale')
  ctx.effect(() => {
    const disposeStyles = injectSurfaceStyles()
    const disposeGuard = installViewerReuseGuard(ctx)
    const disposeComposerLock = installReadOnlyViewerComposerLock(ctx, t)
    const disposeLocaleSync = installHeadlessLocaleSync(ctx, localeId)
    return () => {
      tearingDown = true
      if (typeof disposeLocaleSync === 'function') disposeLocaleSync()
      if (typeof disposeComposerLock === 'function') disposeComposerLock()
      if (typeof disposeGuard === 'function') disposeGuard()
      if (typeof disposeStyles === 'function') disposeStyles()
      resetStore()
      resetSettings()
      resetQuickstartState()
      resetIntakeState()
      resetClientWarnings()
    }
  }, 'bizsim: surface styles')

  ctx.effect(() => ctx.slots.inject('sidebar.brand.mark', () => (
    ctx.slots.register({ name: 'sidebar.brand.mark', priority: -1 }, BizSimMark)
  )), 'bizsim: brand mark')

  ctx.effect(() => ctx.slots.inject('sidebar.brand.name', () => (
    ctx.slots.register({ name: 'sidebar.brand.name', priority: -1 }, () => <BizSimName name={t('brand.sidebar')} />)
  )), 'bizsim: brand name')

  ctx.effect(() => ctx.slots.inject('conversation.hero.brand.mark', () => (
    ctx.slots.register({ name: 'conversation.hero.brand.mark', priority: -1 }, (props: Record<string, unknown>) => (
      <BizSimHeroMark
        {...props}
        t={t}
        trackPreset
        onOpenGuide={guide.open}
        sessions={ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as ClientPluginContext['sessions']) : undefined)}
      />
    ))
  )), 'bizsim: hero brand mark')

  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: ID,
    kind: KIND,
    title: () => t('tab.title'),
    guide: [{
      id: ID,
      order: 5,
      icon: BizSimMark,
      title: () => t('tab.guide'),
      description: () => t('brief.title'),
    }],
  }), 'bizsim-cockpit: tab type')

  const switchToDefaultWorkspace = (): Promise<unknown> => activateDefaultBsimWorkspace(ctx)
  const resumePendingInChat = (runPath: string | null, hitl: { type: string; question: string }): Promise<unknown> => (
    resumePendingCaseInChat(ctx, runPath, hitl, t).catch((error: unknown) => {
      reportClientWarn('resume pending case failed', error)
    })
  )

  if (typeof ctx.slots.registerFactory === 'function') {
    ctx.effect(() => ctx.slots.registerFactory?.({
      name: STUDIO_LAB_HOST_FACTORY,
      scope: 'root',
      children: {
        [STUDIO_LAB_SLOT]: { kind: 'keyed', scope: 'root' },
      },
    }, StudioLabHost) ?? (() => {}), 'bizsim: studio lab factory')
  }

  Object.entries(STUDIO_LABS).forEach(([methodId, entry]) => {
    ctx.effect(() => ctx.slots.inject('bizsim.studio.lab', () => (
      ctx.slots.register({ name: 'bizsim.studio.lab', key: methodId, locale: NS }, entry.component)
    )), `bizsim: studio lab ${methodId}`)
  })

  ctx.effect(() => ctx.slots.inject('settings.section', () => (
    ctx.slots.register({
      name: 'settings.section',
      id: 'bizsim-engines',
      order: 40,
      label: () => t('settings.enginesSectionTitle'),
      locale: NS,
    }, (props: { close?: (() => void) | undefined }) => (
      <EngineCatalogSettingsSection
        t={t}
        locale={localeId}
        localeSubscribe={localeSubscribe}
        close={props.close}
        onOpenSpecimen={(specimenId) => { guide.preview(specimenId) }}
      />
    ))
  )), 'bizsim: settings engines section')

  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => (
    ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID }, (props: Partial<CockpitHubProps>) => (
      <CockpitHub
        {...props}
        t={t}
        locale={localeId}
        localeSubscribe={localeSubscribe}
        openDocument={openDocument}
        openResource={openResource}
        onUseDefaultWorkspace={switchToDefaultWorkspace}
        onResumePendingCase={resumePendingInChat}
        onOpenCases={openCasesHub}
        onOpenSpecimen={(specimenId) => { guide.preview(specimenId) }}
        BriefComponent={Brief}
        ProcessComponent={ProcessTab}
        SettingsComponent={SettingsTab}
      />
    ))
  )), 'bizsim-cockpit: tab body')

  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => (
    ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: ID }, () => chipNode(t('tab.title')))
  )), 'bizsim-cockpit: tab title')

  ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => (
    ctx.slots.register({
      name: 'sidebar.panellist',
      id: CASES_ID,
      order: 20,
      label: () => t('cases.title'),
    }, CasesNavIcon)
  )), 'bizsim-cases: sidebar panellist')

  const startNewLeadSimulation = (): Promise<unknown> => {
    const uiWorkspace = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace) as ClientPluginContext['uiWorkspace']
    const target = resolveTargetWorkspace(ctx)
    const ws = target.workspace
    const wsId = ws?.workspaceId ?? ws?.id
    if (uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
      if (wsId) {
        return Promise.resolve(uiWorkspace.openWorkspace(wsId, undefined, { agentPreset: 'lead' }))
      }
      if (typeof uiWorkspace.startSession === 'function') {
        return Promise.resolve(uiWorkspace.startSession(undefined, { agentPreset: 'lead' }))
      }
    }
    if (uiWorkspace && typeof uiWorkspace.startSession === 'function') {
      void uiWorkspace.startSession(undefined, { agentPreset: 'lead' })
      return Promise.resolve({ started: true })
    }
    if (wsId && ctx.sessions && typeof ctx.sessions.create === 'function') {
      const createSess = ctx.sessions.create.bind(ctx.sessions)
      return retireWorkspaceViewers(ctx, wsId).then(() => (
        Promise.resolve(createSess({ workspaceId: wsId, agentPreset: 'lead' })).then((sessionId) => {
          if (uiWorkspace && typeof uiWorkspace.openSession === 'function') uiWorkspace.openSession(sessionId)
          return sessionId
        })
      ))
    }
    if (uiWorkspace && typeof uiWorkspace.pickDirectory === 'function') {
      return chooseProject(ctx)
    }
    return Promise.reject(new Error(t('cases.noService')))
  }

  const resolveHostRemote = (): { agentPresets: NonNullable<ReturnType<typeof getAgentPresets>> } | undefined => {
    const agentPresets = getAgentPresets(ctx)
    return agentPresets && typeof agentPresets.list === 'function' ? { agentPresets } : undefined
  }
  const resolveDraftAttachments = (ids: readonly string[]) => {
    if (!Array.isArray(ids) || ids.length === 0) return []
    const conv = (typeof ctx.get === 'function' ? ctx.get('conversation') : ctx.conversation) as ClientPluginContext['conversation']
    return conv && typeof conv.resolveDraftAttachments === 'function'
      ? conv.resolveDraftAttachments(ids)
      : []
  }
  const triggerImportFolder = (opts: ImportFolderOptions): Promise<unknown> => importFolderForSession({ ...opts, ctx, t })

  ctx.effect(() => ctx.slots.inject('main', () => (
    ctx.slots.register({ name: 'main', key: CASES_ID }, (props: Record<string, unknown>) => (
      <Cases
        {...props}
        t={t}
        locale={localeId}
        workspaces={workspaces}
        sessions={ctx.sessions ?? (typeof ctx.get === 'function' ? (ctx.get('sessions') as ClientPluginContext['sessions']) : undefined)}
        openCase={openSelected}
        openDocument={openDocument}
        onNewSimulation={startNewLeadSimulation}
        onUseDefaultWorkspace={switchToDefaultWorkspace}
        pickProject={() => chooseProject(ctx)}
        renderBriefDocument={previewProps => (isUnreadableBrief(previewProps.p)
          ? briefNotReady({ ...previewProps, mode: 'preview', readonly: true })
          : renderFullDossier({ ...previewProps, mode: 'preview', readonly: true }))}
        renderBriefNotReady={previewProps => (isUnreadableBrief(previewProps.p)
          ? briefNotReady({ ...previewProps, mode: 'preview', readonly: true })
          : renderFullDossier({ ...previewProps, mode: 'preview', readonly: true, notReady: true }))}
      />
    ))
  )), 'bizsim-cases: main panel')

  ctx.effect(() => ctx.slots.inject('sidebar.footer.action', () => (
    ctx.slots.register({ name: 'sidebar.footer.action', id: GUIDE_ID, order: 10, locale: NS }, ({ wide }: { wide?: boolean }) => (
      <GuideFooter t={t} guide={guide} wide={wide === true} workspaces={workspaces} />
    ))
  )), 'bizsim: guide footer')
  ctx.effect(() => ctx.slots.inject('main', () => (
    ctx.slots.register({ name: 'main', key: GUIDE_ID, locale: NS }, (props: { renderFactorySlot?: RenderFactorySlotFn | undefined }) => (
      <GuidePage
        t={t}
        guide={guide}
        locale={localeId}
        localeSubscribe={localeSubscribe}
        renderFactorySlot={props.renderFactorySlot}
        renderSpecimenDossier={({ p, studio, renderFactorySlot: factoryFn }) => renderFullDossier({
          t,
          p,
          studio,
          locale: localeId(),
          mode: 'preview',
          readonly: true,
          inputActions: null,
          openDocument: undefined,
          renderFactorySlot: factoryFn,
        })}
      />
    ))
  )), 'bizsim: guide panel')

  ctx.effect(() => ctx.slots.inject('conversation.input.left', () => (
    ctx.slots.register({
      name: 'conversation.input.left',
      id: 'bizsim-settings-entry',
      order: 20,
      label: () => t('settings.entry'),
      locale: NS,
    }, (props: Record<string, unknown>) => (
      <SettingsEntry
        {...props}
        t={t}
        label={t('settings.entry')}
        title={t('settings.title')}
        locale={localeId}
        localeSubscribe={localeSubscribe}
        open={() => { openCockpitTab(ctx.sidebarRight, 'settings') }}
      />
    ))
  )), 'bizsim-settings: composer entry')

  ctx.effect(() => ctx.slots.inject('conversation.input.left', () => (
    ctx.slots.register({
      name: 'conversation.input.left',
      id: 'bizsim-import-folder',
      order: 15,
      label: () => t('intake.importFolderShort'),
      locale: NS,
    }, (props: Record<string, unknown>) => (
      <ImportFolderEntry
        {...props}
        t={t}
        resolveRemote={resolveHostRemote}
        onImportFolder={(opts) => { void triggerImportFolder(opts) }}
      />
    ))
  )), 'bizsim-intake: folder import entry')

  ctx.effect(() => ctx.slots.inject('conversation.view', () => (
    ctx.slots.register({
      name: 'conversation.view',
      id: VIEW_ID,
      order: 20,
      locale: NS,
      label: () => t('view.decision'),
      inject: (sessionId: string) => {
        const list = ctx.sessions?.list && typeof ctx.sessions.list.getSnapshot === 'function'
          ? ctx.sessions.list.getSnapshot()
          : null
        const summary = list?.byId?.[sessionId] ?? null
        return {
          cwd: summary?.cwd,
          sessionId,
          t,
          locale: localeId,
          openDocument,
          openResource,
          onResumePendingCase: resumePendingInChat,
          onRevealQuestion: revealQuestionPanel,
        }
      },
    }, DecisionView)
  )), 'bizsim: decision view')

  ctx.effect(() => ctx.slots.inject('conversation.session.header.utilities', () => (
    ctx.slots.register({
      name: 'conversation.session.header.utilities',
      id: 'bizsim-status',
      order: -4,
      locale: NS,
    }, (props: Record<string, unknown>) => (
      <SessionHeaderChip
        {...props}
        t={t}
        sidebarRight={ctx.sidebarRight}
      />
    ))
  )), 'bizsim: header utilities')

  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => (
    ctx.slots.register({
      name: 'conversation.input.dock',
      id: 'bizsim-progress',
      order: 20,
      locale: NS,
    }, (props: Record<string, unknown>) => (
      <CaseProgressDock
        {...props}
        t={t}
        sidebarRight={ctx.sidebarRight}
        onNewSimulation={() => { void startNewLeadSimulation() }}
        onResumePendingCase={resumePendingInChat}
      />
    ))
  )), 'bizsim: input dock')

  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => (
    ctx.slots.register({
      name: 'conversation.input.dock',
      id: 'bizsim-quickstart',
      order: 15,
      locale: NS,
    }, (props: Record<string, unknown>) => (
      <QuickstartDock
        {...props}
        t={t}
        resolveRemote={resolveHostRemote}
        resolveDraftAttachments={resolveDraftAttachments}
        onImportFolder={(opts) => { void triggerImportFolder(opts) }}
        onOpenCases={openCasesHub}
        onPreview={guide.preview}
        onUseDefaultWorkspace={switchToDefaultWorkspace}
      />
    ))
  )), 'bizsim: quickstart dock')

  ctx.effect(() => ctx.slots.inject('conversation.input.placeholder', () => {
    const registerPlaceholder = (): (() => void) => ctx.slots.register({
      name: 'conversation.input.placeholder',
      priority: -1,
      locale: NS,
      select: (owner: { sessionId?: string }) => {
        const sid = typeof owner.sessionId === 'string' ? owner.sessionId : ''
        if (!sid) return null
        const list = ctx.sessions?.list && typeof ctx.sessions.list.getSnapshot === 'function'
          ? ctx.sessions.list.getSnapshot()
          : null
        const session = list?.byId?.[sid] ?? null
        const key = cwdKey({ sessionId: sid, cwd: session?.cwd }, session?.cwd ?? '')
        const view = key ? (store[key] ?? null) : null
        return selectBlankLeadPlaceholder({
          sessionId: sid,
          session,
          view,
          resolveRemote: resolveHostRemote,
        })
      },
    }, (props: Record<string, unknown>) => <ComposerPlaceholder {...props} t={t} />)
    let dispose = registerPlaceholder()
    const refresh = (): void => {
      if (tearingDown) return
      dispose()
      dispose = registerPlaceholder()
    }
    const unsubPreset = subscribeHostDefaultPreset(refresh)
    const unsubView = subscribeViewSessions(refresh)
    const unsubData = onStoreData(refresh)
    return () => {
      unsubData()
      unsubView()
      unsubPreset()
      dispose()
    }
  }), 'bizsim: composer placeholder')

  registerExpertToolViews(ctx, { ns: NS, t, openResource, openDocument })
  registerTypedToolViews(ctx, {
    ns: NS,
    t,
    locale: localeId,
    openBrief: () => { openCockpitTab(ctx.sidebarRight, 'brief') },
    openDocument,
  })

  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document.actions', () => (
    ctx.slots.register({
      name: 'sidebar.right.tab.document.actions',
      id: 'bizsim-doc-actions',
      order: 10,
      locale: NS,
    }, (props: Record<string, unknown>) => (
      <CaseDocActions
        {...props}
        t={t}
        sidebarRight={ctx.sidebarRight}
      />
    ))
  )), 'bizsim: case doc actions')

  ctx.effect(() => ctx.slots.inject('sidebar.session.row.leading', () => (
    ctx.slots.register({
      name: 'sidebar.session.row.leading',
      id: 'bizsim-mark',
      order: 12,
      locale: NS,
    }, (props: Record<string, unknown>) => <SessionRowMark {...props} t={t} />)
  )), 'bizsim: session row mark')

  ctx.effect(() => ctx.slots.inject('sidebar.session.row.hover', () => (
    ctx.slots.register({
      name: 'sidebar.session.row.hover',
      id: 'bizsim-hover',
      order: 12,
      locale: NS,
    }, (props: Record<string, unknown>) => <SessionRowHover {...props} t={t} />)
  )), 'bizsim: session row hover')

  ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => (
    ctx.slots.register({
      name: 'conversation.chat.turnTail',
      id: 'bizsim-deliverable',
      order: 25,
      locale: NS,
    }, (props: Record<string, unknown>) => (
      <DeliverableTurnCard
        {...props}
        t={t}
        sidebarRight={ctx.sidebarRight}
        openDocument={openDocument}
      />
    ))
  )), 'bizsim: turn tail')

  mountEnhancements(ctx, t, {
    HeroOptionsEntry,
    openCasesHub,
    openGuide: guide.open,
    localeId,
    localeSubscribe,
    workspaces,
    resolveRemote: resolveHostRemote,
  })
}

type AgentPresetsClient = {
  list?: (() => Promise<{ ok?: boolean; value?: { presets?: readonly { id?: string; isDefault?: boolean }[] } }>) | undefined
}

function getAgentPresets(ctx: ClientPluginContext): AgentPresetsClient | undefined {
  if (typeof ctx.get !== 'function') return undefined
  return ctx.get('remote.agentPresets') as AgentPresetsClient | undefined
}

export const inject = ['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'locale', 'workspaces'] as const
