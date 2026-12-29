import { reportClientWarn } from './diagnostics.ts'
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEventHandler,
  type ComponentType,
  type FocusEventHandler,
  type KeyboardEventHandler,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react'
import type { ButtonRefLike, Translator } from './types.ts'

export interface DshPrimitivesMap {
  [key: string]: unknown
  Button?: unknown
  Tag?: unknown
  StateDot?: unknown
  MarkdownText?: unknown
  PathLabel?: unknown
  SegmentedTabs?: unknown
  Input?: unknown
  Tooltip?: unknown
  MenuSurface?: unknown
  SegmentedControl?: unknown
  DisclosureRow?: unknown
  HoverCardGroup?: unknown
  HoverCard?: unknown
  TextShimmer?: unknown
  writeClipboard?: unknown
}

/**
 * Host-supplied primitives are a test-only compatibility seam now. The shipped
 * client uses the local controls below: the pinned upstream authoring guide
 * forbids runtime-importing Harness Client package values because they change
 * without notice. `setDshPrimitives` remains for contract tests that exercise
 * the adapter against the real host shapes.
 */
export let PRIMITIVES: DshPrimitivesMap | null = null
let strictPrimitivesCheck = false

export function setDshPrimitives(mod: DshPrimitivesMap | null | undefined): void {
  PRIMITIVES = mod && typeof mod === 'object' ? mod : null
}

export function setStrictPrimitivesCheck(enabled: boolean): void {
  strictPrimitivesCheck = enabled
}

export function isHostPrimitive(comp: unknown): comp is ComponentType<Record<string, unknown>> {
  return typeof comp === 'function' || (comp !== null && typeof comp === 'object' && '$$typeof' in comp)
}

export function hasDshPrimitives(): boolean {
  return Boolean(
    PRIMITIVES && (isHostPrimitive(PRIMITIVES.Button) || isHostPrimitive(PRIMITIVES.Tag) || isHostPrimitive(PRIMITIVES.StateDot)),
  )
}

function mergeClass(...classes: (string | undefined | null | false)[]): string | undefined {
  const out = classes.filter((item): item is string => Boolean(item))
  return out.length ? out.join(' ') : undefined
}

export function dshIcon(name: string, props?: { size?: number }): ReactElement | null {
  const icon = PRIMITIVES?.[name]
  if (isHostPrimitive(icon)) {
    const HostIcon = icon
    return <HostIcon {...(props ?? { size: 16 })} />
  }
  if (strictPrimitivesCheck && PRIMITIVES) {
    throw new Error(`bizsim: unknown DSH primitive icon: ${name}`)
  }
  return null
}

export interface DshButtonProps {
  type?: 'button' | 'submit' | 'reset' | undefined
  variant?: 'ghost' | 'primary' | 'outline' | undefined
  size?: 'sm' | 'md' | undefined
  disabled?: boolean | undefined
  className?: string | undefined
  title?: string | undefined
  role?: string | undefined
  icon?: ReactNode | undefined
  buttonRef?: ButtonRefLike | undefined
  'aria-label'?: string | undefined
  'aria-expanded'?: boolean | undefined
  'aria-haspopup'?: boolean | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog' | undefined
  'data-reveal-question'?: string | undefined
  'data-bsim-action'?: string | undefined
  'data-try-specimen'?: string | undefined
  'data-guide-open-specimen'?: string | undefined
  onClick?: ((event?: { stopPropagation?: () => void }) => void) | undefined
  onKeyDown?: KeyboardEventHandler<HTMLButtonElement> | undefined
  children?: ReactNode | undefined
}

function applyOptionalButtonProps(target: Record<string, unknown>, props: DshButtonProps): Record<string, unknown> {
  if (props.buttonRef !== undefined) target.ref = props.buttonRef
  if (props.role !== undefined) target.role = props.role
  if (props.onKeyDown !== undefined) target.onKeyDown = props.onKeyDown
  if (props['data-reveal-question'] !== undefined) target['data-reveal-question'] = props['data-reveal-question']
  if (props['data-bsim-action'] !== undefined) target['data-bsim-action'] = props['data-bsim-action']
  if (props['data-try-specimen'] !== undefined) target['data-try-specimen'] = props['data-try-specimen']
  if (props['data-guide-open-specimen'] !== undefined) target['data-guide-open-specimen'] = props['data-guide-open-specimen']
  return target
}

