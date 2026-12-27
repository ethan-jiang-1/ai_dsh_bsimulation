import { useEffect, useState, type ReactElement } from 'react'
import {
  classifyIngestFileReadability,
  deriveIngestFileNotices,
  isGatingIngestNotice,
  type IngestFileRecord,
  type IngestNoticeCode,
  type IngestSummary,
} from '../../shared/ingest-contract.ts'
import { bump, classifyPickerError, createGeneration, createLatestAction, resolvePickerTimeoutMs, type LatestActionController } from './async-guard.ts'
import { DshButton, dshIcon } from './dsh-primitives.tsx'
import { reportClientWarn } from './diagnostics.ts'
import { pickDirectoryFromHost } from './format.ts'
import { cwdKey, onStoreReset, useProjection } from './store.ts'
import { tr } from './style.ts'
import {
  asList,
  type ClientPluginContext,
  type ComposerBlockState,
  type InputActions,
  type ProjectionViewState,
  type SessionSummary,
  type SessionsSnapshot,
  type Translator,
} from './types.ts'
import { deriveSessionMode, sessionCapabilities } from './view-model.ts'
import { isResumedSession, isViewSession, subscribeViewSessions } from './viewer-lock.ts'
import { decodeIntakeImport, type IntakeImportResult } from './wire.ts'

export {
  classifyIngestFileReadability,
  deriveIngestFileNotices,
  isGatingIngestNotice,
  type IngestFileRecord,
  type IngestNoticeCode,
  type IngestSummary,
}

export type { IntakeImportResult } from './wire.ts'

export type IntakeState =
  | { status: 'picking' }
  | { status: 'importing' }
  | { status: 'ready'; result: IntakeImportResult }
  | { status: 'error'; errorCode: string; errorMessage: string }

export interface RemoteAgentPresetsLike {
  agentPresets?: {
    list?: (() => Promise<{ ok?: boolean; value?: { presets?: readonly { id?: string; isDefault?: boolean }[] } }>) | undefined
  } | undefined
}

export type ComposerPlaceholderMode = 'default' | 'idea'

const intakeBySession = new Map<string, IntakeState>()
const composerPlaceholderModeBySession = new Map<string, ComposerPlaceholderMode>()
let intakeListeners: (() => void)[] = []
let heroLeadOwner = ''
let heroLeadState: boolean | null = null
let heroLeadListeners: (() => void)[] = []
let resolvedHostDefaultPreset: string | undefined
let hostDefaultPending: Promise<void> | null = null
let hostDefaultListeners: (() => void)[] = []
let optionalRemote: RemoteAgentPresetsLike | null = null
const hostDefaultGeneration = createGeneration()
const pickActionsBySession = new Map<string, LatestActionController>()
const quickstartGuideBySession = new Map<string, boolean>()

function notify(list: readonly (() => void)[]): void {
  list.slice().forEach((fn) => { fn() })
}

export function resetIntakeState(): void {
  bump(hostDefaultGeneration)
  intakeBySession.clear()
  composerPlaceholderModeBySession.clear()
  intakeListeners = []
  heroLeadOwner = ''
  heroLeadState = null
  heroLeadListeners = []
  resolvedHostDefaultPreset = undefined
  hostDefaultPending = null
  hostDefaultListeners = []
  optionalRemote = null
  for (const act of pickActionsBySession.values()) act.cancel()
  pickActionsBySession.clear()
  quickstartGuideBySession.clear()
}

export function setQuickstartGuideActive(sessionId: string | null | undefined, active: boolean): void {
  const key = sessionId || '__hero__'
  const next = active
  if (Boolean(quickstartGuideBySession.get(key)) === next) return
  if (next) quickstartGuideBySession.set(key, true)
  else quickstartGuideBySession.delete(key)
  notify(intakeListeners)
}

export function isQuickstartGuideActive(sessionId?: string | null): boolean {
  return Boolean(quickstartGuideBySession.get(sessionId || '__hero__'))
}

export function setHeroLeadActive(sessionId: string | null | undefined, active: boolean): void {
  const next = active
  heroLeadOwner = sessionId || '__hero__'
  if (heroLeadState === next) return
  heroLeadState = next
  notify(heroLeadListeners)
}

export function clearHeroLeadActive(sessionId?: string | null): void {
  const key = sessionId || '__hero__'
  if (heroLeadOwner !== key || heroLeadState === null) return
  heroLeadOwner = ''
  heroLeadState = null
  notify(heroLeadListeners)
}

