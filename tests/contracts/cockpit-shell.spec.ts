import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Children, createElement, isValidElement, type ReactElement } from 'react'
import { at } from '../helpers/paths.ts'
import { loadClientBundle } from '../helpers/client-bundle.ts'
import { SURFACE_CSS as SOURCE_SURFACE_CSS } from '../../packages/bizsim-pack/src/client/contract/shell.tsx'

// The bundle is a browser module; evaluate the loader wrapper with a React stub
// that records elements. The shell is a pure function, so the test can render it
// without hooks.
const loadBundle = () => loadClientBundle()

test('the cockpit shell fills the pane and owns its scroll', () => {
  const { exported } = loadBundle()
  assert.equal(typeof exported.CockpitShell, 'function', 'the bundle must export CockpitShell')
  const shell = exported.SHELL
  assert.ok(shell, 'the bundle must export the shell styles')
  assert.equal(shell.root.height, '100%')
  assert.equal(shell.root.minHeight, 0)
  assert.equal(shell.root.display, 'flex')
  assert.equal(shell.root.flexDirection, 'column')
  assert.equal(shell.header.flex, '0 0 38px')
  assert.equal(shell.header.height, '38px')
  assert.equal(shell.body.flex, '1 1 auto')
  assert.equal(shell.body.minHeight, 0)
  assert.equal(shell.body.overflowY, 'auto')
  assert.equal(shell.body.overscrollBehavior, 'contain')
  assert.equal(shell.body.scrollbarGutter, 'stable')
  assert.equal(shell.content.maxWidth, 720)
  assert.equal(shell.content.margin, '0 auto')
  assert.match(String(shell.content.padding), /16px/)
  assert.equal(shell.content.boxSizing, 'border-box')
})

test('the cockpit shell renders a fixed header and a scrolling body', () => {
  const { exported } = loadBundle()
  const raw = exported.CockpitShell({
    kind: 'cases',
    header: createElement('header-stub'),
    children: createElement('body-stub'),
  }) as ReactElement<Record<string, unknown>>
  assert.ok(isValidElement(raw))
  assert.equal(raw.type, 'div')
  assert.equal(raw.props['data-bizsim-shell'], 'cases')
  assert.equal(raw.props.style, exported.SHELL.root)
  const [header, body] = Children.toArray(raw.props.children as React.ReactNode) as ReactElement<Record<string, unknown>>[]
  assert.ok(header && body, 'the shell must render header and body')
  assert.equal(header.props.style, exported.SHELL.header)
  assert.equal(body.props.style, exported.SHELL.body)
  assert.equal(body.props['data-bizsim-body'], '')
  const content = Children.toArray(body.props.children as React.ReactNode)[0] as ReactElement<Record<string, unknown>>
  assert.ok(content, 'the body must render its content wrapper')
  assert.equal(content.props.style, exported.SHELL.content)
  const inner = Children.toArray(content.props.children as React.ReactNode)[0] as ReactElement<Record<string, unknown>>
  assert.ok(inner, 'the content wrapper must render its child')
  assert.equal(inner.type, 'body-stub')
})

test('both sidebar tab bodies render through the shell', () => {
  const { source } = loadBundle()
  const uses = [...source.matchAll(/jsx(?:s)?\)\(CockpitShell/g)]
  assert.equal(uses.length, 4, 'CockpitHub, Brief, Process, and Settings must render through CockpitShell')
  assert.doesNotMatch(source, /padding:\s*0\b[^}]*\}\s*,\s*React\.createElement\('div'/, 'the tab root must not render with zero inset')
})

test('segmented tabs stay single-line and SurfaceHeader title wraps cleanly under narrow split pane', () => {
  const { exported } = loadBundle()
  const SURFACE_CSS = exported.SURFACE_CSS
  assert.doesNotMatch(
    SURFACE_CSS,
    /\.bsim-segmented\s+\[role="tablist"\][^}]*display:\s*flex/s,
    'SegmentedTabs role=tablist must preserve DSH native CSS Grid geometry without display:flex override',
  )
  assert.doesNotMatch(
    SURFACE_CSS,
    /\.bsim-segmented\s+\[role="tab"\][^}]*flex-shrink:\s*0/s,
    'SegmentedTabs role=tab must not inject flex-shrink:0 over Grid tracks',
  )
  assert.match(
    SURFACE_CSS,
    /\.bsim-segmented\s+\[role="tab"\][^}]*white-space:\s*nowrap[^}]*min-width:\s*0/s,
    'SegmentedTabs role=tab keeps compact single-line ellipsis inside equal-width Grid columns',
  )
  assert.match(
    SURFACE_CSS,
    /\.bsim-header-id\s*>\s*svg[^}]*flex-shrink:\s*0/s,
    'SurfaceHeader mark SVG must not collapse in narrow split panes',
  )
  assert.match(
    SURFACE_CSS,
    /\.bsim-header-title[^}]*flex-shrink:\s*0/s,
    'SurfaceHeader title must not truncate short localized headings like 过程 to 过..',
  )
  assert.doesNotMatch(
    SURFACE_CSS,
    /\.bsim-header-title[^}]*text-overflow:\s*ellipsis/,
    'SurfaceHeader title must stay readable instead of ellipsizing short titles',
  )
  assert.match(
    SURFACE_CSS,
    /\.bsim-choice-grid[^}]*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s,
    'Settings choices use a compact two-column card grid matching the prototype',
  )
  assert.match(
    SURFACE_CSS,
    /\.bsim-case\s*\{[^}]*background:\s*transparent/s,
    'Cases rows use borderless transparent idle background aligning with ui-schedule',
  )
})

