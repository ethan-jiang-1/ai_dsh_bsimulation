// Client module: surfaces/quickstart.js.

import { React } from '../react.mjs';
import { bump, createGeneration } from '../async-guard.mjs';
import { DshButton, dshIcon } from '../dsh-primitives.mjs';
import { BizSimMark } from '../helpers.mjs';
import { cwdKey, onStoreReset, useProjection } from '../store.mjs';
import { tr } from '../style.mjs';

var dismissedBySession = {};
var resolvedHostDefaultPreset;
var hostDefaultPending = null;
var hostDefaultListeners = [];
var optionalRemote = null;
var quickstartGeneration = createGeneration();

export function resetQuickstartState() {
  bump(quickstartGeneration);
  dismissedBySession = {};
  resolvedHostDefaultPreset = undefined;
  hostDefaultPending = null;
  hostDefaultListeners = [];
  optionalRemote = null;
}

export function setOptionalRemote(remote) {
  optionalRemote = remote || null;
  if (optionalRemote && resolvedHostDefaultPreset === undefined) {
    readHostDefaultPreset(optionalRemote);
  }
}

onStoreReset(resetQuickstartState);

function notifyDefaultResolved() {
  var list = hostDefaultListeners.slice();
  list.forEach(function (fn) { fn(); });
}

function readHostDefaultPreset(remote) {
  if (resolvedHostDefaultPreset !== undefined) return resolvedHostDefaultPreset;
  if (!remote || !remote.agentPresets || typeof remote.agentPresets.list !== 'function') return undefined;
  if (!hostDefaultPending) {
    var generation = quickstartGeneration.value;
    hostDefaultPending = Promise.resolve(remote.agentPresets.list())
      .then(function (res) {
        if (generation !== quickstartGeneration.value) return;
        hostDefaultPending = null;
        var presets = res && res.ok && res.value && Array.isArray(res.value.presets) ? res.value.presets : [];
        var def = presets.find(function (item) { return item && item.isDefault; });
        resolvedHostDefaultPreset = def && def.id ? String(def.id) : '';
        notifyDefaultResolved();
      })
      .catch(function (err) {
        if (generation !== quickstartGeneration.value) return;
        hostDefaultPending = null;
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('bizsim: agentPresets default fallback', err);
        }
        resolvedHostDefaultPreset = '';
        notifyDefaultResolved();
      });
  }
  return undefined;
}

var SCENARIO_KEYS = ['expansion', 'pricing', 'channel'];

export function QuickstartDock(props) {
  var t = props.t || function (k) { return k; };
  var tickState = React.useState(0);
  var setTick = tickState[1];
  var sid = props.sessionId || (props.session && (props.session.sessionId || props.session.id)) || '';

  var hookSession = typeof props.useSessions === 'function'
    ? props.useSessions(function (state) {
      return sid && state && state.byId ? state.byId[sid] : null;
    })
    : null;
  var hookDraft = typeof props.useInput === 'function'
    ? props.useInput(function (state) { return state ? state.draft : undefined; })
    : undefined;
  var hookPreset = typeof props.useProjection === 'function'
    ? props.useProjection('agentPreset')
    : undefined;

  var cwd = (hookSession && hookSession.cwd) || (props.session && props.session.cwd) || props.cwd;
  var view = useProjection(cwdKey({ sessionId: sid, cwd: cwd }, cwd));

  React.useEffect(function () {
    var fn = function () { setTick(function (v) { return v + 1; }); };
    hostDefaultListeners.push(fn);
    return function () {
      hostDefaultListeners = hostDefaultListeners.filter(function (item) { return item !== fn; });
    };
  }, []);

  var isBlank = Boolean((props.session && props.session.blank === true) || (hookSession && hookSession.blank === true));
  if (!isBlank) return null;
  if (sid && dismissedBySession[sid]) return null;
  if (view && view.data && view.data.run && !view.data.error) return null;

  var draft = props.input && typeof props.input.draft === 'string'
    ? props.input.draft
    : (typeof hookDraft === 'string' ? hookDraft : '');
  if (String(draft).trim() !== '') return null;

  var preset = (hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset)
    || (props.session && props.session.projectionValues && props.session.projectionValues.agentPreset)
    || (typeof hookPreset === 'string' && hookPreset ? hookPreset : undefined);
  if (typeof preset === 'string' && preset) {
    if (preset !== 'lead') return null;
  } else {
    var remote = props.remote || (typeof props.resolveRemote === 'function' ? props.resolveRemote() : null) || optionalRemote;
    var hostDef = props.hostDefaultPreset !== undefined
      ? props.hostDefaultPreset
      : readHostDefaultPreset(remote);
    if (hostDef !== 'lead') return null;
  }

  var canDraft = Boolean(props.inputActions && typeof props.inputActions.setDraft === 'function');
  if (!canDraft) return null;

  return React.createElement('section', {
    className: 'bsim-quickstart',
    'aria-label': tr(t, 'quickstart.title'),
  },
  React.createElement('div', { className: 'bsim-quickstart-head' },
    React.createElement('span', { className: 'bsim-quickstart-title' },
      React.createElement(BizSimMark, { size: 14 }),
      React.createElement('strong', null, tr(t, 'quickstart.title')),
      React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'quickstart.bpHint'))),
    React.createElement(DshButton, {
      variant: 'ghost',
      size: 'sm',
      'aria-label': tr(t, 'quickstart.dismiss'),
      onClick: function () {
        if (sid) dismissedBySession[sid] = true;
        setTick(function (v) { return v + 1; });
      },
    }, dshIcon('IconCloseOutlineRegular', { size: 14 }) || tr(t, 'quickstart.dismiss'))),
  React.createElement('div', { className: 'bsim-quickstart-pills' },
    SCENARIO_KEYS.map(function (key) {
      return React.createElement(DshButton, {
        key: key,
        variant: 'outline',
        size: 'sm',
        className: 'bsim-pill',
        onClick: function () {
          props.inputActions.setDraft(tr(t, 'quickstart.prompt.' + key));
        },
      }, tr(t, 'quickstart.pill.' + key));
    })));
}
