import { useEffect, useRef, useState, type ReactElement } from 'react'
import { unrefTimer } from '../contract/async-guard.ts'
import { fetchCleanOnePager, fetchRawAuditDraft, type CleanExportResult } from '../contract/clean-export.ts'
import { DshButton, DshMenuSurface, dshIcon, dshWriteClipboard, usePopoverDismiss } from '../contract/dsh-primitives.tsx'
import { openCockpitTab } from '../contract/format.ts'
import { normalizePath, store } from '../contract/store.ts'
import { cachedStudioVerdicts } from '../contract/studio-store.ts'
import { tr } from '../contract/style.ts'
import type { ProjectionData, SidebarRightService, StudioVerdictRow, Translator } from '../contract/types.ts'
import type { ExportLanguage } from '../../shared/executive-brief-export.ts'

const CASE_PATH_RE = /^((?:[\s\S]*[/\\])?runs[/\\](?![._])[^/\\]+)[/\\]/
const FINAL_RE = /[/\\]deliverables[/\\]FINAL\.md$/i

export function matchCaseDocPath(absolutePath: unknown): { runRoot: string; isFinal: boolean } | null {
  if (typeof absolutePath !== 'string' || !absolutePath) return null
  const m = absolutePath.match(CASE_PATH_RE)
  if (!m?.[1]) return null
  return {
    runRoot: m[1],
    isFinal: FINAL_RE.test(absolutePath),
  }
}

function normalizeRunKey(value: unknown): string | null {
  if (typeof value !== 'string' || value === '') return null
  return normalizePath(value.replace(/\\/g, '/'))
}

function cachedRunContext(runRoot: string): {
  projection: ProjectionData | null
  verdicts: readonly StudioVerdictRow[] | null
} {
  const target = normalizeRunKey(runRoot)
  if (!target) return { projection: null, verdicts: null }
  for (const [key, entry] of Object.entries(store)) {
    const p = entry.data
    if (!p?.brief?.call && !p?.legacy) continue
    const runPath = normalizeRunKey(p.run?.path)
    const keyPath = /^session:/.test(key) ? null : normalizeRunKey(key)
    if (runPath !== target && keyPath !== target) continue
    return {
      projection: p,
      verdicts: cachedStudioVerdicts(key),
    }
  }
  return { projection: null, verdicts: null }
}

function resolveExportLanguage(t: Translator): ExportLanguage {
  return tr(t, 'docActions.exportLang', 'zh') === 'en' ? 'en' : 'zh'
}

function resolveHeaderElement(node: HTMLElement | null): HTMLElement | null {
  let cur = node?.parentElement ?? null
  while (cur) {
    const disp = typeof getComputedStyle === 'function'
      ? (getComputedStyle(cur).display || '')
      : (cur.style.display || '')
    if (disp !== 'contents') return cur
    cur = cur.parentElement ?? null
  }
  return null
}

function isCompactHeaderViewport(headerEl: HTMLElement | null): boolean {
  if (headerEl && headerEl.clientWidth > 0 && headerEl.clientWidth < 460) return true
  return typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 480
}

function horizontalClipBounds(barEl: HTMLElement): { minLeft: number; maxRight: number } {
  const vw = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0
  let minLeft = vw > 0 ? 8 : -Infinity
  let maxRight = vw > 0 ? vw - 8 : Infinity
  for (let cur = barEl.parentElement; cur; cur = cur.parentElement) {
    const style = typeof getComputedStyle === 'function' ? getComputedStyle(cur) : cur.style
    const ox = style.overflowX || style.overflow
    const scrollable = ox === 'hidden' || ox === 'clip' || ox === 'auto' || ox === 'scroll'
    if (style.display !== 'contents' && scrollable && typeof cur.getBoundingClientRect === 'function') {
      const cr = cur.getBoundingClientRect()
      if (cr.width >= 180) {
        if (cr.left + 8 > minLeft) minLeft = cr.left + 8
        if (cr.right - 8 < maxRight) maxRight = cr.right - 8
      }
    }
  }
  return minLeft <= maxRight ? { minLeft, maxRight } : { minLeft: vw > 0 ? 8 : 0, maxRight: vw > 0 ? vw - 8 : 390 }
}