test('the bundle hides non-BizSim Web UI chrome rows whose IDs exist in upstream web-app', () => {
  const patch = fs.readFileSync(at('packages/bizsim-pack/cordis.patch.yml'), 'utf8')
  const upstreamWebApp = fs.readFileSync(
    at('vendor/dsh/packages/bundle/web-app/cordis.patch.yml'),
    'utf8',
  )
  const hiddenChromeIds = [
    'ui-plugin-manager',
    'ui-schedule',
    'entry-customization',
    'ui-sidebar-terminal',
  ]
  for (const id of hiddenChromeIds) {
    assert.match(
      patch,
      new RegExp(`^- id: ${id}\\n  disabled: true$`, 'm'),
      `cordis.patch.yml must disable non-BizSim Web UI chrome row ${id}`,
    )
    assert.match(
      upstreamWebApp,
      new RegExp(`\\bid:\\s*${id}\\b`),
      `upstream web-app bundle must still define ${id} so the disable patch does not silently drift`,
    )
  }
})

// BUG-433 regression
test('narrow composer toolbar wraps conversation.input.left controls cleanly without horizontal overflow', () => {
  assert.match(
    SOURCE_SURFACE_CSS,
    /\[data-composer-card\]\s+div:has\(>\s*\[data-slot="conversation\.input\.left"\]\)\s*\{[^}]*flex-wrap:\s*wrap[^}]*max-width:\s*100%/s,
    'composer toolbar holding conversation.input.left must allow wrapping within 100% card width on 390px viewports',
  )
  assert.match(
    SOURCE_SURFACE_CSS,
    /\.bsim-entry-split\s*\{[^}]*max-width:\s*100%/s,
    'bsim-entry-split must bound max-width so narrow viewports cannot overflow composer card',
  )
})

test('layout anti-crush, mobile detail padding, hero keep-all wrap, and token-only WCAG AA contrast rules stay intact', () => {
  const studioCss = fs.readFileSync(at('packages/bizsim-pack/src/client/contract/studio.css'), 'utf8')
  assert.match(
    SOURCE_SURFACE_CSS,
    /\.bsim-header-id\s+\.bsim-tag\s*\{[^}]*flex-shrink:\s*0/s,
    'SurfaceHeader status tag must not crush in split panes (UI-02)',
  )
  assert.match(
    SOURCE_SURFACE_CSS,
    /\.bsim-dock-title\s*\{[^}]*flex-wrap:\s*wrap/s,
    'CaseProgressDock title row must wrap cleanly instead of clipping badges (UI-01)',
  )
  assert.match(
    SOURCE_SURFACE_CSS,
    /\.bsim-turn-meta\s*>\s*svg\s*\{[^}]*flex-shrink:\s*0/s,
    'DeliverableTurnCard brand mark must not crush (UI-14)',
  )
  assert.match(
    SOURCE_SURFACE_CSS,
    /@media\s*\(max-width:\s*820px\)\s*\{[\s\S]*?\.bsim-cases-detail\s*\{[^}]*padding:\s*12px/,
    'Mobile Cases detail pane must retain breathing padding (UI-15)',
  )
  assert.match(
    SOURCE_SURFACE_CSS,
    /\.bsim-hero-brand-subtitle\s*\{[^}]*word-break:\s*keep-all/s,
    'Hero subtitle must avoid mid-word splits (UI-15)',
  )
  assert.doesNotMatch(
    SOURCE_SURFACE_CSS,
    /#[0-9a-fA-F]{3,8}\b/,
    'surface.css must contain zero hardcoded hex colors (R-042)',
  )
  assert.doesNotMatch(
    studioCss,
    /#[0-9a-fA-F]{3,8}\b/,
    'studio.css must contain zero hardcoded hex colors (R-042)',
  )
  assert.match(
    SOURCE_SURFACE_CSS,
    /\.bsim-tag--success\s*\{[^}]*color-mix\(/s,
    'success tag text uses color-mix with label-primary for WCAG AA contrast (UI-16)',
  )
  assert.match(
    studioCss,
    /\.bsim-kpi-status--warn\s*\{[^}]*--dsw-alias-state-warn-label/s,
    'warn KPI status uses warn-label token for readable contrast (UI-16)',
  )
})
