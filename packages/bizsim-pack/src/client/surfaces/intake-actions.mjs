// Client module: surfaces/intake-actions.js.
// Session-scoped folder import state + DSH native pickDirectory() -> POST /bizsim/intake/import bridge.

import { React } from '../react.mjs';
import { bump, classifyPickerError, createGeneration, createLatestAction, resolvePickerTimeoutMs } from '../async-guard.mjs';
import { DshButton, dshIcon } from '../dsh-primitives.mjs';
import { pickDirectoryFromHost } from '../helpers.mjs';
import { cwdKey, onStoreReset, useProjection } from '../store.mjs';
import { tr } from '../style.mjs';
import { deriveSessionMode, sessionCapabilities } from '../view-model.mjs';
import { isViewSession, subscribeViewSessions } from './viewer-lock.mjs';

var intakeBySession = {};
var intakeListeners = [];
var heroLeadOwner = '';
var heroLeadState = null;
var heroLeadListeners = [];
var resolvedHostDefaultPreset;
var hostDefaultPending = null;
var hostDefaultListeners = [];
var optionalRemote = null;
var hostDefaultGeneration = createGeneration();
var pickActionsBySession = {};
var quickstartGuideBySession = {};

function notifyIntake() {
  var list = intakeListeners.slice();
  list.forEach(function (fn) { fn(); });
}

function notifyHeroLead() {
  var list = heroLeadListeners.slice();
  list.forEach(function (fn) { fn(); });
}

function notifyHostDefaultResolved() {
  var list = hostDefaultListeners.slice();
  list.forEach(function (fn) { fn(); });
}

export function resetIntakeState() {
  bump(hostDefaultGeneration);
  intakeBySession = {};
  intakeListeners = [];
  heroLeadOwner = '';
  heroLeadState = null;
  heroLeadListeners = [];
  resolvedHostDefaultPreset = undefined;
  hostDefaultPending = null;
  hostDefaultListeners = [];
  optionalRemote = null;
  Object.keys(pickActionsBySession).forEach(function (k) { pickActionsBySession[k].cancel(); });
  pickActionsBySession = {};
  quickstartGuideBySession = {};
}

export function setQuickstartGuideActive(sessionId, active) {
  var key = sessionId || '__hero__';
  var next = Boolean(active);
  if (Boolean(quickstartGuideBySession[key]) === next) return;
  if (next) quickstartGuideBySession[key] = true;
  else delete quickstartGuideBySession[key];
  notifyIntake();
}

export function isQuickstartGuideActive(sessionId) {
  return Boolean(quickstartGuideBySession[sessionId || '__hero__']);
}

export function setHeroLeadActive(sessionId, active) {
  var next = Boolean(active);
  heroLeadOwner = sessionId || '__hero__';
  if (heroLeadState === next) return;
  heroLeadState = next;
  notifyHeroLead();
}

export function clearHeroLeadActive(sessionId) {
  var key = sessionId || '__hero__';
  if (heroLeadOwner !== key || heroLeadState === null) return;
  heroLeadOwner = '';
  heroLeadState = null;
  notifyHeroLead();
}

export function useHeroLeadActive() {
  var tickState = React.useState(0);
  var setTick = tickState[1];
  React.useEffect(function () {
    var fn = function () { setTick(function (v) { return v + 1; }); };
    heroLeadListeners.push(fn);
    return function () {
      heroLeadListeners = heroLeadListeners.filter(function (item) { return item !== fn; });
    };
  }, []);
  return heroLeadState;
}

export function setOptionalRemote(remote) {
  optionalRemote = remote || null;
  if (optionalRemote && resolvedHostDefaultPreset === undefined) {
    readHostDefaultPreset(optionalRemote);
  }
}

export function subscribeHostDefaultPreset(fn) {
  if (typeof fn !== 'function') return function () {};
  hostDefaultListeners.push(fn);
  return function () {
    hostDefaultListeners = hostDefaultListeners.filter(function (item) { return item !== fn; });
  };
}

export function readHostDefaultPreset(remote) {
  if (resolvedHostDefaultPreset !== undefined) return resolvedHostDefaultPreset;
  var target = remote || optionalRemote;
  if (!target || !target.agentPresets || typeof target.agentPresets.list !== 'function') return undefined;
  if (!hostDefaultPending) {
    var generation = hostDefaultGeneration.value;
    hostDefaultPending = Promise.resolve(target.agentPresets.list())
      .then(function (res) {
        if (generation !== hostDefaultGeneration.value) return;
        hostDefaultPending = null;
        var presets = res && res.ok && res.value && Array.isArray(res.value.presets) ? res.value.presets : [];
        var def = presets.find(function (item) { return item && item.isDefault; });
        resolvedHostDefaultPreset = def && def.id ? String(def.id) : '';
        notifyHostDefaultResolved();
      })
      .catch(function (err) {
        if (generation !== hostDefaultGeneration.value) return;
        hostDefaultPending = null;
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('bizsim: agentPresets default fallback', err);
        }
        resolvedHostDefaultPreset = '';
        notifyHostDefaultResolved();
      });
  }
  return undefined;
}

