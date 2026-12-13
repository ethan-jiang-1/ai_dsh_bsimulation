import assert from 'node:assert/strict'
import { test } from 'vitest'
import {
  evaluateCardOverflow,
  evaluateComposerGeometry,
  evaluateDockAlignment,
  evaluateDocActionsGeometry,
  evaluateErrorVisibility,
  evaluateInteractiveNesting,
  evaluateOcclusionChecks,
  evaluatePopoverBounds,
} from '../../../probes/e2e/dom-replay-geometry.ts'

interface GeometryVerdict {
  ok: boolean
  problems: string[]
}

interface ButtonRect {
  label: string
  left: number
  right: number
  top: number
  bottom: number
  width: number
  height: number
  scrollWidth?: number
  clientWidth?: number
}

interface MenuRect {
  left: number
  right: number
  top: number
  bottom: number
  items?: number
}

const checkComposerGeometry = evaluateComposerGeometry as (opts: {
  card?: { clientWidth: number; scrollWidth: number } | null
  buttons?: ButtonRect[]
  menu?: MenuRect | null
  viewportWidth?: number
  requireMenu?: boolean
}) => GeometryVerdict

const checkDocActionsGeometry = evaluateDocActionsGeometry as (opts: {
  header?: { clientWidth: number; scrollWidth: number; top: number; bottom: number; right: number } | null
  buttons?: ButtonRect[]
  minButtons?: number
  menu?: MenuRect | null
  viewportWidth?: number
}) => GeometryVerdict

const checkOcclusionChecks = evaluateOcclusionChecks as (
  hits?: Array<{ label: string; tag: string; cx: number; cy: number; sameOrContained: boolean; hitTag: string }>,
) => GeometryVerdict

const checkDockAlignment = evaluateDockAlignment as (opts: {
  composer?: { left: number; right: number; width: number } | null
  docks?: Array<{ name: string; left: number; right: number; width: number }>
  maxDeltaPx?: number
}) => GeometryVerdict

const checkPopoverBounds = evaluatePopoverBounds as (opts: {
  popovers?: Array<{ name: string; left: number; right: number; width: number }>
  viewportWidth?: number
  marginPx?: number
}) => GeometryVerdict

const checkErrorVisibility = evaluateErrorVisibility as (opts: {
  alerts?: Array<{
    label: string
    left: number
    right: number
    top: number
    bottom: number
    width: number
    height: number
    display: string
    visibility: string
    opacity: number
    text: string
  }>
  viewportWidth?: number
  viewportHeight?: number
  requireAlert?: boolean
}) => GeometryVerdict

const checkInteractiveNesting = evaluateInteractiveNesting as (
  violations?: Array<{ childTag: string; ancestorTag: string; label: string }>,
) => GeometryVerdict

test('evaluateComposerGeometry passes clean non-overlapping 390px toolbar and contained pace menu', () => {
  const res = checkComposerGeometry({
    viewportWidth: 390,
    card: { clientWidth: 344, scrollWidth: 344 },
    buttons: [
      { label: '+', left: 20, right: 48, top: 100, bottom: 128, width: 28, height: 28 },
      { label: '完全权限', left: 54, right: 126, top: 100, bottom: 128, width: 72, height: 28 },
      { label: '资料文件夹', left: 132, right: 224, top: 100, bottom: 128, width: 92, height: 28 },
      { label: '设置 · 自动', left: 20, right: 112, top: 134, bottom: 162, width: 92, height: 28 },
    ],
    menu: { left: 210, right: 360, top: 40, bottom: 130 },
  })
  assert.equal(res.ok, true)
  assert.deepEqual(res.problems, [])
})

test('evaluateComposerGeometry catches BUG-433 horizontal card overflow and pairwise button overlap', () => {
  const res = checkComposerGeometry({
    viewportWidth: 390,
    card: { clientWidth: 295, scrollWidth: 333 },
    buttons: [
      { label: '完全权限', left: 116, right: 160, top: 100, bottom: 128, width: 44, height: 28 },
      { label: '资料文件夹', left: 147, right: 245, top: 100, bottom: 128, width: 98, height: 28 },
    ],
    menu: { left: 180, right: 340, top: 40, bottom: 100 },
  })
  assert.equal(res.ok, false)
  assert.ok(res.problems.some(p => /overflows horizontally/i.test(p)), `expected overflow problem, got ${JSON.stringify(res.problems)}`)
  assert.ok(res.problems.some(p => /button overlap/i.test(p)), `expected overlap problem, got ${JSON.stringify(res.problems)}`)
})

test('evaluateComposerGeometry catches BUG-434 pace menu clipping outside 390px viewport', () => {
  const res = checkComposerGeometry({
    viewportWidth: 390,
    card: { clientWidth: 344, scrollWidth: 344 },
    buttons: [
      { label: '设置', left: 20, right: 100, top: 100, bottom: 128, width: 80, height: 28 },
    ],
    menu: { left: 280, right: 430, top: 40, bottom: 100 },
  })
  assert.equal(res.ok, false)
  assert.ok(res.problems.some(p => /clips right viewport/i.test(p)), `expected right-clip problem, got ${JSON.stringify(res.problems)}`)
})

