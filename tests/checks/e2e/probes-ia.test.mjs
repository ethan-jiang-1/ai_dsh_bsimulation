import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EN } from '../../../packages/bizsim-pack/src/client/dictionaries-en.mjs';

const readProbe = (name) => fs.readFileSync(new URL(`../../../probes/e2e/${name}`, import.meta.url), 'utf8');

test('journey and cockpit-shot probes target unified Cases panellist and BizSim SegmentedTabs', () => {
  const journey = readProbe('journey.mjs');
  const shot = readProbe('cockpit-shot.mjs');
  const readme = readProbe('README.md');

  // Retired four-tab right-sidebar labels must not gate boot or tab navigation
  assert.doesNotMatch(journey, /'BizSim Cockpit',\s*'案件',\s*'推演过程',\s*'推演设置'/, 'journey J1 must target unified BizSim IA rather than retired four right tabs');
  assert.doesNotMatch(journey, /focusTab\('BizSim Cockpit'\)/, 'journey must open unified BizSim tab instead of retired BizSim Cockpit title');
  assert.doesNotMatch(journey, /focusTab\('推演过程'\)|focusTab\('推演设置'\)/, 'journey must switch sections via SegmentedTabs rather than retired top tabs');
  assert.match(journey, /\.bsim-seg-tab/, 'journey switches Brief/Process/Settings via .bsim-seg-tab');
  assert.match(journey, /'BizSim'/, 'journey references unified BizSim tab title');

  assert.doesNotMatch(shot, /'BizSim Cockpit'/, 'cockpit-shot must not reference retired BizSim Cockpit label');
  assert.match(shot, /\.bsim-seg-tab/, 'cockpit-shot clicks .bsim-seg-tab for brief/process/settings sections');

  assert.doesNotMatch(readme, /right-pane guide[\s\S]{0,80}guide's Cases row/, 'README must reflect left-sidebar Cases panellist instead of right-pane Cases guide row');
});

test('dom-replay en copy matches dictionary recommendation.no_go and includes theme radius and dark tokens', () => {
  const domReplay = readProbe('dom-replay.mjs');

  assert.equal(EN['recommendation.no_go'], 'No-go');
  assert.doesNotMatch(domReplay, /visible\.includes\('No go'\)/, 'dom-replay --locale en must not assert retired unhyphenated No go');
  assert.match(domReplay, /visible\.includes\('No-go'\)/, 'dom-replay --locale en checks No-go matching dictionaries-en');
  assert.match(domReplay, /--dsw-radius-md/, 'dom-replay THEME defines radius tokens for surface fidelity');
  assert.match(domReplay, /--dsw-alias-bg-module-platform/, 'dom-replay THEME defines module-platform surface token');
  assert.match(domReplay, /--dsw-alias-state-business-primary/, 'dom-replay THEME defines state-business-primary token');
  assert.match(domReplay, /--dark/, 'dom-replay supports --dark theme replay matrix');
});

test('e2e probes handle auto-opened right tabs, scoped BizSim focus, and .bsim-cases-page', () => {
  const pageReplay = readProbe('page-replay.mjs');
  const journey = readProbe('journey.mjs');
  const shot = readProbe('cockpit-shot.mjs');

  // page-replay must handle an already-open Start or BizSim right-sidebar tab when data-dockkit-add-tab is hidden
  assert.doesNotMatch(
    pageReplay,
    /const addTabHit = await evaluate\([\s\S]{0,220}!\s*addTabHit\.clicked\)\s*\{\s*throw new Error\('the pane add-tab button/,
    'page-replay must not unconditionally fail when data-dockkit-add-tab is absent due to auto-opened right tabs',
  );
  assert.match(
    pageReplay,
    /\[data-sidebar-right-tab\][\s\S]{0,400}data-dockkit-add-tab|data-dockkit-add-tab[\s\S]{0,400}\[data-sidebar-right-tab\]/,
    'page-replay checks open right-sidebar tabs alongside data-dockkit-add-tab',
  );
  assert.match(pageReplay, /window\.innerWidth/, 'page-replay scopes guide clicks to the right pane');

  // journey must scope BizSim tab/guide selection to the right pane and read .bsim-cases-page
  assert.match(journey, /\[data-sidebar-right-tab\]/, 'journey checks [data-sidebar-right-tab] when focusing tabs');
  assert.match(journey, /window\.innerWidth/, 'journey scopes focusTab clicks to the right pane away from left brand chrome');
  assert.match(journey, /\.bsim-segmented \[role="tab"\]/, 'journey targets native DSH SegmentedTabs [role="tab"] alongside .bsim-seg-tab fallback');
  assert.match(
    journey,
    /shellText\(kind\)[\s\S]{0,240}\.bsim-cases-page/,
    'journey shellText queries .bsim-cases-page for cases container',
  );

  // cockpit-shot must target [data-sidebar-right-tab] / right pane rather than bare document scan for BizSim
  assert.doesNotMatch(shot, /'BizSim Cockpit'/, 'cockpit-shot still avoids retired BizSim Cockpit literal');
  assert.match(shot, /\[data-sidebar-right-tab\]/, 'cockpit-shot locates right-sidebar tabs via [data-sidebar-right-tab]');
  assert.match(shot, /data-sidebar-right-guide-entry="bizsim-cockpit"/, 'cockpit-shot targets the explicit right-sidebar BizSim guide entry instead of middle-pane BizSim Lead chip');
  assert.match(shot, /\.bsim-segmented \[role="tab"\]/, 'cockpit-shot targets native DSH SegmentedTabs [role="tab"] alongside .bsim-seg-tab fallback');
  assert.match(shot, /window\.innerWidth/, 'cockpit-shot scopes BizSim guide entry clicks to the right pane');
});
