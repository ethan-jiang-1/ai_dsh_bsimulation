import { useEffect, useRef, useState, type ChangeEvent, type ReactElement } from 'react'
import { classifyPickerError, createLatestAction, resolvePickerTimeoutMs, type LatestActionController } from '../contract/async-guard.ts'
import { caseQuestion, groupCases, isClosedCaseRow, joinCases, rowNeedsHuman, sessionLivenessOf, unreadableRowHint } from '../contract/cases.ts'
import { DshButton, DshInput, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../contract/dsh-primitives.tsx'
import { localeOf, projectionState, useDefaultWorkspaceName } from '../contract/format.ts'
import { RunSetState } from '../contract/helpers.tsx'
import { isDshDefaultWorkspacePath } from '../contract/intake-actions.tsx'
import { FinalLink, Section, Skeleton, StateBox } from '../contract/primitives.tsx'
import { normalizePath, useCases, useProjection } from '../contract/store.ts'
import { useStudio } from '../contract/studio-store.ts'
import { fill, text, tr } from '../contract/style.ts'
import {
  asList,
  type BriefPreviewRenderProps,
  type CaseRunRow,
  type JoinedCaseItem,
  type LocaleGetter,
  type OpenDocumentFn,
  type SessionsService,
  type SessionsSnapshot,
  type Translator,
  type WorkspacesService,
} from '../contract/types.ts'
import { CaseCard, CasesNavIcon } from './case-card.tsx'

export { CaseCard, CasesNavIcon }

function unreadableDetailBody(t: Translator, row?: CaseRunRow | null): ReactElement {
  return (
    <StateBox error>
      <div>{unreadableRowHint(t, row)}</div>
      {row?.error
        ? <p className="bsim-note bsim-note--muted" style={{ marginTop: 6 }}>{row.error}</p>
        : null}
    </StateBox>
  )
}

function CaseDetailPane(props: {
  t: Translator
  locale?: LocaleGetter | undefined
  selected: JoinedCaseItem
  showWorkspace: boolean
  sessionId: string | null
  openDocument?: OpenDocumentFn | undefined
  openWithDoc?: ((rel: string) => void) | undefined
  openError?: string | null | undefined
  busy: boolean
  disableOpen: boolean
  open: () => void
  close: () => void
  renderBriefDocument?: ((p: BriefPreviewRenderProps) => ReactElement) | undefined
  renderBriefNotReady?: ((p: BriefPreviewRenderProps) => ReactElement) | undefined
}): ReactElement {
  const { t, selected } = props
  const rowError = selected.row.error ?? ''
  const key = !rowError ? selected.row.path : null
  const view = useProjection(key)
  const studioView = useStudio(key)
  const docSessionId = selected.row.sessionId || props.sessionId || null
  const openWithDoc = props.openWithDoc
  const propOpenDoc = props.openDocument
  const openDetailDocument: OpenDocumentFn | undefined = typeof openWithDoc === 'function'
    ? (_sid, _rpath, rel) => { openWithDoc(rel); return true }
    : (typeof propOpenDoc === 'function'
      ? (sid, rpath, rel) => propOpenDoc(sid, rpath, rel)
      : undefined)
  const p = view.data
  const state = projectionState(view)
  let body: ReactElement
  if (rowError) {
    body = unreadableDetailBody(t, selected.row)
  } else if (view.loading && !p) {
    body = <Skeleton />
  } else if (state.kind === 'run-set') {
    body = <RunSetState t={t} workspace={state.workspace} runSet={selected.row.path} />
  } else if (state.kind === 'no-case') {
    body = (
      <StateBox>
        <div>{tr(t, 'brief.noCase')}</div>
        <div>{tr(t, 'brief.noCaseHint')}</div>
      </StateBox>
    )
  } else if (!p) {
    body = <StateBox error>{tr(t, 'brief.error')}</StateBox>
  } else if (p.schema_compat === 'future' || p.legacy) {
    body = (
      <StateBox>
        <div>{tr(t, p.schema_compat === 'future' ? 'brief.futureSchema' : 'brief.legacy')}</div>
        <FinalLink
          cwd={selected.row.path}
          sessionId={docSessionId}
          preferRunHref
          runPath={p.run?.path ?? selected.row.path}
          finalExists={p.final?.exists === true}
          openDocument={openDetailDocument}
          label={tr(t, 'brief.final')}
          failedLabel={tr(t, 'doc.openFailed')}
        />
      </StateBox>
    )
  } else {
    const previewProps: BriefPreviewRenderProps = {
      t,
      p,
      studio: studioView.data,
      studioError: key ? studioView.error : null,
      cwd: selected.row.path,
      sessionId: docSessionId,
      locale: localeOf({ locale: props.locale }),
      preferRunHref: true,
      readonly: true,
      openDocument: openDetailDocument,
    }
    if (p.readiness?.state !== 'ready' && p.readiness?.state !== 'ready_with_gaps') {
      body = props.renderBriefNotReady
        ? props.renderBriefNotReady(previewProps)
        : <StateBox>{tr(t, 'brief.notReady')}</StateBox>
    } else {
      body = props.renderBriefDocument
        ? props.renderBriefDocument(previewProps)
        : <StateBox>{caseQuestion(t, selected.row.question)}</StateBox>
    }
  }
  const detailTitle = rowError
    ? text(selected.row.slug, tr(t, 'cases.unreadable'))
    : caseQuestion(t, selected.row.question)

  return (
    <aside className="bsim-cases-detail" aria-label={selected.row.slug || tr(t, 'brief.title')}>
      <div className="bsim-cases-detail-head">
        <div style={{ minWidth: 0, flex: '1 1 200px', overflowWrap: 'anywhere' }}>
          <div className="bsim-case-question-title" style={{ marginBottom: 4 }} title={text(selected.row.slug, '') || undefined}>
            {detailTitle}
          </div>
          {props.showWorkspace
            ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="bsim-case-ws-pill">{text(selected.workspace.title, text(selected.workspace.workspaceId, ''))}</span>
              </div>
            )
            : null}
        </div>
        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
          <DshButton
            type="button"
            variant="primary"
            size="sm"
            disabled={Boolean(selected.row.error) || props.busy || props.disableOpen}
            onClick={props.open}
          >
            {props.busy ? tr(t, 'cases.opening') : tr(t, 'cases.open')}
          </DshButton>
          <DshButton type="button" variant="ghost" size="sm" onClick={props.close}>
            {tr(t, 'cases.closePreview')}
          </DshButton>
        </div>
      </div>
      {props.openError
        ? (
          <div className="bsim-state bsim-state--error bsim-cases-detail-error" role="alert" style={{ marginBottom: 10 }}>
            {`${tr(t, 'cases.openFailed')}: ${props.openError}`}
          </div>
        )
        : null}
      {body}
    </aside>
  )
}

