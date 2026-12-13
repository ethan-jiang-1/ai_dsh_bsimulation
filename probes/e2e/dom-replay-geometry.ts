/**
 * Pure geometry evaluators for the real-DOM replay probe.
 *
 * These functions take already-measured rectangles and return a verdict; they
 * never touch Chrome, the DOM, or the filesystem. Keeping them out of
 * `dom-replay.ts` lets the policy tests import them without executing the CLI
 * entry (which reads the built client bundle at import time).
 */

/** The pure geometry verdict every evaluator returns. */
export interface GeometryVerdict {
  ok: boolean
  problems: string[]
}

/** One toolbar/doc-action button rectangle, as the page measured it. */
export interface GeometryButtonRect {
  label?: string | undefined
  left?: number | undefined
  right?: number | undefined
  top?: number | undefined
  bottom?: number | undefined
  width?: number | undefined
  height?: number | undefined
  scrollWidth?: number | undefined
  clientWidth?: number | undefined
}

/** A fully measured button (all edges present). */
export interface MeasuredButtonRect {
  label?: string | undefined
  left: number
  right: number
  top: number
  bottom: number
  width: number
  height: number
  scrollWidth?: number | undefined
  clientWidth?: number | undefined
}

/** One card/header dimension pair (missing fields mean "not measured"). */
export interface GeometryBoxDims {
  clientWidth?: number | undefined
  scrollWidth?: number | undefined
  right?: number | undefined
  top?: number | undefined
  bottom?: number | undefined
}

/** One menu/popover rectangle. */
export interface GeometryMenuRect {
  name?: string | undefined
  left?: number | undefined
  right?: number | undefined
  top?: number | undefined
  bottom?: number | undefined
  width?: number | undefined
  height?: number | undefined
  items?: number | undefined
}

/** The surface-matrix page's geometry telemetry. */
export interface SurfaceMatrixGeom {
  matrixReady?: string | null
  docOverflow?: boolean
  docScrollWidth?: number
  innerWidth?: number
  cardOverflows?: unknown[]
  overlapButtons?: string[]
  occlusionSamplesCount?: number
  occludedControls?: OcclusionHit[]
  dshInput?: { present?: boolean; wrapBorderTop?: string; inputBorderTop?: string; contained?: boolean } | null
  pageErrors?: string[]
  textSample?: string
}

/** The surface-matrix page's focus-retention telemetry. */
export interface SurfaceMatrixFocus {
  initialExpanded?: unknown
  afterEnterExpanded?: unknown
  afterEnterHasFocus?: unknown
  afterEscapeExpanded?: unknown
  afterEscapeFocusReturned?: unknown
}

/** The mobile Cases page's measured error banner. */
export interface MeasuredDetailError {
  width?: number
  height?: number
  left?: number
  right?: number
  text?: string
}

/** The mobile Cases page's telemetry. */
export interface CasesMobileMetrics {
  error?: string | null
  detailError?: MeasuredDetailError | null
  docOverflow?: boolean
  masterHidden?: boolean
  closeBtnHit?: boolean
  pageErrors?: string[]
}

/** The compact doc-actions page's telemetry. */
export interface DocActionsMetrics {
  error?: string | null
  headerClientW?: number
  headerScrollW?: number
  menuRect?: GeometryMenuRect | null
  menuItemHit?: boolean
  statusRect?: GeometryMenuRect | null
  pageErrors?: string[]
}

/** The anchored-panels page's telemetry. */
export interface AnchoredPanelsMetrics {
  error?: string | null
  popovers?: GeometryMenuRect[]
  alerts?: ErrorAlertRect[]
  nesting?: InteractiveNestingViolation[]
  darkMatched?: boolean
  coarseMatched?: boolean
  pageErrors?: string[]
}

/** One `elementFromPoint` hit sample. */
export interface OcclusionHit {
  label?: string | undefined
  tag?: string | undefined
  cx?: number | undefined
  cy?: number | undefined
  sameOrContained?: boolean | undefined
  hitTag?: string | undefined
}

/** One interactive-nesting violation. */
export interface InteractiveNestingViolation {
  childTag?: string | undefined
  ancestorTag?: string | undefined
  label?: string | undefined
}

/** One rendered error/alert banner. */
export interface ErrorAlertRect {
  label?: string | undefined
  display?: string | undefined
  visibility?: string | undefined
  opacity?: number | undefined
  width?: number | undefined
  height?: number | undefined
  text?: string | undefined
  left?: number | undefined
  right?: number | undefined
  top?: number | undefined
  bottom?: number | undefined
}

/** A dock surface rect paired with its name. */
export interface DockRect {
  name?: string | undefined
  left?: number | undefined
  right?: number | undefined
  width?: number | undefined
}