function useListenerTick(getList: () => (() => void)[], setList: (next: (() => void)[]) => void): void {
  const [, setTick] = useState(0)
  useEffect(() => {
    const fn = (): void => { setTick(v => v + 1) }
    getList().push(fn)
    return () => { setList(getList().filter(item => item !== fn)) }
  }, [getList, setList])
}

export function useHeroLeadActive(): boolean | null {
  useListenerTick(() => heroLeadListeners, (next) => { heroLeadListeners = next })
  return heroLeadState
}

export function setOptionalRemote(remote: RemoteAgentPresetsLike | null | undefined): void {
  optionalRemote = remote ?? null
  if (optionalRemote && resolvedHostDefaultPreset === undefined) {
    readHostDefaultPreset(optionalRemote)
  }
}

export function subscribeHostDefaultPreset(fn: () => void): () => void {
  hostDefaultListeners.push(fn)
  return () => {
    hostDefaultListeners = hostDefaultListeners.filter(item => item !== fn)
  }
}

export function readHostDefaultPreset(remote?: RemoteAgentPresetsLike | null): string | undefined {
  if (resolvedHostDefaultPreset !== undefined) return resolvedHostDefaultPreset
  const target = remote ?? optionalRemote
  if (!target?.agentPresets || typeof target.agentPresets.list !== 'function') return undefined
  if (!hostDefaultPending) {
    const generation = hostDefaultGeneration.value
    hostDefaultPending = Promise.resolve(target.agentPresets.list())
      .then((res) => {
        if (generation !== hostDefaultGeneration.value) return
        hostDefaultPending = null
        const presets = asList(res.ok ? res.value?.presets : undefined)
        const def = presets.find(item => Boolean(item.isDefault))
        resolvedHostDefaultPreset = def?.id ?? ''
        notify(hostDefaultListeners)
      })
      .catch((err: unknown) => {
        if (generation !== hostDefaultGeneration.value) return
        hostDefaultPending = null
        reportClientWarn('agentPresets default fallback', err)
        resolvedHostDefaultPreset = ''
        notify(hostDefaultListeners)
      })
  }
  return undefined
}

export function setIntakeError(sessionId: string | null | undefined, code: string, message?: string): void {
  if (!sessionId) return
  intakeBySession.set(sessionId, { status: 'error', errorCode: code || 'generic', errorMessage: message ?? '' })
  notify(intakeListeners)
}

onStoreReset(resetIntakeState)

export function getIntakeState(sessionId?: string | null): IntakeState | null {
  return sessionId ? (intakeBySession.get(sessionId) ?? null) : null
}

export function clearIntakeState(sessionId?: string | null): void {
  if (!sessionId || !intakeBySession.has(sessionId)) return
  intakeBySession.delete(sessionId)
  notify(intakeListeners)
}

export function useIntakeState(sessionId?: string | null): IntakeState | null {
  useListenerTick(() => intakeListeners, (next) => { intakeListeners = next })
  return getIntakeState(sessionId)
}

export function getComposerPlaceholderMode(sessionId?: string | null): ComposerPlaceholderMode {
  return sessionId ? (composerPlaceholderModeBySession.get(sessionId) ?? 'default') : 'default'
}

export function setComposerPlaceholderMode(sessionId: string | null | undefined, mode: ComposerPlaceholderMode): void {
  if (!sessionId) return
  const current = composerPlaceholderModeBySession.get(sessionId) ?? 'default'
  if (current === mode) return
  if (mode === 'default') composerPlaceholderModeBySession.delete(sessionId)
  else composerPlaceholderModeBySession.set(sessionId, mode)
  notify(intakeListeners)
}

export function useComposerPlaceholderMode(sessionId?: string | null): ComposerPlaceholderMode {
  useListenerTick(() => intakeListeners, (next) => { intakeListeners = next })
  return getComposerPlaceholderMode(sessionId)
}

export function isDshDefaultWorkspacePath(cwd?: string | null): boolean {
  if (typeof cwd !== 'string' || cwd.trim() === '') return false
  const parts = cwd.replace(/\\/g, '/').replace(/\/+$/, '').split('/')
  const leaf = parts[parts.length - 1] ?? ''
  const parent = parts[parts.length - 2] ?? ''
  return leaf === 'default-workspace' && (parent === 'deepseek-harness' || parent === 'workspaces')
}

