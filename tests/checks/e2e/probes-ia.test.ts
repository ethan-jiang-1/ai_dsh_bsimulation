import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { EN } from '../../../packages/bizsim-pack/src/client/contract/dictionaries-en.ts'

const readProbe = (name: string): string => fs.readFileSync(new URL(`../../../probes/e2e/${name}`, import.meta.url), 'utf8')

test('journey and cockpit-shot probes target unified Cases panellist and BizSim SegmentedTabs', () => {
  const journey = readProbe('journey.ts')
  const shot = readProbe('cockpit-shot.ts')
  const readme = readProbe('README.md')

  // Retired four-tab right-sidebar labels must not gate boot or tab navigation
  assert.doesNotMatch(journey, /'BizSim Cockpit',\s*'案件',\s*'推演过程',\s*'推演设置'/, 'journey J1 must target unified BizSim IA rather than retired four right tabs')
  assert.doesNotMatch(journey, /focusTab\('BizSim Cockpit'\)/, 'journey must open unified BizSim tab instead of retired BizSim Cockpit title')
  assert.doesNotMatch(journey, /focusTab\('推演过程'\)|focusTab\('推演设置'\)/, 'journey must switch sections via SegmentedTabs rather than retired top tabs')
  assert.match(journey, /\.bsim-seg-tab/, 'journey switches Brief/Process/Settings via .bsim-seg-tab')
  assert.match(journey, /'BizSim'/, 'journey references unified BizSim tab title')

  assert.doesNotMatch(shot, /'BizSim Cockpit'/, 'cockpit-shot must not reference retired BizSim Cockpit label')
  assert.match(shot, /\.bsim-seg-tab/, 'cockpit-shot clicks .bsim-seg-tab for brief/process/settings sections')

  assert.doesNotMatch(readme, /right-pane guide[\s\S]{0,80}guide's Cases row/, 'README must reflect left-sidebar Cases panellist instead of right-pane Cases guide row')
})

test('dom-replay en copy matches dictionary recommendation.no_go and includes theme radius and dark tokens', () => {
  const domReplay = readProbe('dom-replay.ts')

  assert.equal(EN['recommendation.no_go'], 'No-go')
  assert.doesNotMatch(domReplay, /visible\.includes\('No go'\)/, 'dom-replay --locale en must not assert retired unhyphenated No go')
  assert.match(domReplay, /visible\.includes\('No-go'\)/, 'dom-replay --locale en checks No-go matching dictionaries-en')
  assert.match(domReplay, /--dsw-radius-md/, 'dom-replay THEME defines radius tokens for surface fidelity')
  assert.match(domReplay, /--dsw-alias-bg-module-platform/, 'dom-replay THEME defines module-platform surface token')
  assert.match(domReplay, /--dsw-alias-state-business-primary/, 'dom-replay THEME defines state-business-primary token')
  assert.match(domReplay, /--dark/, 'dom-replay supports --dark theme replay matrix')
})

test('e2e probes handle auto-opened right tabs, scoped BizSim focus, and .bsim-cases-page', () => {
  const pageReplay = readProbe('page-replay.ts')
  const journey = readProbe('journey.ts')
  const shot = readProbe('cockpit-shot.ts')

  // page-replay must handle an already-open Start or BizSim right-sidebar tab when data-dockkit-add-tab is hidden
  assert.doesNotMatch(
    pageReplay,
    /const addTabHit = await evaluate\([\s\S]{0,220}!\s*addTabHit\.clicked\)\s*\{\s*throw new Error\('the pane add-tab button/,
    'page-replay must not unconditionally fail when data-dockkit-add-tab is absent due to auto-opened right tabs',
  )
  assert.match(
    pageReplay,
    /\[data-sidebar-right-tab\][\s\S]{0,400}data-dockkit-add-tab|data-dockkit-add-tab[\s\S]{0,400}\[data-sidebar-right-tab\]/,
    'page-replay checks open right-sidebar tabs alongside data-dockkit-add-tab',
  )
  assert.match(pageReplay, /window\.innerWidth/, 'page-replay scopes guide clicks to the right pane')

  // journey must scope BizSim tab/guide selection to the right pane and read .bsim-cases-page
  assert.match(journey, /\[data-sidebar-right-tab\]/, 'journey checks [data-sidebar-right-tab] when focusing tabs')
  assert.match(journey, /window\.innerWidth/, 'journey scopes focusTab clicks to the right pane away from left brand chrome')
  assert.match(journey, /\.bsim-segmented \[role="tab"\]/, 'journey targets native DSH SegmentedTabs [role="tab"] alongside .bsim-seg-tab fallback')
  assert.match(
    journey,
    /shellText\(kind(?:: string)?\)[\s\S]{0,240}\.bsim-cases-page/,
    'journey shellText queries .bsim-cases-page for cases container',
  )

  // cockpit-shot must target [data-sidebar-right-tab] / right pane rather than bare document scan for BizSim
  assert.doesNotMatch(shot, /'BizSim Cockpit'/, 'cockpit-shot still avoids retired BizSim Cockpit literal')
  assert.match(shot, /\[data-sidebar-right-tab\]/, 'cockpit-shot locates right-sidebar tabs via [data-sidebar-right-tab]')
  assert.match(shot, /data-sidebar-right-guide-entry="bizsim-cockpit"/, 'cockpit-shot targets the explicit right-sidebar BizSim guide entry instead of middle-pane BizSim Lead chip')
  assert.match(shot, /\.bsim-segmented \[role="tab"\]/, 'cockpit-shot targets native DSH SegmentedTabs [role="tab"] alongside .bsim-seg-tab fallback')
  assert.match(shot, /window\.innerWidth/, 'cockpit-shot scopes BizSim guide entry clicks to the right pane')
})

test('journey J4/J5/J9/J13 selectors and cockpit-shot run-path workspace resolution match HEAD', () => {
  const journey = readProbe('journey.ts')
  const shot = readProbe('cockpit-shot.ts')

  const j4 = journey.slice(journey.indexOf("id: 'J4'"), journey.indexOf("id: 'J5'"))
  const j5 = journey.slice(journey.indexOf("id: 'J5'"), journey.indexOf("id: 'J6'"))
  const blocks: Array<[string, string]> = [['J4', j4], ['J5', j5]]
  for (const [label, block] of blocks) {
    assert.match(block, /\.bsim-doc-actions/, `${label} excludes read-only .bsim-doc-actions evidence buttons when counting HITL answer controls`)
    assert.match(block, /aria-expanded/, `${label} excludes AskOptions fold toggle when counting HITL answer controls`)
    assert.doesNotMatch(
      block,
      /querySelectorAll\('\[data-bizsim-shell="cockpit"\] \.bsim-doc button'\)\.length/,
      `${label} must not treat read-only evidence/fold buttons as HITL answer controls`,
    )
  }

  const j9 = journey.slice(journey.indexOf("id: 'J9'"), journey.indexOf("id: 'J10'"))
  assert.match(j9, /!href/, 'J9 asserts FinalLink omits symlinked FINAL deliverable')
  assert.match(j9, /\/bizsim\/final\?/, 'J9 probes /bizsim/final directly to verify server 400 symlink-final refusal')
  assert.match(j9, /symlink-final/, 'J9 checks symlink-final refusal code')

  const j13 = journey.slice(journey.indexOf("id: 'J13'"), journey.indexOf("id: 'J15'"))
  assert.doesNotMatch(j13, /clickExact\(target\.label\)/, 'J13 must not rely on bare exact text match when pace radio labels include em-dash hints')
  assert.match(j13, /role="radio"/, 'J13 targets accessible card-radio controls')
  assert.match(j13, /data-field="pace"/, 'J13 targets pace option via data-field="pace" inside .bsim-choice')
  assert.match(j13, /\.bsim-choice/, 'J13 selects pace option via .bsim-choice container')

  assert.match(shot, /path\.basename\(path\.dirname\(workspace\)\)\s*===\s*'runs'/, 'cockpit-shot resolves parent project workspace when --workspace points inside runs/<slug>')
  assert.match(shot, /throw new Error\([^)]*(?:picked|workspace|sidebar|cases|bizsim|decision|detail)/i, 'cockpit-shot fails loudly instead of exiting 0 when required navigation fails')
})