function filterItems(items: readonly JoinedCaseItem[], filter: string, query: string): JoinedCaseItem[] {
  const q = query.trim().toLowerCase()
  return items.filter((item) => {
    const hasRowError = Boolean(item.row.error)
    if (filter === 'needsYou' && (hasRowError || !rowNeedsHuman(item.row))) return false
    if (filter === 'active' && (hasRowError || isClosedCaseRow(item.row) || rowNeedsHuman(item.row))) return false
    if (filter === 'closed' && (hasRowError || !isClosedCaseRow(item.row))) return false
    if (!q) return true
    const hay = [item.workspace.title, item.workspace.workspaceId, item.row.slug, item.row.question].join(' ').toLowerCase()
    return hay.includes(q)
  })
}

export interface CasesProps {
  t?: Translator | undefined
  locale?: LocaleGetter | undefined
  sessionId?: string | undefined
  sessions?: SessionsService | undefined
  workspaces?: WorkspacesService | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  openCase?: ((workspaceId: string, runPath: string, opts?: Record<string, unknown>) => Promise<unknown>) | undefined
  openDocument?: OpenDocumentFn | undefined
  onNewSimulation?: (() => Promise<unknown> | void) | undefined
  onUseDefaultWorkspace?: (() => Promise<unknown> | void) | undefined
  pickProject?: (() => Promise<string | null>) | undefined
  pickTimeoutMs?: number | undefined
  renderBriefDocument?: ((p: BriefPreviewRenderProps) => ReactElement) | undefined
  renderBriefNotReady?: ((p: BriefPreviewRenderProps) => ReactElement) | undefined
}