const INTAKE_ERROR_KEYS: Readonly<Record<string, string>> = {
  'no-workspace': 'settings.noWorkspace',
  'no-picker': 'intake.err.noPicker',
  'picker-timeout': 'intake.err.pickerTimeout',
  'dsh-default-workspace': 'intake.err.defaultWorkspace',
  unsupported_standalone_excel: 'intake.err.excel',
  unsupported_legacy_office: 'intake.err.legacyOffice',
  scanned_pdf: 'intake.err.scannedPdf',
  all_scanned_pdf: 'intake.err.scannedPdf',
  no_readable_documents: 'intake.err.noDocs',
  file_limit_exceeded: 'intake.err.limit',
  total_size_exceeded: 'intake.err.limit',
  file_too_large: 'intake.err.limit',
  directory_too_deep: 'intake.err.limit',
  sensitive_source_path: 'intake.err.sensitive',
  source_contains_workspace: 'intake.err.sensitive',
  source_inside_run_set: 'intake.err.sensitive',
}

export function intakeErrorKey(code?: string | null): string {
  return (code ? INTAKE_ERROR_KEYS[code] : undefined) ?? 'intake.err.generic'
}

function setSessionState(sessionId: string, next: IntakeState | null): void {
  if (!sessionId) return
  if (next === null) intakeBySession.delete(sessionId)
  else intakeBySession.set(sessionId, next)
  notify(intakeListeners)
}

function failIntake(sessionId: string, code: string, error: string): { ok: false; code: string; error: string } {
  setSessionState(sessionId, { status: 'error', errorCode: code, errorMessage: error })
  return { ok: false, code, error }
}

function insertReferenceIntoComposer(inputActions: InputActions | null | undefined, refLine: string): boolean {
  if (!inputActions || !refLine) return false
  if (typeof inputActions.insertText === 'function') {
    if (typeof inputActions.captureInsertion === 'function') {
      const span = inputActions.captureInsertion()
      if (span && inputActions.insertText(refLine, span) !== false) return true
      return false
    }
    if (inputActions.insertText.length <= 1) {
      return inputActions.insertText(refLine) !== false
    }
    return false
  }
  if (typeof inputActions.setDraft === 'function') {
    inputActions.setDraft(refLine)
    return true
  }
  return false
}

export interface ImportFolderOptions {
  ctx?: ClientPluginContext | null | undefined
  sessionId?: string | undefined
  workspace?: string | undefined
  inputActions?: InputActions | null | undefined
  t?: Translator | undefined
  pickTimeoutMs?: number | undefined
}

export function importFolderForSession(opts?: ImportFolderOptions | null): Promise<{
  ok: boolean
  busy?: boolean
  cancelled?: boolean
  code?: string
  error?: string
  result?: IntakeImportResult
}> {
  const ctx = opts?.ctx
  const sessionId = opts?.sessionId ?? ''
  const workspace = opts?.workspace ?? ''
  const inputActions = opts?.inputActions
  const t: Translator = opts?.t ?? (k => k)

  const uiWorkspace = ctx && (typeof ctx.get === 'function' ? (ctx.get('uiWorkspace') as ClientPluginContext['uiWorkspace']) : ctx.uiWorkspace)
  const g = globalThis as { __DSH_DIRECTORY_PICKER__?: { pick?: () => unknown } }
  const desktopPicker = g.__DSH_DIRECTORY_PICKER__
  const hasPicker = Boolean(
    (desktopPicker && typeof desktopPicker.pick === 'function')
    || (uiWorkspace && typeof uiWorkspace.pickDirectory === 'function'),
  )
  if (!hasPicker) return Promise.resolve(failIntake(sessionId, 'no-picker', tr(t, 'intake.err.noPicker')))
  if (!workspace || workspace.trim() === '') return Promise.resolve(failIntake(sessionId, 'no-workspace', tr(t, 'settings.noWorkspace')))
  if (isDshDefaultWorkspacePath(workspace)) {
    return Promise.resolve(failIntake(sessionId, 'dsh-default-workspace', tr(t, 'intake.err.defaultWorkspace')))
  }
  const curState = sessionId ? intakeBySession.get(sessionId) : undefined
  if (curState && (curState.status === 'picking' || curState.status === 'importing')) {
    return Promise.resolve({ ok: false, busy: true })
  }
  const pickKey = sessionId || '__global__'
  let action = pickActionsBySession.get(pickKey)
  if (!action) {
    action = createLatestAction()
    pickActionsBySession.set(pickKey, action)
  }
  const runGen = hostDefaultGeneration.value
  const timeoutMs = resolvePickerTimeoutMs(opts?.pickTimeoutMs)
  setSessionState(sessionId, { status: 'picking' })

  return action.run(() => pickDirectoryFromHost(ctx), { timeoutMs }).then((pickRes) => {
    if (pickRes.stale || runGen !== hostDefaultGeneration.value) return { ok: false, cancelled: true }
    const picked = pickRes.value
    if (!picked || typeof picked !== 'string' || picked.trim() === '') {
      setSessionState(sessionId, null)
      return { ok: false, cancelled: true }
    }
    setSessionState(sessionId, { status: 'importing' })
    if (typeof fetch !== 'function') return failIntake(sessionId, 'no-fetch', 'fetch is unavailable')
    return action.run(ctrl => fetch('bizsim/intake/import', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace, sourcePath: picked.trim() }),
    })
      .then(async (response) => {
        try {
          const data = decodeIntakeImport(await response.json())
          return { ok: response.ok, status: response.status, data }
        } catch {
          return { ok: false, status: response.status, data: { error: `HTTP ${response.status}`, code: 'http-error' } }
        }
      })
      .then((res) => {
        if (!ctrl.isCurrent() || runGen !== hostDefaultGeneration.value) return { ok: false, cancelled: true }
        if (!res.ok) {
          return failIntake(sessionId, res.data.code || 'ingest-failed', res.data.error || `HTTP ${res.status}`)
        }
        const data = res.data
        setSessionState(sessionId, { status: 'ready', result: data })
        const manifestRel = typeof data.manifestRel === 'string' ? data.manifestRel : ''
        if (manifestRel && inputActions && ctrl.isCurrent()) {
          const refLine = `${tr(t, 'intake.importRefPrefix')} ${manifestRel}\n`
          insertReferenceIntoComposer(inputActions, refLine)
        }
        return { ok: true, result: data }
      }), { timeoutMs: 0 }).then(
      importRes => (importRes.stale ? { ok: false, cancelled: true } : importRes.value ?? { ok: false, cancelled: true }),
    )
  }).catch((err: unknown) => {
    if (runGen !== hostDefaultGeneration.value) return { ok: false, cancelled: true }
    const kind = classifyPickerError(err)
    const code = kind === 'no-picker' ? 'no-picker' : kind === 'timeout' ? 'picker-timeout' : 'network'
    const msg = kind === 'no-picker'
      ? tr(t, 'intake.err.noPicker')
      : kind === 'timeout'
        ? tr(t, 'intake.err.pickerTimeout')
        : (err instanceof Error ? err.message : String(err))
    return failIntake(sessionId, code, msg)
  })
}

