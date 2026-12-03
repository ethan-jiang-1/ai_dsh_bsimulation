// Client module: surfaces/quickstart.js.
// Executive Concierge intake strip on `conversation.input.dock` for blank Lead sessions.

import { React } from '../react.mjs';
import { bump, createGeneration } from '../async-guard.mjs';
import { DshButton, dshIcon } from '../dsh-primitives.mjs';
import { BizSimMark, useDefaultWorkspaceName } from '../helpers.mjs';
import { cwdKey, onStoreReset, useProjection } from '../store.mjs';
import { fill, tr } from '../style.mjs';
import { clearIntakeState, intakeErrorKey, isDshDefaultWorkspacePath, useIntakeState } from './intake-actions.mjs';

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

function hasExcelAttachment(attachments, draft) {
  if (Array.isArray(attachments) && attachments.some(function (att) {
    var name = att && (att.name || att.filename || att.fileName || att.path || '');
    return /\.(xlsx|xls|xlsm|xlsb|csv)$/i.test(String(name));
  })) {
    return true;
  }
  return /\b[^\s]+\.(xlsx|xls)\b/i.test(String(draft || ''));
}

function hasAnyAttachment(input, hookAttCount) {
  if (input && Array.isArray(input.attachments) && input.attachments.length > 0) return true;
  if (input && Array.isArray(input.attachmentIds) && input.attachmentIds.length > 0) return true;
  return typeof hookAttCount === 'number' && hookAttCount > 0;
}