function commonButtonProps(props: DshButtonProps): Record<string, unknown> {
  return applyOptionalButtonProps({
    type: props.type ?? 'button',
    disabled: props.disabled,
    onClick: props.onClick,
    title: props.title,
    'aria-label': props['aria-label'],
    'aria-expanded': props['aria-expanded'],
    'aria-haspopup': props['aria-haspopup'],
  }, props)
}

export function DshButton(props: DshButtonProps): ReactElement {
  const variant = props.variant ?? 'ghost'
  const hostButton = PRIMITIVES?.Button
  if (isHostPrimitive(hostButton)) {
    const HostButton = hostButton
    const nextProps = commonButtonProps(props)
    nextProps.variant = variant
    nextProps.size = props.size ?? 'sm'
    nextProps.className = props.className
    if (props.icon !== undefined) nextProps.icon = props.icon
    return <HostButton {...nextProps}>{props.children}</HostButton>
  }
  const fallbackClass = mergeClass('bsim-button', variant === 'primary' ? 'bsim-button--primary' : '', props.className)
  const ariaLabel = props['aria-label']
  return (
    <button
      ref={props.buttonRef}
      type={props.type ?? 'button'}
      role={props.role}
      disabled={props.disabled}
      title={props.title}
      aria-label={ariaLabel}
      aria-expanded={props['aria-expanded']}
      aria-haspopup={props['aria-haspopup']}
      data-reveal-question={props['data-reveal-question']}
      data-bsim-action={props['data-bsim-action']}
      data-try-specimen={props['data-try-specimen']}
      data-guide-open-specimen={props['data-guide-open-specimen']}
      className={fallbackClass}
      onClick={props.onClick}
      onKeyDown={props.onKeyDown}
    >
      {props.icon ? <span className="bsim-btn-icon">{props.icon}</span> : null}
      {props.children}
    </button>
  )
}

const TAG_TONES: Readonly<Record<string, string>> = {
  neutral: 'neutral',
  success: 'success',
  warn: 'warning',
  warning: 'warning',
  danger: 'danger',
  info: 'info',
  outline: 'outline',
  solid: 'solid',
  quiet: 'quiet',
}

export interface DshTagProps {
  tone?: string | undefined
  className?: string | undefined
  children?: ReactNode | undefined
}

export function DshTag(props: DshTagProps): ReactElement {
  const rawTone = props.tone ?? 'neutral'
  const hostTag = PRIMITIVES?.Tag
  if (isHostPrimitive(hostTag)) {
    const HostTag = hostTag
    return <HostTag tone={TAG_TONES[rawTone] ?? 'neutral'} className={props.className}>{props.children}</HostTag>
  }
  return <span className={mergeClass('bsim-tag', `bsim-tag--${rawTone}`, props.className)}>{props.children}</span>
}

const DOT_STATES: Readonly<Record<string, string>> = {
  done: 'done',
  completed: 'done',
  active: 'ongoing',
  current: 'ongoing',
  ongoing: 'ongoing',
  rework: 'warning',
  warn: 'warning',
  warning: 'warning',
  blocked: 'error',
  error: 'error',
}

export interface DshStateDotProps {
  state?: string | undefined
  size?: number | undefined
  appearance?: string | undefined
  className?: string | undefined
  style?: CSSProperties | undefined
}

export function DshStateDot(props: DshStateDotProps): ReactElement {
  const raw = (props.state ?? 'idle').replace(/[^a-z_]/gi, '')
  const hostDot = PRIMITIVES?.StateDot
  if (isHostPrimitive(hostDot)) {
    const HostDot = hostDot
    return (
      <HostDot
        state={DOT_STATES[raw] ?? 'idle'}
        size={props.size}
        appearance={props.appearance}
        className={props.className}
      />
    )
  }
  return <span className={mergeClass('bsim-dot', `bsim-dot--${raw.replace(/[^a-z]/g, '')}`, props.className)} style={props.style} />
}

const MD_LABELS = { code: { copyLabel: 'Copy code', copiedLabel: 'Copied' }, footnotes: 'Footnotes' }