export function setIntakeError(sessionId, code, message) {
  if (!sessionId) return;
  intakeBySession[sessionId] = {
    status: 'error',
    errorCode: code || 'generic',
    errorMessage: message || '',
  };
  notifyIntake();
}

onStoreReset(resetIntakeState);

export function getIntakeState(sessionId) {
  if (!sessionId) return null;
  return intakeBySession[sessionId] || null;
}

export function clearIntakeState(sessionId) {
  if (!sessionId || !intakeBySession[sessionId]) return;
  delete intakeBySession[sessionId];
  notifyIntake();
}

export function useIntakeState(sessionId) {
  var tickState = React.useState(0);
  var setTick = tickState[1];
  React.useEffect(function () {
    var fn = function () { setTick(function (v) { return v + 1; }); };
    intakeListeners.push(fn);
    return function () {
      intakeListeners = intakeListeners.filter(function (item) { return item !== fn; });
    };
  }, []);
  return getIntakeState(sessionId);
}

/** Detect DSH's generic default-workspace path without hardcoding OS separators. */
export function isDshDefaultWorkspacePath(cwd) {
  if (typeof cwd !== 'string' || cwd.trim() === '') return false;
  var parts = cwd.replace(/\\/g, '/').replace(/\/+$/, '').split('/');
  var leaf = parts[parts.length - 1] || '';
  var parent = parts[parts.length - 2] || '';
  return leaf === 'default-workspace' && (parent === 'deepseek-harness' || parent === 'workspaces');
}

export function intakeErrorKey(code) {
  if (code === 'no-workspace') return 'settings.noWorkspace';
  if (code === 'no-picker') return 'intake.err.noPicker';
  if (code === 'picker-timeout') return 'intake.err.pickerTimeout';
  if (code === 'dsh-default-workspace') return 'intake.err.defaultWorkspace';
  if (code === 'unsupported_standalone_excel') return 'intake.err.excel';
  if (code === 'unsupported_legacy_office') return 'intake.err.legacyOffice';
  if (code === 'scanned_pdf' || code === 'all_scanned_pdf') return 'intake.err.scannedPdf';
  if (code === 'no_readable_documents') return 'intake.err.noDocs';
  if (code === 'file_limit_exceeded' || code === 'total_size_exceeded' || code === 'file_too_large' || code === 'directory_too_deep') {
    return 'intake.err.limit';
  }
  if (code === 'sensitive_source_path' || code === 'source_contains_workspace' || code === 'source_inside_run_set') {
    return 'intake.err.sensitive';
  }
  return 'intake.err.generic';
}

function setSessionState(sessionId, next) {
  if (!sessionId) return;
  intakeBySession[sessionId] = next;
  notifyIntake();
}

function insertReferenceIntoComposer(inputActions, refLine) {
  if (!inputActions || !refLine) return false;
  if (typeof inputActions.insertText === 'function') {
    if (typeof inputActions.captureInsertion === 'function') {
      var span = inputActions.captureInsertion();
      if (span && inputActions.insertText(refLine, span) !== false) return true;
      // insertText refused (locked phase or stale draft revision): preserve user draft instead of calling setDraft.
      return false;
    }
    if (inputActions.insertText.length <= 1) {
      return inputActions.insertText(refLine) !== false;
    }
    return false;
  }
  if (typeof inputActions.setDraft === 'function') {
    inputActions.setDraft(refLine);
    return true;
  }
  return false;
}

/**
 * Pick an external directory via DSH native `uiWorkspace.pickDirectory()`,
 * copy & convert it safely into the workspace via `POST /bizsim/intake/import`,
 * and insert only the Host-returned workspace-relative `manifestRel` into the composer.
 * @param {any} opts
 * @returns {Promise<any>}
 */