/**
 * Pure deterministic geometry evaluator for narrow composer toolbars (BUG-433 / BUG-434).
 * Exported so policy tests under `tests/checks/e2e/` can prove red on injected
 * overlap, overflow, and viewport-clipping fixtures without launching Chrome.
 */
export function evaluateComposerGeometry({
  card = null,
  buttons = [],
  menu = null,
  viewportWidth = 390,
  requireMenu = true,
}: {
  card?: GeometryBoxDims | null | undefined
  buttons?: readonly GeometryButtonRect[] | undefined
  menu?: GeometryMenuRect | null | undefined
  viewportWidth?: number | undefined
  requireMenu?: boolean | undefined
} = {}): GeometryVerdict {
  const problems: string[] = []
  if (!card || typeof card.clientWidth !== 'number' || typeof card.scrollWidth !== 'number') {
    problems.push('missing composer card dimensions')
  } else if (card.clientWidth <= 10) {
    problems.push(`composer card collapsed: clientWidth=${card.clientWidth}`)
  } else if (card.scrollWidth > card.clientWidth + 2) {
    problems.push(`composer card overflows horizontally: scrollWidth=${card.scrollWidth} > clientWidth=${card.clientWidth}`)
  }
  const visible = buttons.filter((button): button is MeasuredButtonRect => typeof button.width === 'number'
    && typeof button.height === 'number'
    && typeof button.left === 'number'
    && typeof button.right === 'number'
    && typeof button.top === 'number'
    && typeof button.bottom === 'number'
    && button.width > 1
    && button.height > 1)
  if (visible.length < 3) {
    problems.push(`expected >= 3 visible toolbar buttons, got ${visible.length}`)
  }
  for (let i = 0; i < visible.length; i += 1) {
    for (let j = i + 1; j < visible.length; j += 1) {
      const a = visible[i]
      const b = visible[j]
      if (!a || !b) continue
      const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      if (overlapX > 1 && overlapY > 1) {
        problems.push(
          `toolbar button overlap (${overlapX.toFixed(1)}x${overlapY.toFixed(1)}px): "${a.label || i}" vs "${b.label || j}"`,
        )
      }
    }
  }
  if (!menu) {
    if (requireMenu) problems.push('pace menu did not mount after clicking .bsim-pace-toggle')
  } else {
    if (typeof menu.left === 'number' && menu.left < -1) problems.push(`pace menu clips left viewport edge: left=${menu.left}`)
    if (typeof menu.right === 'number' && menu.right > viewportWidth + 1) {
      problems.push(`pace menu clips right viewport edge: right=${menu.right} > viewportWidth=${viewportWidth}`)
    }
  }
  return { ok: problems.length === 0, problems }
}

/**
 * Pure deterministic geometry evaluator for narrow split-pane `CaseDocActions`
 * headers (BUG-577): verifies header overflow-freedom and that every doc-action
 * button stays within the split header & viewport bounds without clipping.
 */
export function evaluateDocActionsGeometry({
  header = null,
  buttons = [],
  minButtons = 1,
  menu = null,
  viewportWidth = 390,
}: {
  header?: GeometryBoxDims | null | undefined
  buttons?: readonly GeometryButtonRect[] | undefined
  minButtons?: number | undefined
  menu?: GeometryMenuRect | null | undefined
  viewportWidth?: number | undefined
} = {}): GeometryVerdict {
  const problems: string[] = []
  if (!header || typeof header.clientWidth !== 'number' || typeof header.scrollWidth !== 'number') {
    problems.push('missing split doc header dimensions')
  } else if (header.clientWidth <= 10) {
    problems.push(`split doc header collapsed: clientWidth=${header.clientWidth}`)
  } else if (header.scrollWidth > header.clientWidth + 2) {
    problems.push(`split doc header overflows horizontally: scrollWidth=${header.scrollWidth} > clientWidth=${header.clientWidth}`)
  }
  const boundRight = header && typeof header.right === 'number' ? Math.min(viewportWidth, header.right) : viewportWidth
  if (buttons.length < minButtons) {
    problems.push(`expected >= ${minButtons} doc action buttons, got ${buttons.length}`)
  }
  for (let i = 0; i < buttons.length; i += 1) {
    const b = buttons[i]
    if (!b || typeof b.width !== 'number' || typeof b.height !== 'number'
      || typeof b.left !== 'number' || typeof b.right !== 'number'
      || typeof b.top !== 'number' || typeof b.bottom !== 'number'
      || b.width <= 1 || b.height <= 1) {
      problems.push(`doc action button collapsed: "${b?.label || i}"`)
      continue
    }
    if (b.left < -1) problems.push(`doc action "${b.label || i}" clips left edge: left=${b.left}`)
    if (b.right > boundRight + 1) {
      problems.push(`doc action "${b.label || i}" clips right edge: right=${b.right} > boundRight=${boundRight}`)
    }
    if (typeof header?.top === 'number' && b.top < header.top - 1) {
      problems.push(`doc action "${b.label || i}" overflows header top: top=${b.top} < headerTop=${header.top}`)
    }
    if (typeof header?.bottom === 'number' && b.bottom > header.bottom + 1) {
      problems.push(`doc action "${b.label || i}" overflows header bottom: bottom=${b.bottom} > headerBottom=${header.bottom}`)
    }
    if (typeof b.scrollWidth === 'number' && typeof b.clientWidth === 'number' && b.scrollWidth > b.clientWidth + 1) {
      problems.push(`doc action "${b.label || i}" label truncated: scrollWidth=${b.scrollWidth} > clientWidth=${b.clientWidth}`)
    }
  }
  if (menu) {
    if (typeof menu.left === 'number' && menu.left < -1) problems.push(`doc actions menu clips left viewport: left=${menu.left}`)
    if (typeof menu.right === 'number' && menu.right > viewportWidth + 1) {
      problems.push(`doc actions menu clips right viewport: right=${menu.right} > viewportWidth=${viewportWidth}`)
    }
    if ((menu.items ?? 0) < 2) {
      problems.push(`expected >= 2 doc actions in menu, got ${menu.items ?? 0}`)
    }
  }
  return { ok: problems.length === 0, problems }
}