function renderCueBanner(props) {
  var t = props.t;
  var intake = props.intake;
  var sid = props.sid;
  var isDefaultWs = props.isDefaultWs;
  var defaultWsName = props.defaultWsName;

  if (isDefaultWs && typeof props.onUseDefaultWorkspace === 'function') {
    return React.createElement('div', { className: 'bsim-intake-cue bsim-intake-cue--warn' },
      React.createElement('span', null, tr(t, 'intake.cue.defaultWorkspace')),
      React.createElement(DshButton, {
        variant: 'primary',
        size: 'sm',
        onClick: function () { props.onUseDefaultWorkspace(); },
      }, fill(tr(t, 'intake.switchWorkspace'), { name: defaultWsName })));
  }
  if (intake && intake.status === 'importing') {
    return React.createElement('div', { className: 'bsim-intake-cue' },
      React.createElement('span', null, tr(t, 'intake.importing')));
  }
  if (intake && intake.status === 'error') {
    var errKey = intakeErrorKey(intake.errorCode);
    var msg = errKey === 'intake.err.generic'
      ? fill(tr(t, errKey), { detail: intake.errorMessage || '' })
      : tr(t, errKey);
    return React.createElement('div', { className: 'bsim-intake-cue bsim-intake-cue--warn' },
      React.createElement('span', null, msg),
      React.createElement('div', { className: 'bsim-intake-actions' },
        intake.errorCode === 'dsh-default-workspace' && typeof props.onUseDefaultWorkspace === 'function'
          ? React.createElement(DshButton, {
            variant: 'primary',
            size: 'sm',
            onClick: function () { props.onUseDefaultWorkspace(); },
          }, fill(tr(t, 'intake.switchWorkspace'), { name: defaultWsName }))
          : null,
        React.createElement(DshButton, {
          variant: 'ghost',
          size: 'sm',
          onClick: function () { clearIntakeState(sid); },
        }, tr(t, 'intake.importClear'))));
  }
  if (intake && intake.status === 'ready' && intake.result) {
    var res = intake.result;
    var sum = res.summary || {};
    var parts = [fill(tr(t, 'intake.importReady'), { name: res.sourceName || '', converted: sum.converted || 0 })];
    if (sum.scannedPdf > 0) parts.push(fill(tr(t, 'intake.importScanned'), { count: sum.scannedPdf }));
    if (sum.skipped > 0) parts.push(fill(tr(t, 'intake.importSkipped'), { count: sum.skipped }));
    return React.createElement('div', { className: 'bsim-intake-cue bsim-intake-cue--ready' },
      React.createElement('span', null, parts.join(' · ')),
      React.createElement(DshButton, {
        variant: 'ghost',
        size: 'sm',
        onClick: function () { clearIntakeState(sid); },
      }, tr(t, 'intake.importClear')));
  }
  if (props.excelWarn) {
    return React.createElement('div', { className: 'bsim-intake-cue bsim-intake-cue--warn' },
      React.createElement('span', null, tr(t, 'intake.cue.excelWarn')));
  }
  if (props.hasDoc && !props.hasDraft) {
    return React.createElement('div', { className: 'bsim-intake-cue bsim-intake-cue--ready' },
      React.createElement('span', null, tr(t, 'intake.cue.docReady')));
  }
  if (props.hasDraft && !props.hasDoc) {
    return React.createElement('div', { className: 'bsim-intake-cue' },
      React.createElement('span', null, tr(t, 'intake.cue.ideaOnly')));
  }
  return null;
}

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
  var hookAttCount = typeof props.useInput === 'function'
    ? props.useInput(function (state) {
      if (!state) return 0;
      if (Array.isArray(state.attachments)) return state.attachments.length;
      if (Array.isArray(state.attachmentIds)) return state.attachmentIds.length;
      return 0;
    })
    : 0;
  var hookPreset = typeof props.useProjection === 'function'
    ? props.useProjection('agentPreset')
    : undefined;

  var cwd = (hookSession && hookSession.cwd) || (props.session && props.session.cwd) || props.cwd || '';
  var view = useProjection(cwdKey({ sessionId: sid, cwd: cwd }, cwd));
  var intake = useIntakeState(sid);
  var isDefaultWs = isDshDefaultWorkspacePath(cwd);
  var defaultWsName = useDefaultWorkspaceName(isDefaultWs);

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

  var draft = props.input && typeof props.input.draft === 'string'
    ? props.input.draft
    : (typeof hookDraft === 'string' ? hookDraft : '');
  var hasDraft = String(draft).trim() !== '';
  var hasDoc = hasAnyAttachment(props.input, hookAttCount) || Boolean(intake && intake.status === 'ready');
  var excelWarn = hasExcelAttachment(props.input && props.input.attachments, draft);
  var cueNode = renderCueBanner({
    t: t,
    intake: intake,
    sid: sid,
    isDefaultWs: isDefaultWs,
    defaultWsName: defaultWsName,
    onUseDefaultWorkspace: props.onUseDefaultWorkspace,
    excelWarn: excelWarn,
    hasDoc: hasDoc,
    hasDraft: hasDraft,
  });

  var showEmptyGuide = !hasDraft && !hasDoc && !isDefaultWs;
  if (!cueNode && !showEmptyGuide) return null;

  return React.createElement('section', {
    className: 'bsim-intake-strip',
    'aria-label': tr(t, 'intake.title'),
  },
  cueNode,
  showEmptyGuide
    ? React.createElement('div', { className: 'bsim-intake-row' },
      React.createElement('div', { className: 'bsim-intake-formats' },
        React.createElement(BizSimMark, { size: 14 }),
        React.createElement('span', null, tr(t, 'intake.singleHint')),
        typeof props.onImportFolder === 'function'
          ? React.createElement('span', null, tr(t, 'intake.folderHint'))
          : null,
        typeof props.onImportFolder === 'function'
          ? React.createElement(DshButton, {
            variant: 'outline',
            size: 'sm',
            onClick: function () {
              props.onImportFolder({ sessionId: sid, workspace: cwd, inputActions: props.inputActions });
            },
          }, dshIcon('IconFolderOutlineRegular', { size: 13 }) || null, tr(t, 'intake.importFolder'))
          : null),
      React.createElement(DshButton, {
        variant: 'ghost',
        size: 'sm',
        'aria-label': tr(t, 'quickstart.dismiss'),
        onClick: function () {
          if (sid) dismissedBySession[sid] = true;
          setTick(function (v) { return v + 1; });
        },
      }, dshIcon('IconCloseOutlineRegular', { size: 14 }) || tr(t, 'quickstart.dismiss')))
    : null,
  showEmptyGuide
    ? React.createElement('div', { className: 'bsim-intake-actions' },
      React.createElement(DshButton, {
        variant: 'outline',
        size: 'sm',
        className: 'bsim-pill',
        onClick: function () { props.inputActions.setDraft(tr(t, 'intake.draft.noDoc')); },
      }, tr(t, 'intake.action.noDoc')),
      React.createElement(DshButton, {
        variant: 'outline',
        size: 'sm',
        className: 'bsim-pill',
        onClick: function () { props.inputActions.setDraft(tr(t, 'intake.draft.sample')); },
      }, tr(t, 'intake.action.sample')),
      typeof props.onOpenCases === 'function'
        ? React.createElement(DshButton, {
          variant: 'ghost',
          size: 'sm',
          className: 'bsim-pill',
          onClick: function () { props.onOpenCases(); },
        }, tr(t, 'intake.action.sampleBrief'))
        : null)
    : null);
}
