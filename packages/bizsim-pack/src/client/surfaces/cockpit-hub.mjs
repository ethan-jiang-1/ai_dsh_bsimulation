// Client module: surfaces/cockpit-hub.js.

import { React } from '../react.mjs';
import { DshSegmentedTabs } from '../dsh-primitives.mjs';
import { SurfaceHeader } from '../primitives.mjs';
import { CockpitShell } from '../shell.mjs';
import { tr } from '../style.mjs';
import { Brief } from './brief.mjs';
import { ProcessTab } from './process.mjs';
import { SettingsTab } from './settings.mjs';

var HUB_SECTIONS = ['brief', 'process', 'settings'];

export function normalizeHubSection(value) {
  var raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return HUB_SECTIONS.indexOf(raw) >= 0 ? raw : 'brief';
}

function readNavigation(props, tabInfo) {
  var tabNav = tabInfo && tabInfo.tab && tabInfo.tab.navigation ? tabInfo.tab.navigation : null;
  var directNav = props && props.navigation ? props.navigation : null;
  var params = (tabNav && tabNav.params) || (directNav && directNav.params) || (props && props.params) || null;
  var rawSection = (params && params.section) || (props ? props.section : null);
  var revision = tabNav && tabNav.revision !== undefined
    ? tabNav.revision
    : (directNav && directNav.revision !== undefined ? directNav.revision : undefined);
  return {
    explicit: Boolean(rawSection),
    section: normalizeHubSection(rawSection),
    revision: revision,
  };
}

/**
 * Unified right-sidebar BizSim workbench consolidating Brief, Process, and
 * Settings behind native DSH SegmentedTabs so Start-page card count stays <= 4.
 */
export function CockpitHub(props) {
  var t = props.t || function (key) { return key; };
  var tabInfo = typeof props.useTabInfo === 'function' ? props.useTabInfo() : null;
  var nav = readNavigation(props, tabInfo);
  var state = React.useState(nav.section);
  var section = state[0];
  var setSection = state[1];

  React.useEffect(function () {
    if (nav.explicit || nav.revision !== undefined) {
      setSection(nav.section);
    }
  }, [nav.explicit, nav.section, nav.revision]);

  var items = [
    { value: 'brief', label: tr(t, 'hub.brief'), id: 'bsim-hub-tab-brief', panelId: 'bsim-hub-panel-brief' },
    { value: 'process', label: tr(t, 'process.title'), id: 'bsim-hub-tab-process', panelId: 'bsim-hub-panel-process' },
    { value: 'settings', label: tr(t, 'settings.title'), id: 'bsim-hub-tab-settings', panelId: 'bsim-hub-panel-settings' },
  ];

  var childProps = Object.assign({}, props, { embedded: true });
  var activePanel = section === 'process'
    ? React.createElement(ProcessTab, childProps)
    : section === 'settings'
      ? React.createElement(SettingsTab, childProps)
      : React.createElement(Brief, childProps);

  return React.createElement(CockpitShell, {
    kind: 'cockpit',
    header: React.createElement(SurfaceHeader, {
      t: t,
      title: tr(t, 'tab.title'),
      level: section === 'brief' ? tr(t, 'hub.brief') : section === 'process' ? tr(t, 'process.title') : tr(t, 'settings.title'),
      locale: props.locale,
    }),
    children: React.createElement('div', { className: 'bsim-hub' },
      React.createElement('div', { className: 'bsim-segmented' },
        React.createElement(DshSegmentedTabs, {
          items: items,
          value: section,
          onChange: setSection,
          label: tr(t, 'tab.title'),
        })),
      React.createElement('div', {
        role: 'tabpanel',
        id: 'bsim-hub-panel-' + section,
        'aria-labelledby': 'bsim-hub-tab-' + section,
      }, activePanel)),
  });
}