/**
 * Evaluate `document.elementFromPoint(cx, cy)` top-layer hit-target samples
 * collected on interactive controls so z-index overlays, sticky wrappers, or
 * adjacent chrome cannot silently intercept clicks (DSH 0.2.2 occlusion guard).
 */
export function evaluateOcclusionChecks(hits: readonly OcclusionHit[] = []): GeometryVerdict {
  const problems: string[] = []
  for (const hit of hits) {
    if (hit.sameOrContained !== true) {
      problems.push(`control "${hit.label || hit.tag || ''}" occluded at (${Math.round(hit.cx ?? 0)},${Math.round(hit.cy ?? 0)}) by ${hit.hitTag || 'none'}`)
    }
  }
  return { ok: problems.length === 0, problems }
}

/**
 * Verify that `conversation.input.dock` surfaces (QuickstartDock `.bsim-v7-cards`
 * and CaseProgressDock `.bsim-dock`) consume DSH 0.2.2 `--dsh-composer-side-clearance`
 * so their left/right box edges stay aligned with `[data-composer-card]`.
 */
export function evaluateDockAlignment({
  composer = null,
  docks = [],
  maxDeltaPx = 2,
}: {
  composer?: { left?: number | undefined; right?: number | undefined; width?: number | undefined } | null | undefined
  docks?: readonly DockRect[] | undefined
  maxDeltaPx?: number | undefined
} = {}): GeometryVerdict {
  const problems: string[] = []
  const composerWidth = composer
    ? (typeof composer.width === 'number'
      ? composer.width
      : (composer.right ?? 0) - (composer.left ?? 0))
    : 0
  if (!composer || typeof composer.left !== 'number' || typeof composer.right !== 'number' || composerWidth <= 10) {
    problems.push('missing or collapsed [data-composer-card] rect for dock alignment')
    return { ok: false, problems }
  }
  if (docks.length === 0) {
    problems.push('expected >= 1 mounted dock surface for alignment check, got 0')
    return { ok: false, problems }
  }
  for (const dock of docks) {
    const name = dock.name || 'dock'
    const dockWidth = dock.width ?? (dock.right ?? 0) - (dock.left ?? 0)
    if (typeof dock.left !== 'number' || typeof dock.right !== 'number' || dockWidth <= 10) {
      problems.push(`dock "${name}" missing or collapsed for alignment check`)
      continue
    }
    const leftDelta = Math.abs(dock.left - composer.left)
    const rightDelta = Math.abs(dock.right - composer.right)
    if (leftDelta > maxDeltaPx) {
      problems.push(`dock "${name}" left edge misaligned with composer (delta=${leftDelta.toFixed(1)}px: ${dock.left.toFixed(1)} vs ${composer.left.toFixed(1)})`)
    }
    if (rightDelta > maxDeltaPx) {
      problems.push(`dock "${name}" right edge misaligned with composer (delta=${rightDelta.toFixed(1)}px: ${dock.right.toFixed(1)} vs ${composer.right.toFixed(1)})`)
    }
  }
  return { ok: problems.length === 0, problems }
}

/**
 * Verify that every mounted floating popover/menu stays completely inside the
 * visible viewport with safe horizontal clearance (`[marginPx, viewportWidth - marginPx]`).
 */