export function importFolderForSession(opts) {
  var ctx = opts && opts.ctx;
  var sessionId = (opts && opts.sessionId) || '';
  var workspace = (opts && opts.workspace) || '';
  var inputActions = opts && opts.inputActions;
  var t = (opts && opts.t) || function (k) { return k; };

  var uiWorkspace = ctx && (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace);
  var desktopPicker = typeof globalThis !== 'undefined' ? /** @type {any} */ (globalThis).__DSH_DIRECTORY_PICKER__ : null;
  var hasPicker = (desktopPicker && typeof desktopPicker.pick === 'function') || (uiWorkspace && typeof uiWorkspace.pickDirectory === 'function');
  if (!hasPicker) {
    var noPicker = { ok: false, code: 'no-picker', error: tr(t, 'intake.err.noPicker') };
    setSessionState(sessionId, { status: 'error', errorCode: 'no-picker', errorMessage: noPicker.error });
    return Promise.resolve(noPicker);
  }
  if (!workspace || String(workspace).trim() === '') {
    var noWs = { ok: false, code: 'no-workspace', error: tr(t, 'settings.noWorkspace') };
    setSessionState(sessionId, { status: 'error', errorCode: 'no-workspace', errorMessage: noWs.error });
    return Promise.resolve(noWs);
  }
  if (isDshDefaultWorkspacePath(workspace)) {
    var wsErr = { ok: false, code: 'dsh-default-workspace', error: tr(t, 'intake.err.defaultWorkspace') };
    setSessionState(sessionId, { status: 'error', errorCode: 'dsh-default-workspace', errorMessage: wsErr.error });
    return Promise.resolve(wsErr);
  }
  var curState = sessionId ? intakeBySession[sessionId] : null;
  if (curState && (curState.status === 'picking' || curState.status === 'importing')) {
    return Promise.resolve({ ok: false, busy: true });
  }
  var pickKey = sessionId || '__global__';
  if (!pickActionsBySession[pickKey]) pickActionsBySession[pickKey] = createLatestAction();
  var action = pickActionsBySession[pickKey];
  var runGen = hostDefaultGeneration.value;
  var timeoutMs = resolvePickerTimeoutMs(opts && opts.pickTimeoutMs);
  setSessionState(sessionId, { status: 'picking' });

  return action.run(function () {
    return pickDirectoryFromHost(ctx);
  }, { timeoutMs: timeoutMs }).then(function (pickRes) {
    if (pickRes.stale || runGen !== hostDefaultGeneration.value) return { ok: false, cancelled: true };
    var picked = pickRes.value;
    if (!picked || typeof picked !== 'string' || picked.trim() === '') {
      setSessionState(sessionId, null);
      return { ok: false, cancelled: true };
    }
    setSessionState(sessionId, { status: 'importing' });
    if (typeof fetch !== 'function') {
      var noFetch = { ok: false, code: 'no-fetch', error: 'fetch is unavailable' };
      setSessionState(sessionId, { status: 'error', errorCode: 'no-fetch', errorMessage: noFetch.error });
      return noFetch;
    }
    return action.run(function (ctrl) {
      return fetch('/bizsim/intake/import', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace: workspace, sourcePath: picked.trim() }),
      })
        .then(function (response) {
          return response.json().then(function (data) {
            return { ok: response.ok, status: response.status, data: data };
          }, function () {
            return { ok: false, status: response.status, data: { error: 'HTTP ' + response.status, code: 'http-error' } };
          });
        })
        .then(function (res) {
          if (!ctrl.isCurrent() || runGen !== hostDefaultGeneration.value) return { ok: false, cancelled: true };
          if (!res.ok) {
            var code = (res.data && res.data.code) || 'ingest-failed';
            var message = (res.data && res.data.error) || ('HTTP ' + res.status);
            setSessionState(sessionId, { status: 'error', errorCode: code, errorMessage: message });
            return { ok: false, code: code, error: message };
          }
          var data = res.data || {};
          setSessionState(sessionId, { status: 'ready', result: data });
          var manifestRel = typeof data.manifestRel === 'string' ? data.manifestRel : '';
          if (manifestRel && inputActions && ctrl.isCurrent()) {
            var refLine = tr(t, 'intake.importRefPrefix') + ' ' + manifestRel + '\n';
            insertReferenceIntoComposer(inputActions, refLine);
          }
          return { ok: true, result: data };
        });
    }, { timeoutMs: 0 }).then(function (importRes) {
      return importRes.stale ? { ok: false, cancelled: true } : importRes.value;
    });
  }).catch(function (err) {
    if (runGen !== hostDefaultGeneration.value) return { ok: false, cancelled: true };
    var kind = classifyPickerError(err);
    var code = kind === 'no-picker' ? 'no-picker' : kind === 'timeout' ? 'picker-timeout' : 'network';
    var msg = kind === 'no-picker'
      ? tr(t, 'intake.err.noPicker')
      : kind === 'timeout'
        ? tr(t, 'intake.err.pickerTimeout')
        : (err && err.message ? err.message : String(err));
    setSessionState(sessionId, { status: 'error', errorCode: code, errorMessage: msg });
    return { ok: false, code: code, error: msg };
  });
}