export function canShowBlankIntake(opts: {
  sid: string
  propSession?: SessionSummary | null | undefined
  hookSession?: SessionSummary | null | undefined
  hookWorkingDir?: unknown
  cwd?: string | undefined
  view?: ProjectionViewState | null | undefined
  composerBlock?: ComposerBlockState | null | undefined
  t?: Translator | undefined
}): boolean {
  const propSession = opts.propSession
  const hookSession = opts.hookSession
  if (!(propSession?.blank === true || hookSession?.blank === true)) return false
  const wd = hookSession?.projectionValues?.workingDirectory
    ?? propSession?.projectionValues?.workingDirectory
    ?? (typeof opts.hookWorkingDir === 'string' ? opts.hookWorkingDir : '')
  const readonlyLocked = Boolean(opts.composerBlock && opts.t && opts.composerBlock.reason === tr(opts.t, 'viewer.composerBlocked'))
  return sessionCapabilities(deriveSessionMode({
    session: { blank: true },
    isViewed: isViewSession(opts.sid),
    isResumed: isResumedSession(opts.sid),
    workingDirectory: wd,
    cwd: opts.cwd,
    projection: opts.view?.data ?? null,
    readonly: readonlyLocked,
  })).showIntakeStrip
}

export function usePresetViewSubscriptions(): void {
  const [, setTick] = useState(0)
  useEffect(() => {
    const bumpTick = (): void => { setTick(v => v + 1) }
    const unsubPreset = subscribeHostDefaultPreset(bumpTick)
    const unsubView = subscribeViewSessions(bumpTick)
    return () => { unsubPreset(); unsubView() }
  }, [])
}

export function resolveLeadAgentPreset(opts: {
  hookSession?: SessionSummary | null | undefined
  propSession?: SessionSummary | undefined
  hookPreset?: unknown
  hostDefaultPreset?: string | undefined
  remote?: RemoteAgentPresetsLike | undefined
  resolveRemote?: (() => RemoteAgentPresetsLike | undefined) | undefined
}): boolean {
  const preset = opts.hookSession?.projectionValues?.agentPreset
    ?? opts.propSession?.projectionValues?.agentPreset
    ?? (typeof opts.hookPreset === 'string' && opts.hookPreset ? opts.hookPreset : undefined)
  if (typeof preset === 'string' && preset) return preset === 'lead'
  if (opts.hostDefaultPreset !== undefined) return opts.hostDefaultPreset === 'lead'
  const remote = opts.remote ?? (typeof opts.resolveRemote === 'function' ? opts.resolveRemote() : null)
  return readHostDefaultPreset(remote) === 'lead'
}