export function evaluatePopoverBounds({
  popovers = [],
  viewportWidth = 390,
  marginPx = 4,
}: {
  popovers?: readonly GeometryMenuRect[] | undefined
  viewportWidth?: number | undefined
  marginPx?: number | undefined
} = {}): GeometryVerdict {
  const problems: string[] = []
  if (popovers.length === 0) {
    problems.push('expected >= 1 open popover for bounds check, got 0')
    return { ok: false, problems }
  }
  for (const popover of popovers) {
    const name = popover.name || 'popover'
    const width = popover.width ?? (popover.right ?? 0) - (popover.left ?? 0)
    if (typeof popover.left !== 'number' || typeof popover.right !== 'number' || width <= 10) {
      problems.push(`popover "${name}" missing or collapsed`)
      continue
    }
    if (popover.left < marginPx - 1) {
      problems.push(`popover "${name}" clips left viewport margin: left=${popover.left} < ${marginPx}`)
    }
    if (popover.right > viewportWidth - marginPx + 1) {
      problems.push(`popover "${name}" clips right viewport margin: right=${popover.right} > ${viewportWidth - marginPx}`)
    }
  }
  return { ok: problems.length === 0, problems }
}

/**
 * Pure deterministic visibility evaluator for rendered error/alert banners:
 * ensures errors never collapse, hide behind zero opacity/visibility, or clip offscreen.
 */
export function evaluateErrorVisibility({
  alerts = [],
  viewportWidth = 390,
  viewportHeight = 820,
  requireAlert = true,
}: {
  alerts?: readonly ErrorAlertRect[] | undefined
  viewportWidth?: number | undefined
  viewportHeight?: number | undefined
  requireAlert?: boolean | undefined
} = {}): GeometryVerdict {
  const problems: string[] = []
  if (alerts.length === 0) {
    if (requireAlert) problems.push('expected >= 1 visible error/alert banner, got 0')
    return { ok: problems.length === 0, problems }
  }
  for (const a of alerts) {
    const label = a.label || 'alert'
    if (a.display === 'none' || a.visibility === 'hidden' || (a.opacity ?? 1) <= 0) {
      problems.push(`error banner "${label}" hidden via style`)
      continue
    }
    if ((a.width ?? 0) <= 10 || (a.height ?? 0) <= 10) {
      problems.push(`error banner "${label}" collapsed (${a.width ?? 0}x${a.height ?? 0})`)
    }
    if ((a.text ?? '').trim() === '') {
      problems.push(`error banner "${label}" rendered empty text`)
    }
    if (typeof a.left === 'number' && a.left < -1) {
      problems.push(`error banner "${label}" clips left viewport: left=${a.left}`)
    }
    if (typeof a.right === 'number' && a.right > viewportWidth + 1) {
      problems.push(`error banner "${label}" clips right viewport: right=${a.right} > ${viewportWidth}`)
    }
    if (typeof a.top === 'number' && a.top < -1) {
      problems.push(`error banner "${label}" clips top viewport: top=${a.top}`)
    }
    if (typeof a.bottom === 'number' && a.bottom > viewportHeight + 1) {
      problems.push(`error banner "${label}" clips bottom viewport: bottom=${a.bottom} > ${viewportHeight}`)
    }
  }
  return { ok: problems.length === 0, problems }
}

/**
 * Fail if any interactive element (`button`, `a[href]`, `input`, `select`, `textarea`)
 * is nested inside another interactive control or interactive `<label>` wrapper.
 */
export function evaluateInteractiveNesting(violations: readonly InteractiveNestingViolation[] = []): GeometryVerdict {
  const problems: string[] = []
  for (const v of violations) {
    problems.push(`interactive nesting: <${v.childTag || 'unknown'}> inside <${v.ancestorTag || 'unknown'}> (${v.label || 'control'})`)
  }
  return { ok: problems.length === 0, problems }
}

/**
 * A card whose content is wider than its own box.
 *
 * A grid item keeps `min-width:auto`, so one unbreakable token widens the track
 * and pushes the row actions out of the card; `clientWidth`/`scrollWidth` is the
 * observable that catches it without reading the CSS (BUG-766).
 *
 * @param cards - the measured cards (`id`, `clientWidth`, `scrollWidth`)
 * @returns `ok` plus the ids that overflow, with the extra width each carries
 */
export function evaluateCardOverflow(cards?: ReadonlyArray<{ id?: unknown; clientWidth?: unknown; scrollWidth?: unknown }> | null): {
  ok: boolean
  overflowing: string[]
} {
  const overflowing: string[] = []
  for (const card of cards ?? []) {
    const id = typeof card.id === 'string' ? card.id : ''
    const client = typeof card.clientWidth === 'number' ? card.clientWidth : 0
    const scroll = typeof card.scrollWidth === 'number' ? card.scrollWidth : 0
    if (id === '' || client === 0) continue
    if (scroll > client + 2) overflowing.push(id)
  }
  return { ok: overflowing.length === 0, overflowing }
}