function computeCompactRightOffset(barEl: HTMLElement, floatingEl: Element | null, fallbackWidth: number): number {
  if (typeof barEl.getBoundingClientRect !== 'function') return 0
  const rect = barEl.getBoundingClientRect()
  const measuredWidth = floatingEl && typeof floatingEl.getBoundingClientRect === 'function' ? floatingEl.getBoundingClientRect().width : 0
  const width = measuredWidth > 0 ? measuredWidth : fallbackWidth
  const bounds = horizontalClipBounds(barEl)
  if (!Number.isFinite(bounds.maxRight) || !Number.isFinite(bounds.minLeft)) return 0
  let offset = 0
  const leftEdge = rect.right - width
  if (rect.right > bounds.maxRight) offset = rect.right - bounds.maxRight
  else if (leftEdge < bounds.minLeft) offset = -Math.min(bounds.minLeft - leftEdge, Math.max(0, bounds.maxRight - rect.right))
  return Math.round(offset)
}

function copyStatusKeyOf(copyStatus: 'idle' | 'copied' | 'empty' | 'failed'): string {
  if (copyStatus === 'copied') return 'docActions.copied'
  if (copyStatus === 'empty') return 'docActions.emptyFinal'
  if (copyStatus === 'failed') return 'docActions.copyFailed'
  return 'docActions.copyFinal'
}