export function escapeCurrencyDollars(raw: string | null | undefined): string {
  const value = raw ?? ''
  return value.replace(
    /(^|\n)(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?)?\n\2[^\n]*(?=\n|$)|(`+)[\s\S]*?\3|\$\$[\s\S]*?\$\$|\\[\s\S]|\$(?=\d)/g,
    match => (match === '$' ? '\\$' : match),
  )
}

export interface DshMarkdownProps {
  text?: string | null | undefined
  labels?: { code: { copyLabel: string; copiedLabel: string }; footnotes: string } | undefined
  t?: Translator | undefined
  variant?: string | undefined
  className?: string | undefined
}

export function DshMarkdown(props: DshMarkdownProps): ReactElement {
  const content = props.text ?? ''
  const hostMd = PRIMITIVES?.MarkdownText
  if (isHostPrimitive(hostMd)) {
    const HostMd = hostMd
    const labels = props.labels ?? (typeof props.t === 'function'
      ? { code: { copyLabel: props.t('md.code.copy'), copiedLabel: props.t('md.code.copied') }, footnotes: props.t('md.footnotes') }
      : MD_LABELS)
    const md = <HostMd text={escapeCurrencyDollars(content)} streaming={false} labels={labels} variant={props.variant ?? 'body'} />
    return props.className ? <div className={props.className}>{md}</div> : md
  }
  return <p className={props.className || 'bsim-hero-reason'}>{content}</p>
}

export function DshPathLabel(props: { path?: string | null | undefined; className?: string | undefined }): ReactElement {
  const value = props.path ?? ''
  const hostPath = PRIMITIVES?.PathLabel
  if (isHostPrimitive(hostPath)) {
    const HostPath = hostPath
    return <HostPath path={value} className={props.className} />
  }
  return <code className={props.className || 'bsim-path'}>{value}</code>
}

export interface SegmentedTabItem {
  value: string
  label: string
  id?: string | undefined
  panelId?: string | undefined
}

export interface DshSegmentedTabsProps {
  items?: readonly SegmentedTabItem[] | undefined
  value: string
  onChange: (value: string) => void
  label?: string | undefined
  className?: string | undefined
}

export function DshSegmentedTabs(props: DshSegmentedTabsProps): ReactElement {
  const hostTabs = PRIMITIVES?.SegmentedTabs
  if (isHostPrimitive(hostTabs)) {
    const HostTabs = hostTabs
    return (
      <HostTabs
        items={props.items}
        value={props.value}
        onChange={props.onChange}
        label={props.label ?? ''}
        className={props.className}
      />
    )
  }
  return (
    <div role="tablist" aria-label={props.label ?? ''} className={mergeClass('bsim-seg-tabs', props.className)}>
      {(props.items ?? []).map((item) => {
        const active = item.value === props.value
        return (
          <button
            key={item.value}
            id={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={item.panelId}
            className={mergeClass('bsim-seg-tab', active ? 'bsim-seg-tab--active' : '')}
            onClick={() => { props.onChange(item.value) }}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

export interface DshInputProps {
  type?: string | undefined
  value?: string | undefined
  placeholder?: string | undefined
  className?: string | undefined
  'aria-label'?: string | undefined
  'aria-invalid'?: boolean | undefined
  onChange?: ChangeEventHandler<HTMLInputElement> | undefined
  onKeyDown?: KeyboardEventHandler<HTMLInputElement> | undefined
  onBlur?: FocusEventHandler<HTMLInputElement> | undefined
}

export function DshInput(props: DshInputProps): ReactElement {
  const hostInput = PRIMITIVES?.Input
  if (isHostPrimitive(hostInput)) {
    const HostInput = hostInput
    return <HostInput {...props} />
  }
  return (
    <input
      type={props.type}
      value={props.value}
      placeholder={props.placeholder}
      aria-label={props['aria-label']}
      aria-invalid={props['aria-invalid']}
      onChange={props.onChange}
      onKeyDown={props.onKeyDown}
      onBlur={props.onBlur}
      className={mergeClass('bsim-input', props.className)}
    />
  )
}

export function DshTooltip(props: { [key: string]: unknown; children?: ReactNode | undefined }): ReactNode {
  const hostTooltip = PRIMITIVES?.Tooltip
  if (isHostPrimitive(hostTooltip)) {
    const HostTooltip = hostTooltip
    return <HostTooltip {...props}>{props.children}</HostTooltip>
  }
  return props.children ?? null
}

export function DshMenuSurface(props: {
  className?: string | undefined
  style?: CSSProperties | undefined
  children?: ReactNode | undefined
}): ReactElement {
  const hostSurface = PRIMITIVES?.MenuSurface
  if (isHostPrimitive(hostSurface)) {
    const HostSurface = hostSurface
    return <HostSurface {...props}>{props.children}</HostSurface>
  }
  return <div className={mergeClass('bsim-menu-surface', props.className)} style={props.style}>{props.children}</div>
}

export interface SegmentedOptionItem {
  value: string
  label: string
  disabled?: boolean | undefined
  title?: string | undefined
}

export function DshSegmentedControl(props: {
  id?: string | undefined
  value: string
  options?: readonly SegmentedOptionItem[] | undefined
  onChange?: ((value: string) => void) | undefined
  label?: string | undefined
  disabled?: boolean | undefined
  className?: string | undefined
}): ReactElement {
  const hostCtrl = PRIMITIVES?.SegmentedControl
  if (isHostPrimitive(hostCtrl)) {
    const HostCtrl = hostCtrl
    return (
      <HostCtrl
        id={props.id}
        value={props.value}
        options={props.options}
        onChange={props.onChange}
        label={props.label ?? ''}
        disabled={props.disabled}
        className={props.className}
      />
    )
  }
  return (
    <div role="tablist" aria-label={props.label ?? ''} className={mergeClass('bsim-seg-tabs', props.className)}>
      {(props.options ?? []).map((option) => {
        const active = option.value === props.value
        return (
          <button
            key={option.value}
            id={props.id ? `${props.id}-${option.value}` : undefined}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={Boolean(props.disabled) || option.disabled === true}
            title={option.title}
            className={mergeClass('bsim-seg-tab', active ? 'bsim-seg-tab--active' : '')}
            onClick={() => { if (!active && typeof props.onChange === 'function') props.onChange(option.value) }}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

export function DshDisclosureRow(props: {
  icon?: ReactNode | undefined
  title?: string | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onToggle?: (() => void) | undefined
  className?: string | undefined
  children?: ReactNode | undefined
}): ReactElement {
  const hostDisclosure = PRIMITIVES?.DisclosureRow
  const [localOpen, setLocalOpen] = useState(Boolean(props.defaultOpen))
  const open = props.open !== undefined ? props.open : localOpen
  const onToggle = typeof props.onToggle === 'function' ? props.onToggle : () => { setLocalOpen(prev => !prev) }
  if (isHostPrimitive(hostDisclosure)) {
    const HostDisclosure = hostDisclosure
    return (
      <HostDisclosure
        icon={props.icon ?? null}
        title={props.title ?? ''}
        open={open}
        expandable
        expandOnRowClick
        onToggle={onToggle}
        className={mergeClass('bsim-disclosure', props.className)}
      >
        {props.children}
      </HostDisclosure>
    )
  }
  return (
    <details className={mergeClass('bsim-tech', props.className)} open={open ? true : undefined}>
      <summary>{props.title ?? ''}</summary>
      {props.children}
    </details>
  )
}

export function DshHoverCardGroup(props: { className?: string | undefined; children?: ReactNode | undefined }): ReactElement {
  const hostGroup = PRIMITIVES?.HoverCardGroup
  if (isHostPrimitive(hostGroup)) {
    const HostGroup = hostGroup
    return <HostGroup className={props.className}>{props.children}</HostGroup>
  }
  return <div className={props.className}>{props.children}</div>
}

export function DshHoverCard(props: {
  anchor: ReactNode
  content: ReactNode
  fallbackTitle?: string | undefined
  className?: string | undefined
  openDelayMs?: number | undefined
}): ReactElement {
  const hostHover = PRIMITIVES?.HoverCard
  if (isHostPrimitive(hostHover)) {
    const HostHover = hostHover
    return (
      <HostHover
        anchor={props.anchor}
        content={props.content}
        inline
        grouped
        openDelayMs={typeof props.openDelayMs === 'number' ? props.openDelayMs : 180}
      />
    )
  }
  return (
    <span className={mergeClass('bsim-hover-fallback', props.className)} title={props.fallbackTitle || undefined}>
      {props.anchor}
    </span>
  )
}

export function shouldFlipPopover(
  containerEl: HTMLElement | null,
  selector: string,
  fallbackWidth: number,
  edgeMode: 'start' | 'end',
): boolean {
  if (!containerEl || typeof containerEl.getBoundingClientRect !== 'function') return false
  const rect = containerEl.getBoundingClientRect()
  const vw = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0
  if (vw <= 0) return false
  const popEl = 'querySelector' in containerEl ? containerEl.querySelector(selector) : null
  const popWidth = (popEl && typeof popEl.getBoundingClientRect === 'function' ? popEl.getBoundingClientRect().width : 0)
    || fallbackWidth
  return edgeMode === 'start'
    ? rect.right - popWidth < 8 && rect.left + popWidth <= vw - 8
    : rect.left + popWidth > vw - 8 && rect.right - popWidth >= 8
}

export function usePopoverDismiss(
  open: boolean,
  onClose: () => void,
  containerRef: RefObject<HTMLElement | null>,
  triggerRef: RefObject<HTMLButtonElement | null>,
): void {
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!open || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if ('querySelector' in document && document.querySelector('[data-shortcut-modal], [role="dialog"]')) return
      closeRef.current()
      const trigger = triggerRef.current
      if (trigger && typeof trigger.focus === 'function') trigger.focus()
    }
    const onPointerDown = (event: Event): void => {
      const container = containerRef.current
      if (!container || typeof container.contains !== 'function') return
      if (event.target instanceof Node && container.contains(event.target)) return
      closeRef.current()
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [open, containerRef, triggerRef])
}

function encodeAddressSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/%3A/gi, ':')
}

// Match vendor/dsh workspace-path file-address.js `sessionFileAddress` grammar.
export function sessionFileAddress(sessionId: string, filePath: string): string {
  const normalized = (filePath || '').replace(/\\/g, '/').replace(/^(?:\.\/)+/, '')
  const pathPart = normalized.split('/').map(encodeAddressSegment).join('/')
  return `dsh-resource://file/session/${encodeAddressSegment(sessionId || '')}/${pathPart}`
}

export function openCaseDocument(
  sidebarRight: {
    mounted?: { getSnapshot?: (() => string | null) | undefined } | undefined
    openResource?: ((addr: string, opts?: { preferNewPane?: boolean }) => void) | undefined
  } | null | undefined,
  sessionId: string | null | undefined,
  runPath: string | null | undefined,
  relPath: string | null | undefined,
  options?: { quietUnmounted?: boolean | undefined },
): boolean {
  if (!sidebarRight || typeof sidebarRight.openResource !== 'function' || !sessionId || !runPath) return false
  const base = runPath.replace(/\/+$/, '')
  const rel = (relPath ?? '').replace(/^\/+/, '')
  if (sidebarRight.mounted && typeof sidebarRight.mounted.getSnapshot === 'function' && !sidebarRight.mounted.getSnapshot()) {
    return false
  }
  const target = rel ? `${base}/${rel}` : base
  try {
    sidebarRight.openResource(sessionFileAddress(sessionId, target), { preferNewPane: true })
    return true
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    const isUnmountedRace = Boolean(options?.quietUnmounted && message.includes('no session surface is mounted'))
    if (!isUnmountedRace) reportClientWarn('openResource fallback', err)
    return false
  }
}

export function DshTextShimmer(props: {
  active?: boolean | undefined
  className?: string | undefined
  children?: ReactNode | undefined
}): ReactElement {
  const active = Boolean(props.active)
  const hostShimmer = PRIMITIVES?.TextShimmer
  if (isHostPrimitive(hostShimmer)) {
    const HostShimmer = hostShimmer
    return <HostShimmer active={active} className={props.className}>{props.children}</HostShimmer>
  }
  return <span className={mergeClass('bsim-shimmer', active ? 'bsim-shimmer--active' : '', props.className)}>{props.children}</span>
}

interface LegacyCopyDocument {
  execCommand?: ((commandId: string) => boolean) | undefined
  body?: HTMLElement | null
  createElement: Document['createElement']
}

function execCopyFallback(raw: string): boolean {
  if (typeof document === 'undefined') return false
  const doc: LegacyCopyDocument = document
  if (typeof doc.execCommand !== 'function' || !doc.body) return false
  const ta = doc.createElement('textarea')
  ta.value = raw
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.left = '-9999px'
  doc.body.appendChild(ta)
  ta.select()
  try {
    return doc.execCommand('copy')
  } catch (err: unknown) {
    reportClientWarn('clipboard fallback', err)
    return false
  } finally {
    ta.remove()
  }
}

export function dshWriteClipboard(value: string | null | undefined): Promise<boolean> {
  const raw = value ?? ''
  const hostWrite = PRIMITIVES?.writeClipboard
  if (typeof hostWrite === 'function') {
    return Promise.resolve((hostWrite as (v: string) => Promise<boolean> | boolean)(raw))
      .then(ok => (ok ? true : execCopyFallback(raw)))
      .catch(() => execCopyFallback(raw))
  }
  const clip = typeof navigator !== 'undefined'
    ? (navigator as { clipboard?: { writeText?: (v: string) => Promise<void> } }).clipboard
    : undefined
  if (clip && typeof clip.writeText === 'function') {
    return clip.writeText(raw)
      .then(() => true)
      .catch(() => execCopyFallback(raw))
  }
  return Promise.resolve(execCopyFallback(raw))
}