function resolveEmptyStatePrimary(
  t: Translator,
  hasCustomWorkspace: boolean,
  defaultWsName: string,
  busy: boolean,
  props: CasesProps,
): { action: (() => Promise<unknown> | void) | null; label: string } {
  const action = hasCustomWorkspace
    ? (props.onNewSimulation ?? props.onUseDefaultWorkspace ?? null)
    : (props.onUseDefaultWorkspace ?? props.onNewSimulation ?? null)
  const label = busy
    ? tr(t, 'settings.switchingWorkspace')
    : (!hasCustomWorkspace && defaultWsName && defaultWsName !== 'default-bsim-workspace'
      ? fill(tr(t, 'settings.useDefaultBsimWorkspace'), { name: defaultWsName })
      : tr(t, 'cases.startFirst'))
  return { action, label }
}

export function Cases(props: CasesProps): ReactElement {
  const t: Translator = props.t ?? (key => key)
  const resolvedSessionId = props.useSessions
    ? props.useSessions((state) => {
      const byId = state.byId ?? {}
      if (props.sessionId && byId[props.sessionId]) return props.sessionId
      for (const [k, candidate] of Object.entries(byId)) {
        if (candidate?.retainedBy && (candidate.retainedBy.mainView ?? 0) > 0) {
          return candidate.id || k
        }
      }
      return props.sessionId
    })
    : props.sessionId
  const currentCwd = props.useSessions
    ? props.useSessions((state) => {
      const session = state.byId && resolvedSessionId ? state.byId[resolvedSessionId] : undefined
      return session?.cwd
    })
    : undefined
  const fallbackSessionId = props.useSessions
    ? props.useSessions((state) => {
      const byId = state.byId ?? {}
      const keys = Object.keys(byId)
      return keys[0] ? (byId[keys[0]]?.id || keys[0]) : undefined
    })
    : undefined
  const hookSessionSnapshot = props.useSessions ? props.useSessions(state => state) : null
  const sessionsList = props.sessions?.list ?? null
  const [, setSessionTick] = useState(0)
  useEffect(() => {
    if (!sessionsList || typeof sessionsList.subscribe !== 'function') return undefined
    return sessionsList.subscribe(() => { setSessionTick(v => v + 1) })
  }, [sessionsList])
  const listSessionSnapshot = sessionsList && typeof sessionsList.getSnapshot === 'function' ? sessionsList.getSnapshot() : null
  const sessionSnapshot = listSessionSnapshot ?? hookSessionSnapshot
  const [refresh, setRefresh] = useState(0)
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const hasHostOverlay = (): boolean => (
    typeof document !== 'undefined'
    && 'querySelector' in document
    && Boolean(document.querySelector('[data-shortcut-modal], [role="dialog"], [role="menu"], [role="listbox"]'))
  )
  useEffect(() => {
    if (!selectedPath || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (hasHostOverlay()) return
      setSelectedPath(null)
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey) }
  }, [selectedPath])

  const loaded = useCases(props.workspaces, refresh, resolvedSessionId)
  const view = loaded.view
  const joined = joinCases(loaded.items, view.rows, loaded.paths)
  const filtered = filterItems(joined.cases, filter, search)
  const selectedItem = selectedPath
    ? filtered.find(item => normalizePath(item.row.path) === normalizePath(selectedPath)) ?? null
    : null
  const snapshot = loaded.snapshot
  const workspaceError = snapshot?.error
    ? (typeof snapshot.error === 'string' ? snapshot.error : text(snapshot.error.message, ''))
    : null
  const workspacePending = !snapshot || snapshot.phase !== 'ready'
  useEffect(() => {
    if (selectedPath && !workspacePending && !view.loading && !selectedItem) {
      setSelectedPath(null)
    }
  }, [selectedPath, workspacePending, view.loading, selectedItem])

  const [opening, setOpening] = useState<{ id: string | null; error: string | null }>({ id: null, error: null })
  const [picking, setPicking] = useState<{
    busy: boolean
    error: string | null
    canceled: boolean
    workspace: string | null
  }>({ busy: false, error: null, canceled: false, workspace: null })
  const [switchingDefault, setSwitchingDefault] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null })
  const hasCustomWorkspace = loaded.items.some(w => Boolean(w.path && !isDshDefaultWorkspacePath(w.path)))
  const hasAbnormalEmptyRow = asList(view.rows).some(r => Boolean(r.error || r.legacyRun))
  const defaultWsName = useDefaultWorkspaceName(
    !workspacePending
    && !view.loading
    && !view.error
    && joined.cases.length === 0
    && !hasCustomWorkspace
    && typeof props.onUseDefaultWorkspace === 'function',
  )
  const pickActionRef = useRef<LatestActionController | null>(null)
  pickActionRef.current ??= createLatestAction()
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      pickActionRef.current?.cancel()
    }
  }, [])

  const retry = (): void => { setRefresh(prev => prev + 1) }
  const retryButton = (
    <div style={{ marginTop: 6 }}>
      <DshButton type="button" variant="ghost" size="sm" onClick={retry}>{tr(t, 'cases.refresh')}</DshButton>
    </div>
  )
  const openSeqRef = useRef(0)
  const openSelected = (workspaceId: string, runPath: string, options?: Record<string, unknown>): void => {
    if (typeof props.openCase !== 'function') {
      setOpening({ id: null, error: tr(t, 'cases.noService') })
      return
    }
    const seq = ++openSeqRef.current
    const token = runPath || workspaceId
    setOpening({ id: token, error: null })
    void props.openCase(workspaceId, runPath, options).then(() => {
      if (!mountedRef.current || openSeqRef.current !== seq) return
      setOpening({ id: null, error: null })
    }).catch((err: unknown) => {
      if (!mountedRef.current || openSeqRef.current !== seq) return
      setOpening({ id: null, error: err instanceof Error ? err.message : String(err) })
    })
  }

  const count = joined.cases.length
  const newAction = (
    <DshButton
      variant="primary"
      size="sm"
      onClick={() => {
        const start = typeof props.onNewSimulation === 'function' ? props.onNewSimulation : null
        if (!start) return
        void Promise.resolve(start()).catch((err: unknown) => {
          setOpening({ id: null, error: err instanceof Error ? err.message : String(err) })
        })
      }}
    >
      {tr(t, 'cases.newSession')}
    </DshButton>
  )
  const renderHeadBar = (showNewAction: boolean): ReactElement => (
    <div className="bsim-cases-head">
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <h1>{tr(t, 'cases.title')}</h1>
        {count ? <span className="bsim-note" style={{ margin: 0 }}>{tr(t, 'cases.found').replace('{n}', String(count))}</span> : null}
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <DshButton type="button" variant="ghost" size="sm" onClick={retry}>{tr(t, 'cases.refresh')}</DshButton>
        {showNewAction ? newAction : null}
      </div>
    </div>
  )
  const headBar = renderHeadBar(count > 0)
  const wrapMaster = (content: ReactElement, showNewAction = true): ReactElement => (
    <section
      className="bsim-cases-page"
      aria-label={tr(t, 'cases.title')}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented && !hasHostOverlay() && selectedPath) setSelectedPath(null)
      }}
    >
      <div className="bsim-cases-master">
        <div className="bsim-cases-inner">
          {renderHeadBar(showNewAction)}
          {content}
        </div>
      </div>
    </section>
  )

  if (!props.workspaces) return wrapMaster(<StateBox error>{tr(t, 'cases.noService')}</StateBox>)
  if (workspaceError) return wrapMaster(<div><StateBox error>{tr(t, 'cases.error')}{retryButton}</StateBox></div>)
  if ((workspacePending || view.loading) && joined.cases.length === 0) return wrapMaster(<Skeleton />, false)
  if (view.error && joined.cases.length === 0) return wrapMaster(<div><StateBox error>{tr(t, 'cases.error')}{retryButton}</StateBox></div>, false)
  if (joined.cases.length === 0) {
    const emptyPrimary = resolveEmptyStatePrimary(t, hasCustomWorkspace, defaultWsName, switchingDefault.busy, props)
    const primaryStart = emptyPrimary.action
    const pickFn = props.pickProject
    return wrapMaster(
      <div>
        <StateBox>{tr(t, 'cases.empty')}</StateBox>
        <p className="bsim-note">{tr(t, 'cases.entryHint')}</p>
        {primaryStart
          ? (
            <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <DshButton
                type="button"
                variant="primary"
                size="sm"
                disabled={switchingDefault.busy}
                onClick={() => {
                  if (switchingDefault.busy) return
                  setSwitchingDefault({ busy: true, error: null })
                  void Promise.resolve().then(() => primaryStart()).then(() => {
                    setSwitchingDefault({ busy: false, error: null })
                    retry()
                  }).catch((err: unknown) => {
                    setSwitchingDefault({ busy: false, error: err instanceof Error ? err.message : String(err) })
                  })
                }}
              >
                {emptyPrimary.label}
              </DshButton>
            </div>
          )
          : null}
        <details className="bsim-cases-advanced">
          <summary>{tr(t, 'cases.advancedToggle')}</summary>
          <p className="bsim-note" style={{ marginTop: 6 }}>{tr(t, 'cases.pickHint')}</p>
          <div style={{ marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <DshButton
              type="button"
              variant={primaryStart ? 'outline' : 'primary'}
              size="sm"
              disabled={picking.busy || typeof pickFn !== 'function'}
              onClick={() => {
                if (picking.busy || typeof pickFn !== 'function') return
                const timeoutMs = resolvePickerTimeoutMs(props.pickTimeoutMs)
                setPicking(prev => ({ busy: true, error: null, canceled: false, workspace: prev.workspace }))
                void pickActionRef.current?.run(() => pickFn(), { timeoutMs }).then((res) => {
                  if (!mountedRef.current || res.stale) return
                  const picked = res.value ?? null
                  setPicking(prev => ({ busy: false, error: null, canceled: picked === null, workspace: picked || prev.workspace }))
                  if (picked) retry()
                }).catch((err: unknown) => {
                  if (!mountedRef.current) return
                  const kind = classifyPickerError(err)
                  const msg = kind === 'no-picker'
                    ? tr(t, 'cases.pickUnavailable')
                    : kind === 'timeout'
                      ? tr(t, 'cases.pickTimeout')
                      : (err instanceof Error ? err.message : String(err))
                  setPicking(prev => ({ busy: false, error: msg, canceled: false, workspace: prev.workspace }))
                })
              }}
            >
              {picking.busy ? tr(t, 'cases.picking') : tr(t, 'cases.pickProject')}
            </DshButton>
          </div>
        </details>
        {switchingDefault.error ? <p className="bsim-state bsim-state--error">{`${tr(t, 'settings.switchFailed')}: ${switchingDefault.error}`}</p> : null}
        {picking.canceled ? <p className="bsim-note">{tr(t, 'cases.pickCanceled')}</p> : null}
        {picking.error ? <p className="bsim-state bsim-state--error">{`${tr(t, 'cases.pickFailed')}: ${picking.error}`}</p> : null}
        {joined.notRun && hasAbnormalEmptyRow ? <p className="bsim-note">{fill(tr(t, 'cases.notRun'), { n: joined.notRun })}</p> : null}
      </div>,
      false,
    )
  }

  const hostBound = view.currentRun !== undefined
  let boundRun = hostBound ? view.currentRun : currentCwd
  if (!hostBound) {
    for (const c of joined.cases) {
      if (resolvedSessionId && c.row.sessionId === resolvedSessionId) {
        boundRun = c.row.path
        break
      }
    }
  }
  const groups = groupCases(filtered, boundRun)
  const openItem = (item: JoinedCaseItem, openDoc?: string): void => {
    if (item.row.error) return
    openSelected(item.workspace.workspaceId ?? item.workspace.id ?? '', item.row.path, {
      view: true,
      workspacePath: item.workspace.path,
      sessionId: item.row.sessionId || undefined,
      openDoc,
    })
  }
  const anyOpening = opening.id !== null
  const showWorkspace = joined.workspaceCount > 1
  const questionCounts = new Map<string, number>()
  for (const item of filtered) {
    if (item.row.error) continue
    const q = caseQuestion(t, item.row.question)
    questionCounts.set(q, (questionCounts.get(q) ?? 0) + 1)
  }
  const renderGroup = (key: string, label: string, groupItems: readonly JoinedCaseItem[]): ReactElement | null => {
    if (!groupItems.length) return null
    return (
      <Section key={key} title={label}>
        <div className="bsim-list">
          {groupItems.map(item => (
            <CaseCard
              key={item.row.path}
              t={t}
              locale={props.locale}
              workspace={item.workspace}
              row={item.row}
              showWorkspace={showWorkspace}
              showSlug={!item.row.error && (questionCounts.get(caseQuestion(t, item.row.question)) ?? 0) > 1}
              sessionLiveness={sessionLivenessOf(item.row, sessionSnapshot, snapshot)}
              selected={Boolean(selectedItem && normalizePath(item.row.path) === normalizePath(selectedItem.row.path))}
              current={Boolean(boundRun) && normalizePath(item.row.path) === normalizePath(boundRun)}
              busy={opening.id === item.row.path}
              disableOpen={anyOpening && opening.id !== item.row.path}
              onSelect={(nextPath) => { setSelectedPath(nextPath) }}
              open={() => { openItem(item) }}
            />
          ))}
        </div>
      </Section>
    )
  }
  const filters: readonly [string, string][] = [
    ['all', 'cases.filterAll'],
    ['needsYou', 'cases.filterAttention'],
    ['active', 'cases.filterActive'],
    ['closed', 'cases.filterClosed'],
  ]
  const useNativeInput = hasDshPrimitives() || Boolean(PRIMITIVES && isHostPrimitive(PRIMITIVES.Input))
  const handleSearchChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setSearch(event.target.value)
  }
  const masterContent = (
    <div className="bsim-cases-master">
      <div className="bsim-cases-inner">
        {headBar}
        <div className="bsim-filter-row" role="group" aria-label={tr(t, 'cases.title')}>
          {filters.map(([fKey, fLabel]) => {
            const active = filter === fKey
            return (
              <button
                key={fKey}
                type="button"
                aria-pressed={active}
                className={`bsim-filter-pill${active ? ' bsim-filter-pill--active' : ''}`}
                onClick={() => { setFilter(fKey) }}
              >
                {tr(t, fLabel)}
              </button>
            )
          })}
        </div>
        <div className="bsim-search-row">
          {useNativeInput
            ? (
              <DshInput
                type="search"
                aria-label={tr(t, 'cases.searchPlaceholder')}
                placeholder={tr(t, 'cases.searchPlaceholder')}
                value={search}
                onChange={handleSearchChange}
              />
            )
            : (
              <input
                className="bsim-input"
                type="search"
                aria-label={tr(t, 'cases.searchPlaceholder')}
                placeholder={tr(t, 'cases.searchPlaceholder')}
                value={search}
                onChange={handleSearchChange}
              />
            )}
        </div>
        {view.error ? <div className="bsim-state bsim-state--error" style={{ marginBottom: 10 }}>{tr(t, 'cases.error')}{retryButton}</div> : null}
        {opening.error ? <div className="bsim-state bsim-state--error" style={{ marginBottom: 10 }}>{`${tr(t, 'cases.openFailed')}: ${opening.error}`}</div> : null}
        {joined.notRun ? <p className="bsim-note">{fill(tr(t, 'cases.notRun'), { n: joined.notRun })}</p> : null}
        {filtered.length === 0 ? <StateBox>{tr(t, 'cases.noMatches')}</StateBox> : null}
        {renderGroup('needsYou', tr(t, 'cases.needsYou'), groups.needsYou)}
        {renderGroup('active', tr(t, 'cases.active'), groups.active)}
        {renderGroup('closed', tr(t, 'cases.closed'), groups.closed)}
        {renderGroup('unreadable', tr(t, 'cases.unreadableGroup'), groups.unreadable)}
      </div>
    </div>
  )

  return (
    <section
      className={`bsim-cases-page${selectedItem ? ' bsim-cases-page--detail' : ''}`}
      data-bsim-surface="cases"
      aria-label={tr(t, 'cases.title')}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.defaultPrevented && !hasHostOverlay() && selectedItem) setSelectedPath(null)
      }}
    >
      {masterContent}
      {selectedItem
        ? (
          <CaseDetailPane
            t={t}
            locale={props.locale}
            selected={selectedItem}
            showWorkspace={showWorkspace}
            sessionId={selectedItem.row.sessionId || resolvedSessionId || fallbackSessionId || null}
            openDocument={props.openDocument}
            openWithDoc={typeof props.openCase === 'function' ? (rel) => { openItem(selectedItem, rel) } : undefined}
            openError={opening.error}
            busy={opening.id === selectedItem.row.path}
            disableOpen={anyOpening && opening.id !== selectedItem.row.path}
            open={() => { openItem(selectedItem) }}
            close={() => { setSelectedPath(null) }}
            renderBriefDocument={props.renderBriefDocument}
            renderBriefNotReady={props.renderBriefNotReady}
          />
        )
        : null}
    </section>
  )
}