test('evaluateComposerGeometry rejects collapsed card and missing pace menu', () => {
  const collapsed = checkComposerGeometry({
    viewportWidth: 390,
    card: { clientWidth: 0, scrollWidth: 0 },
    buttons: [
      { label: '+', left: 0, right: 20, top: 0, bottom: 20, width: 20, height: 20 },
      { label: 'a', left: 30, right: 60, top: 0, bottom: 20, width: 30, height: 20 },
      { label: 'b', left: 70, right: 110, top: 0, bottom: 20, width: 40, height: 20 },
    ],
    menu: null,
  })
  assert.equal(collapsed.ok, false)
  assert.ok(collapsed.problems.some(p => /collapsed/i.test(p)), JSON.stringify(collapsed.problems))
  assert.ok(collapsed.problems.some(p => /pace menu did not mount/i.test(p)), JSON.stringify(collapsed.problems))
})

test('evaluateDocActionsGeometry passes narrow 390px compact menu + desktop inline header and catches vertical wrap/truncation/offscreen clipping', () => {
  const passCompact = checkDocActionsGeometry({
    viewportWidth: 390,
    minButtons: 1,
    header: { clientWidth: 195, scrollWidth: 195, top: 8, bottom: 46, right: 207 },
    buttons: [
      { label: 'Actions ▾', left: 112, right: 174, top: 14, bottom: 40, width: 62, height: 26, scrollWidth: 62, clientWidth: 62 },
    ],
    menu: { left: 55, right: 207, top: 46, bottom: 110, items: 2 },
  })
  assert.equal(passCompact.ok, true)

  const passDesktop = checkDocActionsGeometry({
    viewportWidth: 1280,
    minButtons: 2,
    header: { clientWidth: 400, scrollWidth: 400, top: 8, bottom: 46, right: 1260 },
    buttons: [
      { label: 'Brief', left: 1080, right: 1127, top: 14, bottom: 40, width: 47, height: 26, scrollWidth: 47, clientWidth: 47 },
      { label: 'Copy', left: 1130, right: 1185, top: 14, bottom: 40, width: 55, height: 26, scrollWidth: 55, clientWidth: 55 },
    ],
  })
  assert.equal(passDesktop.ok, true)

  const failWrapTruncate = checkDocActionsGeometry({
    viewportWidth: 1280,
    minButtons: 2,
    header: { clientWidth: 400, scrollWidth: 400, top: 8, bottom: 46, right: 1260 },
    buttons: [
      { label: 'Brief', left: 1180, right: 1201, top: -1, bottom: 27, width: 21, height: 28, scrollWidth: 43, clientWidth: 17 },
      { label: 'Copy', left: 1180, right: 1201, top: 27, bottom: 55, width: 21, height: 28, scrollWidth: 32, clientWidth: 17 },
    ],
  })
  assert.equal(failWrapTruncate.ok, false)
  assert.ok(failWrapTruncate.problems.some(p => /overflows header top/i.test(p)), JSON.stringify(failWrapTruncate.problems))
  assert.ok(failWrapTruncate.problems.some(p => /overflows header bottom/i.test(p)), JSON.stringify(failWrapTruncate.problems))
  assert.ok(failWrapTruncate.problems.some(p => /label truncated/i.test(p)), JSON.stringify(failWrapTruncate.problems))

  const failClip = checkDocActionsGeometry({
    viewportWidth: 390,
    minButtons: 2,
    header: { clientWidth: 195, scrollWidth: 284, top: 8, bottom: 46, right: 207 },
    buttons: [
      { label: 'Brief', left: 160, right: 205, top: 14, bottom: 40, width: 45, height: 26, scrollWidth: 45, clientWidth: 45 },
      { label: 'One-pager', left: 208, right: 280, top: 14, bottom: 40, width: 72, height: 26, scrollWidth: 72, clientWidth: 72 },
    ],
  })
  assert.equal(failClip.ok, false)
  assert.ok(failClip.problems.some(p => /overflows horizontally/i.test(p)), JSON.stringify(failClip.problems))
  assert.ok(failClip.problems.some(p => /clips right edge/i.test(p)), JSON.stringify(failClip.problems))
})

test('evaluateOcclusionChecks passes clear hit-targets and catches elementFromPoint overlay occlusion', () => {
  const clear = checkOcclusionChecks([
    { label: 'Brief', tag: 'button', cx: 120, cy: 40, sameOrContained: true, hitTag: 'button.bsim-btn' },
  ])
  assert.equal(clear.ok, true)
  assert.deepEqual(clear.problems, [])

  const blocked = checkOcclusionChecks([
    { label: 'Submit', tag: 'button', cx: 180, cy: 90, sameOrContained: false, hitTag: 'div.sticky-overlay' },
  ])
  assert.equal(blocked.ok, false)
  assert.ok(blocked.problems.some(p => /occluded at \(180,90\) by div\.sticky-overlay/.test(p)))
})