export function selectBlankLeadPlaceholder(opts: {
  sessionId: string
  session?: SessionSummary | null | undefined
  view?: ProjectionViewState | null | undefined
  hostDefaultPreset?: string | undefined
  remote?: RemoteAgentPresetsLike | undefined
  resolveRemote?: (() => RemoteAgentPresetsLike | undefined) | undefined
}): string | null {
  if (!opts.sessionId || !opts.session) return null
  const allowIntake = canShowBlankIntake({
    sid: opts.sessionId,
    propSession: opts.session,
    hookSession: opts.session,
    cwd: opts.session.cwd,
    view: opts.view,
  })
  if (!allowIntake) return null
  const isLead = resolveLeadAgentPreset({
    propSession: opts.session,
    hookSession: opts.session,
    hostDefaultPreset: opts.hostDefaultPreset,
    remote: opts.remote,
    resolveRemote: opts.resolveRemote,
  })
  return isLead ? opts.sessionId : null
}

export function useSessionBlankMeta(props: {
  sessionId?: string | undefined
  session?: SessionSummary | undefined
  cwd?: string | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  useProjection?: ((key: string) => unknown) | undefined
}) {
  const sid = props.sessionId || props.session?.sessionId || props.session?.id || ''
  const hookSession = typeof props.useSessions === 'function'
    ? props.useSessions(state => (sid && state.byId ? (state.byId[sid] ?? null) : null))
    : null
  const hookPreset = typeof props.useProjection === 'function' ? props.useProjection('agentPreset') : undefined
  const hookWorkingDir = typeof props.useProjection === 'function' ? props.useProjection('workingDirectory') : undefined
  const cwd = hookSession?.cwd || props.session?.cwd || props.cwd || ''
  const view = useProjection(cwdKey({ sessionId: sid, cwd }, cwd))
  return { sid, hookSession, hookPreset, hookWorkingDir, cwd, view }
}

export function ImportFolderEntry(props: {
  t?: Translator | undefined
  sessionId?: string | undefined
  session?: SessionSummary | undefined
  cwd?: string | undefined
  inputActions?: InputActions | undefined
  hostDefaultPreset?: string | undefined
  remote?: RemoteAgentPresetsLike | undefined
  resolveRemote?: (() => RemoteAgentPresetsLike | undefined) | undefined
  onImportFolder?: ((opts: ImportFolderOptions) => void) | undefined
  useSessions?: (<R>(selector: (state: SessionsSnapshot) => R) => R) | undefined
  useProjection?: ((key: string) => unknown) | undefined
}): ReactElement | null {
  const t: Translator = props.t ?? (k => k)
  usePresetViewSubscriptions()
  const { sid, hookSession, hookPreset, hookWorkingDir, cwd, view } = useSessionBlankMeta(props)
  const intake = useIntakeState(sid)

  if (!canShowBlankIntake({ sid, propSession: props.session, hookSession, hookWorkingDir, cwd, view, t }) || isQuickstartGuideActive(sid)) {
    return null
  }
  const hasExplicitHost = props.hostDefaultPreset !== undefined || Boolean(props.remote) || typeof props.resolveRemote === 'function'
  const preset = hookSession?.projectionValues?.agentPreset
    ?? props.session?.projectionValues?.agentPreset
    ?? (typeof hookPreset === 'string' && hookPreset ? hookPreset : undefined)
  if ((typeof preset === 'string' && preset) || hasExplicitHost) {
    if (!resolveLeadAgentPreset({ hookSession, propSession: props.session, hookPreset, ...props })) return null
  }
  if (typeof props.onImportFolder !== 'function') return null

  const isPicking = intake?.status === 'picking'
  const busy = isPicking || intake?.status === 'importing'
  const onImportFolder = props.onImportFolder
  return (
    <DshButton
      variant="ghost"
      size="sm"
      className="bsim-toolbar-entry"
      disabled={busy}
      title={tr(t, 'intake.importFolder')}
      aria-label={tr(t, 'intake.importFolder')}
      onClick={() => {
        if (busy) return
        onImportFolder({
          sessionId: sid,
          workspace: cwd,
          inputActions: props.inputActions,
        })
      }}
    >
      {dshIcon('IconFolderOpenOutlineRegular', { size: 14 })}
      <span>{tr(t, isPicking ? 'cases.picking' : busy ? 'intake.importing' : 'intake.importFolderShort')}</span>
    </DshButton>
  )
}
