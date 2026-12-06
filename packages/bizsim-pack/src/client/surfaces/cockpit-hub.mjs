// Client module: surfaces/cockpit-hub.js.

import { React } from '../react.mjs';
import { DshButton, DshSegmentedTabs } from '../dsh-primitives.mjs';
import { toneForReadiness } from '../helpers.mjs';
import { SurfaceHeader } from '../primitives.mjs';
import { CockpitShell } from '../shell.mjs';
import { cwdKey, useProjection } from '../store.mjs';
import { tr } from '../style.mjs';
import { Brief } from './brief.mjs';
import { DecisionView } from './decision-studio.mjs';
import { ProcessTab } from './process.mjs';
import { SettingsTab } from './settings.mjs';

var HUB_SECTIONS = ['brief', 'decision', 'process', 'settings'];
var hubInstanceSeq = 0;

export function normalizeHubSection(value) {
  var raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return HUB_SECTIONS.indexOf(raw) >= 0 ? raw : 'brief';
}

function readNavigation(props, tabInfo) {
  var tabNav = tabInfo && tabInfo.tab && tabInfo.tab.navigation ? tabInfo.tab.navigation : null;
  var directNav = props && props.navigation ? props.navigation : null;
  var params = (tabNav && tabNav.params) || (directNav && directNav.params) || (props && props.params) || null;
  var rawSection = (params && params.section) || (props ? props.section : null);
  var revision = tabNav && tabInfo && tabNav.revision !== undefined
    ? tabNav.revision
    : (directNav && directNav.revision !== undefined ? directNav.revision : undefined);
  return {
    explicit: Boolean(rawSection),
    section: normalizeHubSection(rawSection),
    revision: revision,
  };
}

/**
 * Unified right-sidebar BizSim workbench keeping orthogonal primary tabs
 * (`Brief | Process`) while allowing `settings` (and blank readonly-viewer
 * `decision` where DSH hides main-canvas view tabs, BUG-549) only as explicit
 * secondary views with a one-click return bar.
 */
export function CockpitHub(props) {
  var t = props.t || function (key) { return key; };
  var tabInfo = typeof props.useTabInfo === 'function' ? props.useTabInfo() : null;
  var nav = readNavigation(props, tabInfo);
  var state = React.useState(nav.section);
  var section = state[0];
  var setSection = state[1];
  var sessionInfo = props.useSessions
    ? props.useSessions(function (s) {
      return s && s.byId ? s.byId[props.sessionId] : undefined;
    })
    : undefined;
  var cwd = sessionInfo ? sessionInfo.cwd : undefined;
  var isReadonlyViewer = Boolean((props.session && props.session.blank === true) || (sessionInfo && sessionInfo.blank === true));
  var proj = useProjection(cwdKey(props, cwd));
  var p = proj.data;
  var level = p && p.process && p.process.level ? tr(t, 'level.' + p.process.level, p.process.level) : null;
  var caseLabel = p && p.run
    ? (typeof p.run.question === 'string' && p.run.question.trim() ? p.run.question.trim() : p.run.id)
    : null;
  var readiness = p && p.readiness && p.readiness.state
    ? { label: tr(t, 'readiness.' + p.readiness.state, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
    : null;

  React.useEffect(function () {
    if (nav.explicit || nav.revision !== undefined) {
      setSection(nav.section);
    }
  }, [nav.explicit, nav.section, nav.revision]);

  var nativeId = typeof React.useId === 'function' ? React.useId() : null;
  var uid = React.useState(function () {
    hubInstanceSeq += 1;
    return nativeId || ('bsim-hub-' + hubInstanceSeq);
  })[0];
  var items = [
    { value: 'brief', label: tr(t, 'hub.brief'), id: uid + '-tab-brief', panelId: uid + '-panel-brief' },
    { value: 'process', label: tr(t, 'process.title'), id: uid + '-tab-process', panelId: uid + '-panel-process' },
  ];

  // Active non-blank sessions expose DSH's wide main-canvas Decision tab; only
  // blank readonly viewers (where DSH hides conversation view tabs) fall back
  // to secondary embedded DecisionView.
  var effectiveSection = section === 'decision' && !isReadonlyViewer ? 'brief' : section;
  var isSecondary = effectiveSection === 'settings' || effectiveSection === 'decision';
  var secondaryTitle = effectiveSection === 'decision' ? tr(t, 'view.decision') : tr(t, 'settings.title');
  var childProps = Object.assign({}, props, { embedded: true });
  var activePanel = effectiveSection === 'decision'
    ? React.createElement(DecisionView, Object.assign({}, childProps, { cwd: cwd }))
    : effectiveSection === 'process'
      ? React.createElement(ProcessTab, childProps)
      : effectiveSection === 'settings'
        ? React.createElement(SettingsTab, childProps)
        : React.createElement(Brief, childProps);

  return React.createElement(CockpitShell, {
    kind: 'cockpit',
    header: React.createElement(SurfaceHeader, {
      t: t,
      title: tr(t, 'tab.title'),
      level: [level, caseLabel].filter(Boolean).join(' · ') || null,
      readiness: readiness,
      asOf: p && p.run ? p.run.as_of : null,
      locale: props.locale,
    }),
    children: React.createElement('div', { className: 'bsim-hub' },
      isSecondary
        ? React.createElement('div', { className: 'bsim-hub-subbar' },
          React.createElement(DshButton, {
            variant: 'ghost',
            size: 'sm',
            onClick: function () { setSection('brief'); },
          }, tr(t, 'hub.backToBrief')),
          React.createElement('span', { className: 'bsim-hub-subbar-title' }, secondaryTitle))
        : React.createElement('div', { className: 'bsim-segmented' },
          React.createElement(DshSegmentedTabs, {
            items: items,
            value: effectiveSection,
            onChange: setSection,
            label: tr(t, 'tab.title'),
          })),
      isSecondary
        ? React.createElement('div', { role: 'region', 'aria-label': secondaryTitle }, activePanel)
        : React.createElement('div', {
          role: 'tabpanel',
          id: uid + '-panel-' + effectiveSection,
          'aria-labelledby': uid + '-tab-' + effectiveSection,
        }, activePanel)),
  });
}