export function CaseDocActions(props: {
  t?: Translator | undefined
  absolutePath?: string | undefined
  sidebarRight?: SidebarRightService | undefined
}): ReactElement | null {
  const t: Translator = props.t ?? (k => k)
  const [statusState, setStatusState] = useState<{ runRoot: string | null; status: 'idle' | 'copied' | 'empty' | 'failed' }>({
    runRoot: null,
    status: 'idle',
  })
  const [compact, setCompact] = useState(() => isCompactHeaderViewport(null))
  const [openMenu, setOpenMenu] = useState(false)
  const [alignMenuStart, setAlignMenuStart] = useState(false)
  const [menuRightOffset, setMenuRightOffset] = useState(0)
  const [statusRightOffset, setStatusRightOffset] = useState(0)
  const barRef = useRef<HTMLSpanElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const matched = matchCaseDocPath(props.absolutePath)

  usePopoverDismiss(openMenu, () => { setOpenMenu(false) }, barRef, triggerRef)

  const shouldAlignMenuStart = (): boolean => {
    const el = barRef.current
    if (!el || typeof el.getBoundingClientRect !== 'function') return false
    const rect = el.getBoundingClientRect()
    const vw = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0
    if (vw <= 0) return false
    const menuEl = 'querySelector' in el ? el.querySelector('.bsim-doc-actions-menu') : null
    const menuWidth = (menuEl && typeof menuEl.getBoundingClientRect === 'function' ? menuEl.getBoundingClientRect().width : 0) || 210
    return rect.right - menuWidth < 8 && rect.left + menuWidth <= vw - 8
  }

  const runRoot = matched ? matched.runRoot : null
  const copyStatus = runRoot && statusState.runRoot === runRoot ? statusState.status : 'idle'

  useEffect(() => () => {
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current)
      statusTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    const updateClamp = (): void => {
      const el = barRef.current
      if (!el || !('querySelector' in el)) return
      if (openMenu) {
        const menuEl = el.querySelector('.bsim-doc-actions-menu')
        setAlignMenuStart(shouldAlignMenuStart())
        setMenuRightOffset(computeCompactRightOffset(el, menuEl, 160))
      }
      if (copyStatus !== 'idle') {
        const statusEl = el.querySelector('.bsim-doc-actions-status')
        setStatusRightOffset(computeCompactRightOffset(el, statusEl, 84))
      }
    }
    if (!openMenu && copyStatus === 'idle') return undefined
    updateClamp()
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined
    window.addEventListener('resize', updateClamp)
    return () => {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('resize', updateClamp)
      }
    }
  }, [openMenu, copyStatus, compact])

  useEffect(() => {
    const update = (): void => {
      const header = resolveHeaderElement(barRef.current)
      setCompact(isCompactHeaderViewport(header))
    }
    update()
    let observer: ResizeObserver | null = null
    const header = resolveHeaderElement(barRef.current)
    if (header && typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(update)
      observer.observe(header)
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('resize', update)
    }
    return () => {
      observer?.disconnect()
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('resize', update)
      }
    }
  }, [])

  if (!matched || !runRoot) return null

  const setTimedStatus = (nextStatus: 'idle' | 'copied' | 'empty' | 'failed'): void => {
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current)
      statusTimerRef.current = null
    }
    setStatusState({ runRoot, status: nextStatus })
    if (nextStatus !== 'idle' && typeof setTimeout === 'function') {
      statusTimerRef.current = setTimeout(() => {
        statusTimerRef.current = null
        setStatusState(prev => (prev.runRoot === runRoot ? { runRoot, status: 'idle' } : prev))
      }, 3500)
      unrefTimer(statusTimerRef.current)
    }
  }

  const commitCopy = (promise: Promise<CleanExportResult>): void => {
    void promise.then((res) => {
      if (res.status === 'failed') {
        setTimedStatus('failed')
        return
      }
      if (res.status !== 'ok' || !res.text) {
        setTimedStatus('empty')
        return
      }
      return dshWriteClipboard(res.text).then((ok) => {
        setTimedStatus(ok ? 'copied' : 'failed')
      })
    })
  }

  const copyOnePager = (): void => {
    const cached = cachedRunContext(runRoot)
    commitCopy(fetchCleanOnePager(runRoot, {
      language: resolveExportLanguage(t),
      cachedProjection: cached.projection,
      verdicts: cached.verdicts,
    }))
  }

  const copyRawAudit = (): void => {
    commitCopy(fetchRawAuditDraft(runRoot))
  }

  const openCleanBrief = (): void => {
    if (typeof window !== 'undefined' && typeof window.open === 'function') {
      window.open(`bizsim/final?run=${encodeURIComponent(runRoot)}&format=clean`, '_blank', 'noopener,noreferrer')
    }
  }

  const copyLabelKey = copyStatusKeyOf(copyStatus)
  const canBackToBrief = Boolean(props.sidebarRight && typeof props.sidebarRight.openTab === 'function')
  const hasCopyAction = matched.isFinal
  const actionCount = (canBackToBrief ? 1 : 0) + (hasCopyAction ? 1 : 0)
  const focusTrigger = (): void => {
    if (triggerRef.current && typeof triggerRef.current.focus === 'function') {
      triggerRef.current.focus()
    }
  }
  const onMenuEscape = openMenu
    ? (event: { key: string; preventDefault: () => void; stopPropagation: () => void }) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpenMenu(false)
      focusTrigger()
    }
    : undefined

  if (compact && actionCount > 1) {
    return (
      <span
        ref={barRef}
        className="bsim-doc-actions-bar bsim-doc-actions-bar--compact"
        onKeyDown={onMenuEscape}
      >
        <DshButton
          key="doc-actions-trigger"
          buttonRef={triggerRef}
          variant="ghost"
          size="sm"
          className="bsim-doc-actions-trigger"
          title={tr(t, 'docActions.menuTitle')}
          aria-label={tr(t, 'docActions.menuTitle')}
          aria-haspopup="menu"
          aria-expanded={openMenu}
          onClick={() => {
            if (!openMenu) setAlignMenuStart(shouldAlignMenuStart())
            setOpenMenu(prev => !prev)
          }}
        >
          {tr(t, 'docActions.menu')}
        </DshButton>
        {copyStatus !== 'idle'
          ? (
            <span
              className="bsim-note bsim-doc-actions-status"
              role="status"
              style={statusRightOffset ? { margin: 0, right: `${statusRightOffset}px`, left: 'auto' } : { margin: 0 }}
            >
              {tr(t, copyLabelKey)}
            </span>
          )
          : null}
        {openMenu
          ? (
            <DshMenuSurface
              className={`bsim-doc-actions-menu${alignMenuStart ? ' bsim-doc-actions-menu--start' : ''}`}
              style={!alignMenuStart && menuRightOffset ? { right: `${menuRightOffset}px`, left: 'auto' } : undefined}
            >
              {canBackToBrief
                ? (
                  <DshButton
                    key="menu-brief"
                    role="menuitem"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setOpenMenu(false)
                      openCockpitTab(props.sidebarRight, 'brief')
                    }}
                  >
                    {tr(t, 'docActions.backToBriefTitle')}
                  </DshButton>
                )
                : null}
              {hasCopyAction
                ? (
                  <DshButton
                    key="menu-copy"
                    role="menuitem"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setOpenMenu(false)
                      copyOnePager()
                    }}
                  >
                    {dshIcon('IconCopyOutlineRegular', { size: 13 })}
                    {copyStatus === 'idle' ? tr(t, 'docActions.copyFinalTitle') : tr(t, copyLabelKey)}
                  </DshButton>
                )
                : null}
              {hasCopyAction
                ? (
                  <DshButton
                    key="menu-open-clean"
                    role="menuitem"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setOpenMenu(false)
                      openCleanBrief()
                    }}
                  >
                    {tr(t, 'docActions.openCleanBrief')}
                  </DshButton>
                )
                : null}
              {hasCopyAction
                ? (
                  <DshButton
                    key="menu-copy-raw"
                    role="menuitem"
                    variant="ghost"
                    size="sm"
                    title={tr(t, 'docActions.copyRawAuditTitle')}
                    onClick={() => {
                      setOpenMenu(false)
                      copyRawAudit()
                    }}
                  >
                    {tr(t, 'docActions.copyRawAudit')}
                  </DshButton>
                )
                : null}
            </DshMenuSurface>
          )
          : null}
      </span>
    )
  }

  return (
    <span ref={barRef} className="bsim-doc-actions-bar" onKeyDown={onMenuEscape}>
      {canBackToBrief
        ? (
          <DshButton
            variant="ghost"
            size="sm"
            title={tr(t, 'docActions.backToBriefTitle')}
            aria-label={tr(t, 'docActions.backToBriefTitle')}
            onClick={() => { openCockpitTab(props.sidebarRight, 'brief') }}
          >
            {tr(t, 'docActions.backToBrief')}
          </DshButton>
        )
        : null}
      {hasCopyAction
        ? (
          <DshButton
            variant="ghost"
            size="sm"
            title={tr(t, 'docActions.copyFinalTitle')}
            aria-label={tr(t, 'docActions.copyFinalTitle')}
            onClick={copyOnePager}
          >
            {dshIcon('IconCopyOutlineRegular', { size: 13 })}
            {tr(t, copyLabelKey)}
          </DshButton>
        )
        : null}
      {hasCopyAction
        ? (
          <DshButton
            key="doc-actions-more"
            buttonRef={triggerRef}
            variant="ghost"
            size="sm"
            className="bsim-doc-actions-more"
            title={tr(t, 'docActions.moreTitle')}
            aria-label={tr(t, 'docActions.moreTitle')}
            aria-haspopup="menu"
            aria-expanded={openMenu}
            onClick={() => {
              if (!openMenu) setAlignMenuStart(shouldAlignMenuStart())
              setOpenMenu(prev => !prev)
            }}
          >
            {'▾'}
          </DshButton>
        )
        : null}
      {hasCopyAction && openMenu
        ? (
          <DshMenuSurface
            className={`bsim-doc-actions-menu${alignMenuStart ? ' bsim-doc-actions-menu--start' : ''}`}
            style={!alignMenuStart && menuRightOffset ? { right: `${menuRightOffset}px`, left: 'auto' } : undefined}
          >
            <DshButton
              key="menu-open-clean"
              role="menuitem"
              variant="ghost"
              size="sm"
              onClick={() => {
                setOpenMenu(false)
                openCleanBrief()
              }}
            >
              {tr(t, 'docActions.openCleanBrief')}
            </DshButton>
            <DshButton
              key="menu-copy-raw"
              role="menuitem"
              variant="ghost"
              size="sm"
              title={tr(t, 'docActions.copyRawAuditTitle')}
              onClick={() => {
                setOpenMenu(false)
                copyRawAudit()
              }}
            >
              {tr(t, 'docActions.copyRawAudit')}
            </DshButton>
          </DshMenuSurface>
        )
        : null}
    </span>
  )
}
