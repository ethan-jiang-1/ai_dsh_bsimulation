import { useEffect, useState } from 'react'
import { DECISION_OPTIONS } from '../../shared/contracts.ts'
import { KIND } from './constants.ts'
import { text, tr, trParams } from './style.ts'
import { decodeWorkspaceResponse } from './wire.ts'
import {
  asList,
  type AskOptionItem,
  type AskSpec,
  type HitlSpec,
  type LocaleGetter,
  type NormalizedAskOption,
  type ProjectionBrief,
  type ProjectionData,
  type ProjectionViewState,
  type SidebarRightService,
  type TagTone,
  type Translator,
} from './types.ts'

export const ASK_LIMIT = 3

export function formatGroupedNumber(raw: string): string {
  const match = /^([+-]?\s*)(\d+)(\.\d+)?([\s\S]*)$/.exec(raw.trim())
  if (!match) return raw
  const intPart = (match[2] ?? '').replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${match[1] ?? ''}${intPart}${match[3] ?? ''}${match[4] ?? ''}`
}

/**
 * Format a causal quantity without losing its unit qualifiers. Currency units
 * keep their full denominator/period (`CNY/month`, `CNY/(store*month)`), and a
 * ratio with a period (`ratio/month`) keeps that suffix after the percent sign.
 */
export function formatCausalQuantity(
  value: number | null | undefined,
  unit: string,
  lang: 'zh' | 'en',
  t: Translator,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const lowerUnit = unit.toLowerCase()
  if (lowerUnit === 'ratio' || lowerUnit.startsWith('ratio/')) {
    const suffix = unit.slice('ratio'.length)
    return `${(value * 100).toFixed(1)}%${suffix}`
  }
  const abs = Math.abs(value)
  const sign = value < 0 ? '-' : ''
  if (/^(?:cny|usd|eur)\b/i.test(lowerUnit)) {
    if (lang === 'zh' && abs >= 10000) {
      return trParams(t, 'studio.causal.unitWan', { val: `${sign}${(abs / 10000).toFixed(1)}`, ccy: unit })
    }
    if (lang === 'en' && abs >= 1_000_000) {
      return trParams(t, 'studio.causal.unitMillion', { val: `${sign}${(abs / 1_000_000).toFixed(2)}`, ccy: unit })
    }
    return `${formatGroupedNumber(String(Math.round(value)))} ${unit}`
  }
  return `${formatGroupedNumber(String(Math.round(value * 100) / 100))}${unit ? ` ${unit}` : ''}`
}

export function hasResumablePendingHitl(p?: ProjectionData | null): boolean {
  return Boolean(
    p
    && p.run
    && p.run.phase !== 'closed'
    && p.ask
    && p.ask.hitl
    && p.ask.hitl.type
    && p.ask.hitl.type !== 'blocked'
    && !p.ask.recorded,
  )
}

export function openCockpitTab(
  sidebarRight: SidebarRightService | null | undefined,
  section?: string,
  explicitSessionId?: string | null,
): boolean {
  if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return false
  let existingTabId: string | null = null
  const mountedId = explicitSessionId
    || (sidebarRight.mounted && typeof sidebarRight.mounted.getSnapshot === 'function' ? sidebarRight.mounted.getSnapshot() : null)
  if (mountedId && typeof sidebarRight.tabsIn === 'function') {
    const tabs = sidebarRight.tabsIn(mountedId) ?? []
    const hit = tabs.find(tab => tab.kind === KIND)
    if (hit?.id) existingTabId = hit.id
  } else if (sidebarRight.openTabs && typeof sidebarRight.openTabs.getSnapshot === 'function') {
    const open = sidebarRight.openTabs.getSnapshot() ?? []
    const row = open.find(tab => tab.kind === KIND && (!mountedId || tab.sessionId === mountedId))
    if (row?.tabId) existingTabId = row.tabId
  }
  if (existingTabId && typeof sidebarRight.focus === 'function') sidebarRight.focus(existingTabId)
  sidebarRight.openTab(KIND, { params: { section: section || 'brief' } })
  return true
}

export function localeOf(props?: { locale?: LocaleGetter | undefined } | null): string {
  const value = props?.locale
  return typeof value === 'function' ? value() : (value || 'zh')
}

export function relativeTime(iso?: string | null, locale?: string, now?: number): string | null {
  if (!iso) return null
  const time = Date.parse(iso)
  if (!Number.isFinite(time)) return null
  if (typeof Intl === 'undefined' || typeof Intl.RelativeTimeFormat !== 'function') return null
  const current = typeof now === 'number' ? now : Date.now()
  const diff = time - current
  const abs = Math.abs(diff)
  // Copy falls back to `en` for any locale the dictionaries do not ship, so the
  // timestamp must use the same resolved locale instead of the raw host tag.
  const resolved = !locale || locale.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  const formatter = new Intl.RelativeTimeFormat(resolved, { numeric: 'auto' })
  if (abs < 45000) return formatter.format(0, 'second')
  const minutes = Math.round(diff / 60000)
  if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return formatter.format(hours, 'hour')
  const days = Math.round(hours / 24)
  if (Math.abs(days) < 30) return formatter.format(days, 'day')
  const months = Math.round(days / 30)
  if (Math.abs(months) < 12) return formatter.format(months, 'month')
  return formatter.format(Math.round(months / 12), 'year')
}

export const DEFAULT_HITL_OPTIONS: Readonly<Record<string, readonly string[]>> = DECISION_OPTIONS

export function allowedHitlOptions(hitl?: HitlSpec | null): string[] {
  if (!hitl?.type || hitl.type === 'blocked') return []
  if (typeof hitl.options === 'string' && hitl.options.trim() !== '') {
    const parsed = hitl.options.match(/[^|\s]+/g) ?? []
    if (parsed.length > 0) return parsed
  }
  return (DEFAULT_HITL_OPTIONS[hitl.type] ?? []).slice()
}

function optionEntryForProtocol(opt: string, matched?: AskOptionItem | null): AskOptionItem {
  if (matched && typeof matched === 'object') {
    return {
      label: text(matched.label, opt),
      protocol_option: opt,
      consequence: text(matched.consequence, ''),
    }
  }
  return {
    label: opt,
    labelKey: `hitl.option.${opt}`,
    protocol_option: opt,
    consequenceKey: `hitl.consequence.${opt}`,
  }
}

export function nextStepLabel(t: Translator | undefined | null, p?: ProjectionData | null): string {
  const hitl = p?.ask?.hitl
  if (!hitl?.type) return tr(t, 'brief.noHuman')
  if (hitl.type === 'blocked') {
    return tr(t, 'hitl.blocked') + (hitl.reason ? ` — ${hitl.reason}` : '')
  }
  return trParams(t, 'brief.hitl', { type: tr(t, `hitl.${hitl.type}`, hitl.type) })
}

export interface AskOptionsView {
  total: number
  expanded: boolean
  hidden: number
  recommended: string | null
  recorded: string | null
  recordedEntry: AskSpec['recorded'] | null
  unmatchedRecorded: boolean
  items: NormalizedAskOption[]
}

export function askOptions(ask: AskSpec | null | undefined, expanded: boolean, limit?: number): AskOptionsView {
  const options = asList(ask?.options)
  const rawRecommended = ask?.recommended
  const selected = typeof rawRecommended === 'number' && Number.isInteger(rawRecommended) && rawRecommended >= 0
    ? options[rawRecommended]
    : undefined
  const recommended = typeof rawRecommended === 'number'
    ? (selected && typeof selected === 'object'
      ? (text(selected.label, '') || text(selected.protocol_option, '') || null)
      : null)
    : rawRecommended || null
  const recorded = ask?.recorded?.option || null
  const max = typeof limit === 'number' ? limit : ASK_LIMIT
  const visible = expanded ? options : options.slice(0, max)
  const anyMatched = Boolean(recorded) && options.some((item) => {
    const lbl = text(item.label, '')
    const proto = text(item.protocol_option, '')
    return recorded === lbl || recorded === proto
  })
  return {
    total: options.length,
    expanded,
    hidden: Math.max(0, options.length - visible.length),
    recommended,
    recorded,
    recordedEntry: recorded && ask?.recorded ? ask.recorded : null,
    unmatchedRecorded: Boolean(recorded && !anyMatched),
    items: visible.map((item, index) => {
      const label = text(item.label, '')
      const protocol = text(item.protocol_option, '')
      return {
        index: index + 1,
        label,
        labelKey: item.labelKey ?? '',
        consequence: text(item.consequence, ''),
        consequenceKey: item.consequenceKey ?? '',
        protocol,
        recommended: Boolean(recommended) && (recommended === label || recommended === protocol),
        recorded: Boolean(recorded) && (recorded === label || recorded === protocol),
      }
    }),
  }
}

export function askWithRecorded(b?: ProjectionBrief | null, p?: ProjectionData | null): AskSpec {
  const ask: AskSpec = { ...(b?.ask ?? {}) }
  const pAsk = p?.ask ?? null
  if (!ask.recorded && pAsk?.recorded) ask.recorded = pAsk.recorded
  if (!ask.hitl && pAsk?.hitl) ask.hitl = pAsk.hitl
  if (!ask.question && pAsk?.question) ask.question = pAsk.question
  const hitl = ask.hitl
  if (hitl?.type && hitl.type !== 'blocked' && !ask.recorded) {
    const allowed = allowedHitlOptions(hitl)
    if (allowed.length > 0) {
      const authored = asList(ask.options)
      if (hitl.type === 'candidate_disposition') {
        ask.options = allowed.map((opt) => {
          const hit = authored.find(item => item.protocol_option === opt)
          return optionEntryForProtocol(opt, hit)
        })
        ask.recommended = null
      } else {
        const allowedSet: Record<string, boolean> = {}
        allowed.forEach((opt) => { allowedSet[opt] = true })
        const kept = authored.filter(item => Boolean(item.protocol_option && allowedSet[item.protocol_option]))
        allowed.forEach((opt) => {
          if (!kept.some(item => item.protocol_option === opt)) {
            kept.push(optionEntryForProtocol(opt, null))
          }
        })
        ask.options = kept
        const rawRec = ask.recommended
        if (typeof rawRec === 'number' && Number.isInteger(rawRec) && rawRec >= 0) {
          const intended = authored[rawRec]
          const match = intended
            ? kept.find(item => (
              intended.protocol_option
                ? item.protocol_option === intended.protocol_option
                : Boolean(intended.label && item.label === intended.label)
            ))
            : undefined
          ask.recommended = match ? (match.label || match.protocol_option || null) : null
        } else if (rawRec) {
          const stillPresent = kept.some(item => item.label === rawRec || item.protocol_option === rawRec)
          if (!stillPresent) ask.recommended = null
        } else if (rawRec === '') {
          ask.recommended = null
        }
      }
    }
  }
  return ask
}

export interface ConfidenceView {
  text: string
  spaced: string
  level: 'high' | 'medium' | 'low'
}

export function confidenceDisplay(raw: unknown): ConfidenceView | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null
  if (raw > 0 && raw < 1) {
    const pct = `${Math.round(raw * 100)}%`
    return { text: pct, spaced: pct, level: raw >= 0.75 ? 'high' : raw >= 0.4 ? 'medium' : 'low' }
  }
  return { text: `${raw}/5`, spaced: `${raw} / 5`, level: raw >= 4 ? 'high' : raw >= 2 ? 'medium' : 'low' }
}

interface PickerHostContext {
  uiWorkspace?: { pickDirectory?: (() => Promise<string | null> | string | null) | undefined } | undefined
  get?: ((key: string) => unknown) | undefined
}

function makeCodeError(message: string, code: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string }
  err.code = code
  return err
}

export function pickDirectoryFromHost(ctx?: PickerHostContext | null): Promise<string | null> {
  const g = globalThis as { __DSH_DIRECTORY_PICKER__?: { pick?: () => Promise<string | null> | string | null } }
  const desktopPicker = g.__DSH_DIRECTORY_PICKER__
  if (desktopPicker && typeof desktopPicker.pick === 'function') {
    try {
      return Promise.resolve(desktopPicker.pick())
    } catch (e: unknown) {
      return Promise.reject(e instanceof Error ? e : new Error(String(e)))
    }
  }
  const uiWorkspace = ctx && (typeof ctx.get === 'function'
    ? (ctx.get('uiWorkspace') as PickerHostContext['uiWorkspace'])
    : ctx.uiWorkspace)
  if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== 'function') {
    return Promise.reject(makeCodeError('directory picker is unavailable', 'no-picker'))
  }
  let pickedPromise: Promise<string | null>
  try {
    pickedPromise = Promise.resolve(uiWorkspace.pickDirectory())
  } catch (syncErr: unknown) {
    pickedPromise = Promise.reject(syncErr instanceof Error ? syncErr : new Error(String(syncErr)))
  }
  return pickedPromise.catch((err: unknown) => {
    const code = err && typeof err === 'object' && 'code' in err ? (err as { code?: unknown }).code : undefined
    const msg = err instanceof Error
      ? err.message
      : (typeof err === 'string' || typeof err === 'number' || typeof err === 'boolean' ? String(err) : '')
    if (code === 'directory-picker/unavailable' || /directory-picker\/unavailable|needs the native capability|serves\s+"browse"/i.test(msg)) {
      throw makeCodeError(msg || 'directory picker is unavailable', 'no-picker')
    }
    throw err instanceof Error ? err : new Error(msg)
  })
}

export type ProjectionUiState =
  | { kind: 'empty' }
  | { kind: 'no-case' }
  | { kind: 'run-set'; workspace: string | null }
  | { kind: 'ready'; data: ProjectionData; stale: boolean; lastSuccessAt: number | null }
  | { kind: 'loading' }
  | { kind: 'error'; code: string | null; detail: string }

export function projectionState(view?: ProjectionViewState | null): ProjectionUiState {
  if (!view) return { kind: 'empty' }
  const failure = view.failure ?? null
  const code = failure?.code ?? null
  if (code === 'no-run') return { kind: 'no-case' }
  if (code === 'run-set-as-workspace') {
    return { kind: 'run-set', workspace: failure?.workspace ?? null }
  }
  if (code === 'not-a-run' || code === 'state-unreadable' || code === 'state-invalid' || code === 'symlink-run' || code === 'symlink-runs') {
    return { kind: 'error', code, detail: typeof view.error === 'string' ? view.error : '' }
  }
  if (view.data && view.data.code === 'no-run') return { kind: 'no-case' }
  if (view.data) return { kind: 'ready', data: view.data, stale: Boolean(view.syncStale), lastSuccessAt: view.lastSuccessAt ?? null }
  if (view.loading) return { kind: 'loading' }
  // The failure's identity must survive to the surface: dropping the code made
  // every failure render the same sentence, and the raw text belongs in the
  // detail slot rather than in the sentence a person reads (BUG-777).
  const rawCode: unknown = failure?.code
  return {
    kind: 'error',
    code: typeof rawCode === 'string' && rawCode !== '' ? rawCode : null,
    detail: typeof view.error === 'string' ? view.error : '',
  }
}

export function toneForRecommendation(value?: string | null): TagTone {
  if (value === 'go') return 'success'
  if (value === 'conditional_go') return 'warn'
  if (value === 'no_go') return 'danger'
  return 'neutral'
}

export function toneForReadiness(value?: string | null): TagTone {
  if (value === 'ready') return 'success'
  if (value === 'ready_with_gaps') return 'warn'
  return 'neutral'
}

const DEFAULT_WORKSPACE_FALLBACK = 'default-bsim-workspace'
let cachedDefaultWorkspaceName: string | null = null
let defaultWorkspaceNameRequest: Promise<string | null> | null = null
let defaultWorkspaceNameGen = 0

export function resetDefaultWorkspaceName(): void {
  defaultWorkspaceNameGen += 1
  cachedDefaultWorkspaceName = null
  defaultWorkspaceNameRequest = null
}

export function useDefaultWorkspaceName(enabled: boolean): string {
  const [name, setName] = useState(cachedDefaultWorkspaceName || DEFAULT_WORKSPACE_FALLBACK)
  useEffect(() => {
    if (!enabled || cachedDefaultWorkspaceName || typeof fetch !== 'function') return undefined
    let alive = true
    const gen = defaultWorkspaceNameGen
    if (!defaultWorkspaceNameRequest) {
      defaultWorkspaceNameRequest = fetch('bizsim/workspace', { cache: 'no-store' })
        .then(async response => (response.ok ? decodeWorkspaceResponse(await response.json()) : null))
        .then((data) => {
          const resolved = data && typeof data.defaultWorkspaceName === 'string' && data.defaultWorkspaceName.trim() !== ''
            ? data.defaultWorkspaceName.trim()
            : null
          if (gen !== defaultWorkspaceNameGen) return null
          if (resolved) {
            cachedDefaultWorkspaceName = resolved
            return resolved
          }
          defaultWorkspaceNameRequest = null
          return null
        })
        .catch(() => {
          if (gen === defaultWorkspaceNameGen) defaultWorkspaceNameRequest = null
          return null
        })
    }
    void defaultWorkspaceNameRequest.then((resolved) => {
      if (alive && gen === defaultWorkspaceNameGen && resolved) setName(resolved)
    })
    return () => { alive = false }
  }, [enabled])
  return cachedDefaultWorkspaceName || name
}

/** The repair hint a projection failure earns; the raw detail is shown separately. */
export type ProjectionFailureHint = 'error.stateUnreadable' | 'error.notACase' | 'error.retry'

export function projectionFailureHint(code: string | null): ProjectionFailureHint {
  switch (code) {
    case 'state-unreadable':
    case 'state-invalid':
      return 'error.stateUnreadable'
    case 'not-a-run':
    case 'no-run':
      return 'error.notACase'
    default:
      return 'error.retry'
  }
}