/** Single-owner guard for blank-intake surfaces (`QuickstartDock`, `HeroOptionsEntry`, `ImportFolderEntry`). */
export function canShowBlankIntake(opts) {
  var propSession = opts.propSession;
  var hookSession = opts.hookSession;
  var isBlank = Boolean((propSession && propSession.blank === true) || (hookSession && hookSession.blank === true));
  if (!isBlank) return false;
  var wd = (hookSession && hookSession.projectionValues && hookSession.projectionValues.workingDirectory)
    || (propSession && propSession.projectionValues && propSession.projectionValues.workingDirectory)
    || (typeof opts.hookWorkingDir === 'string' ? opts.hookWorkingDir : '');
  var readonlyLocked = Boolean(
    opts.composerBlock
    && opts.t
    && opts.composerBlock.reason === tr(opts.t, 'viewer.composerBlocked'),
  );
  var mode = deriveSessionMode({
    session: { blank: true },
    isViewed: isViewSession(opts.sid),
    workingDirectory: wd,
    cwd: opts.cwd,
    projection: opts.view && opts.view.data ? opts.view.data : null,
    readonly: readonlyLocked,
  });
  return sessionCapabilities(mode).showIntakeStrip;
}

/** Compact native `conversation.input.left` button for blank sessions without a bound case. */
export function ImportFolderEntry(props) {
  var t = props.t || function (k) { return k; };
  var tickState = React.useState(0);
  var setTick = tickState[1];
  var sid = props.sessionId || (props.session && (props.session.sessionId || props.session.id)) || '';
  var hookSession = typeof props.useSessions === 'function'
    ? props.useSessions(function (state) {
      return sid && state && state.byId ? state.byId[sid] : null;
    })
    : null;
  var hookPreset = typeof props.useProjection === 'function'
    ? props.useProjection('agentPreset')
    : undefined;
  var hookWorkingDir = typeof props.useProjection === 'function'
    ? props.useProjection('workingDirectory')
    : undefined;
  var cwd = (hookSession && hookSession.cwd) || (props.session && props.session.cwd) || props.cwd || '';
  var view = useProjection(cwdKey({ sessionId: sid, cwd: cwd }, cwd));
  var intake = useIntakeState(sid);

  React.useEffect(function () {
    var unsubPreset = subscribeHostDefaultPreset(function () { setTick(function (v) { return v + 1; }); });
    var unsubView = subscribeViewSessions(function () { setTick(function (v) { return v + 1; }); });
    return function () { unsubPreset(); unsubView(); };
  }, []);

  var allowIntake = canShowBlankIntake({
    sid: sid,
    propSession: props.session,
    hookSession: hookSession,
    hookWorkingDir: hookWorkingDir,
    cwd: cwd,
    view: view,
    t: t,
  });
  if (!allowIntake || isQuickstartGuideActive(sid)) return null;
  var preset = (hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset)
    || (props.session && props.session.projectionValues && props.session.projectionValues.agentPreset)
    || (typeof hookPreset === 'string' && hookPreset ? hookPreset : undefined);
  if (typeof preset === 'string' && preset) {
    if (preset !== 'lead') return null;
  } else if (props.hostDefaultPreset !== undefined || props.remote || typeof props.resolveRemote === 'function') {
    var remote = props.remote || (typeof props.resolveRemote === 'function' ? props.resolveRemote() : null);
    var hostDef = props.hostDefaultPreset !== undefined ? props.hostDefaultPreset : readHostDefaultPreset(remote);
    if (hostDef !== 'lead') return null;
  }
  if (typeof props.onImportFolder !== 'function') return null;

  var isPicking = Boolean(intake && intake.status === 'picking');
  var busy = Boolean(intake && (isPicking || intake.status === 'importing'));
  return React.createElement(DshButton, {
    variant: 'ghost',
    size: 'sm',
    className: 'bsim-toolbar-entry',
    disabled: busy,
    title: tr(t, 'intake.importFolder'),
    'aria-label': tr(t, 'intake.importFolder'),
    onClick: function () {
      if (busy) return;
      props.onImportFolder({
        sessionId: sid,
        workspace: cwd,
        inputActions: props.inputActions,
      });
    },
  },
  dshIcon('IconFolderOpenOutlineRegular', { size: 14 }) || null,
  React.createElement('span', null, tr(t, isPicking ? 'cases.picking' : busy ? 'intake.importing' : 'intake.importFolderShort')));
}