test('evaluateDockAlignment passes pixel-aligned DSH 0.2.2 docks and catches BUG-628 16px flush-edge misalignment', () => {
  const aligned = checkDockAlignment({
    composer: { left: 16, right: 367, width: 351 },
    docks: [
      { name: 'quickstart', left: 16, right: 367, width: 351 },
      { name: 'case-progress', left: 17, right: 366, width: 349 },
    ],
  })
  assert.equal(aligned.ok, true, JSON.stringify(aligned.problems))
  assert.deepEqual(aligned.problems, [])

  const misaligned = checkDockAlignment({
    composer: { left: 16, right: 367, width: 351 },
    docks: [
      { name: 'quickstart', left: 0, right: 383, width: 383 },
      { name: 'case-progress', left: 8, right: 375, width: 367 },
    ],
  })
  assert.equal(misaligned.ok, false)
  assert.ok(misaligned.problems.some(p => /quickstart.*left.*delta/i.test(p)), JSON.stringify(misaligned.problems))
  assert.ok(misaligned.problems.some(p => /case-progress.*right.*delta/i.test(p)), JSON.stringify(misaligned.problems))

  const missingComposer = checkDockAlignment({
    composer: { left: 0, right: 0, width: 0 },
    docks: [{ name: 'quickstart', left: 16, right: 367, width: 351 }],
  })
  assert.equal(missingComposer.ok, false)
  assert.ok(missingComposer.problems.some(p => /composer/i.test(p)))

  const noDocks = checkDockAlignment({ composer: { left: 16, right: 367, width: 351 }, docks: [] })
  assert.equal(noDocks.ok, false)
})

test('evaluatePopoverBounds enforces safe viewport margins and catches left/right clipping (BUG-629)', () => {
  const clean = checkPopoverBounds({
    viewportWidth: 390,
    popovers: [
      { name: 'pace-menu', left: 180, right: 360, width: 180 },
      { name: 'header-popover', left: 12, right: 272, width: 260 },
    ],
  })
  assert.equal(clean.ok, true, JSON.stringify(clean.problems))

  const clippedLeft = checkPopoverBounds({
    viewportWidth: 390,
    popovers: [{ name: 'header-popover', left: -24, right: 236, width: 260 }],
  })
  assert.equal(clippedLeft.ok, false)
  assert.ok(clippedLeft.problems.some(p => /header-popover.*clips left/i.test(p)), JSON.stringify(clippedLeft.problems))

  const clippedRight = checkPopoverBounds({
    viewportWidth: 390,
    popovers: [{ name: 'doc-actions-menu', left: 220, right: 398, width: 178 }],
  })
  assert.equal(clippedRight.ok, false)
  assert.ok(clippedRight.problems.some(p => /doc-actions-menu.*clips right/i.test(p)), JSON.stringify(clippedRight.problems))
})

test('evaluateErrorVisibility catches hidden/collapsed/clipped alert banners and passes visible banners', () => {
  const clean = checkErrorVisibility({
    viewportWidth: 390,
    viewportHeight: 820,
    alerts: [{ label: '.bsim-state--error', left: 16, right: 374, top: 80, bottom: 132, width: 358, height: 52, display: 'block', visibility: 'visible', opacity: 1, text: 'Connection failed' }],
  })
  assert.equal(clean.ok, true, JSON.stringify(clean.problems))

  const missing = checkErrorVisibility({ alerts: [] })
  assert.equal(missing.ok, false)

  const hidden = checkErrorVisibility({
    viewportWidth: 390,
    viewportHeight: 820,
    alerts: [{ label: 'hidden-err', left: 16, right: 200, top: 20, bottom: 50, width: 184, height: 30, display: 'none', visibility: 'visible', opacity: 1, text: 'Invisible' }],
  })
  assert.equal(hidden.ok, false)
  assert.ok(hidden.problems.some(p => /hidden via style/.test(p)))
})

test('evaluateInteractiveNesting fails when nested interactive elements exist and passes when empty', () => {
  assert.equal(checkInteractiveNesting([]).ok, true)
  const nested = checkInteractiveNesting([{ childTag: 'button', ancestorTag: 'button', label: 'Chip' }])
  assert.equal(nested.ok, false)
  assert.ok(nested.problems.some(p => /<button> inside <button>/.test(p)))
})

// BUG-766 regression
test('a list card that an unbreakable token widened is reported, a contained one is not', () => {
  // The matrix Cases card holds a 400-character question; the CSS keeps the track
  // at minmax(0,1fr) and the row at min-width:0, so the card must not overflow.
  const contained = evaluateCardOverflow([
    { id: 'matrix-cases', clientWidth: 480, scrollWidth: 480 },
    { id: 'matrix-brief', clientWidth: 480, scrollWidth: 479 },
  ])
  assert.deepEqual(contained, { ok: true, overflowing: [] })

  const widened = evaluateCardOverflow([{ id: 'matrix-cases', clientWidth: 480, scrollWidth: 4020 }])
  assert.equal(widened.ok, false, 'one unbreakable token must be reported')
  assert.deepEqual(widened.overflowing, ['matrix-cases'])
})
