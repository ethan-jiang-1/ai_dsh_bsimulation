// Client module: surfaces/quickstart.js.
// Executive Concierge intake strip on `conversation.input.dock` for blank Lead sessions.

import { React } from '../react.mjs';
import { DshButton, dshIcon } from '../dsh-primitives.mjs';
import { BizSimMark, useDefaultWorkspaceName } from '../helpers.mjs';
import { cwdKey, onStoreReset, useProjection } from '../store.mjs';
import { fill, tr } from '../style.mjs';
import {
  clearHeroLeadActive,
  clearIntakeState,
  intakeErrorKey,
  isDshDefaultWorkspacePath,
  readHostDefaultPreset,
  resetIntakeState,
  setHeroLeadActive,
  setIntakeError,
  setOptionalRemote as setIntakeOptionalRemote,
  subscribeHostDefaultPreset,
  useIntakeState,
} from './intake-actions.mjs';

var dismissedBySession = {};

export function resetQuickstartState() {
  dismissedBySession = {};
  resetIntakeState();
}

export function setOptionalRemote(remote) {
  setIntakeOptionalRemote(remote);
}

onStoreReset(resetQuickstartState);

function attachmentName(att) {
  if (!att || typeof att !== 'object') return '';
  if (att.file && typeof att.file.name === 'string') return att.file.name;
  return att.name || att.filename || att.fileName || att.path || '';
}

function hasExcelAttachment(attachments, draft) {
  if (Array.isArray(attachments) && attachments.some(function (att) {
    return /\.(xlsx|xls|xlsm|xlsb|csv)$/i.test(String(attachmentName(att)));
  })) {
    return true;
  }
  return /\b[^\s]+\.(xlsx|xls)\b/i.test(String(draft || ''));
}

function hasAnyAttachment(input, resolvedAttachments, hookAttCount) {
  if (Array.isArray(resolvedAttachments) && resolvedAttachments.length > 0) return true;
  if (input && Array.isArray(input.attachments) && input.attachments.length > 0) return true;
  if (input && Array.isArray(input.attachmentIds) && input.attachmentIds.length > 0) return true;
  return typeof hookAttCount === 'number' && hookAttCount > 0;
}

function triggerWorkspaceSwitch(sid, onUseDefaultWorkspace) {
  if (typeof onUseDefaultWorkspace !== 'function') return;
  try {
    Promise.resolve(onUseDefaultWorkspace())
      .then(function () { clearIntakeState(sid); })
      .catch(function (err) {
        var msg = err && err.message ? err.message : String(err);
        setIntakeError(sid, 'workspace-switch', msg);
      });
  } catch (err) {
    var msg = err && err.message ? err.message : String(err);
    setIntakeError(sid, 'workspace-switch', msg);
  }
}

function renderCueBanner(props) {
  var t = props.t;
  var intake = props.intake;
  var sid = props.sid;
  var isDefaultWs = props.isDefaultWs;
  var defaultWsName = props.defaultWsName;

  if (intake && (intake.status === 'picking' || intake.status === 'importing')) {
    return React.createElement('div', { className: 'bsim-intake-cue' },
      React.createElement('span', null, tr(t, intake.status === 'picking' ? 'cases.picking' : 'intake.importing')));
  }
  if (intake && intake.status === 'error') {
    var errKey = intakeErrorKey(intake.errorCode);
    var msg = errKey === 'intake.err.generic'
      ? fill(tr(t, errKey), { detail: intake.errorMessage || '' })
      : tr(t, errKey);
    var showSwitch = (intake.errorCode === 'dsh-default-workspace' || isDefaultWs)
      && typeof props.onUseDefaultWorkspace === 'function';
    return React.createElement('div', { className: 'bsim-intake-cue bsim-intake-cue--warn' },
      React.createElement('span', null, msg),
      React.createElement('div', { className: 'bsim-intake-actions' },
        showSwitch
          ? React.createElement(DshButton, {
            variant: 'primary',
            size: 'sm',
            onClick: function () { triggerWorkspaceSwitch(sid, props.onUseDefaultWorkspace); },
          }, fill(tr(t, 'intake.switchWorkspace'), { name: defaultWsName }))
          : null,
        React.createElement(DshButton, {
          variant: 'ghost',
          size: 'sm',
          onClick: function () { clearIntakeState(sid); },
        }, tr(t, 'intake.importClear'))));
  }
  if (isDefaultWs && typeof props.onUseDefaultWorkspace === 'function') {
    return React.createElement('div', { className: 'bsim-intake-cue bsim-intake-cue--warn' },
      React.createElement('span', null, tr(t, 'intake.cue.defaultWorkspace')),
      React.createElement(DshButton, {
        variant: 'primary',
        size: 'sm',
        onClick: function () { triggerWorkspaceSwitch(sid, props.onUseDefaultWorkspace); },
      }, fill(tr(t, 'intake.switchWorkspace'), { name: defaultWsName })));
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
  if (props.dismissed) return null;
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
  var hookAttIds = typeof props.useInput === 'function'
    ? props.useInput(function (state) {
      return state && Array.isArray(state.attachmentIds) ? state.attachmentIds : null;
    })
    : null;
  var hookAttList = typeof props.useInput === 'function'
    ? props.useInput(function (state) {
      return state && Array.isArray(state.attachments) ? state.attachments : null;
    })
    : null;
  var hookPreset = typeof props.useProjection === 'function'
    ? props.useProjection('agentPreset')
    : undefined;

  var cwd = (hookSession && hookSession.cwd) || (props.session && props.session.cwd) || props.cwd || '';
  var view = useProjection(cwdKey({ sessionId: sid, cwd: cwd }, cwd));
  var intake = useIntakeState(sid);
  var isDefaultWs = isDshDefaultWorkspacePath(cwd);
  var defaultWsName = useDefaultWorkspaceName(isDefaultWs);

  React.useEffect(function () {
    return subscribeHostDefaultPreset(function () { setTick(function (v) { return v + 1; }); });
  }, []);

  var isBlank = Boolean((props.session && props.session.blank === true) || (hookSession && hookSession.blank === true));
  var hasBoundRun = Boolean(view && view.data && view.data.run && !view.data.error);
  var preset = (hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset)
    || (props.session && props.session.projectionValues && props.session.projectionValues.agentPreset)
    || (typeof hookPreset === 'string' && hookPreset ? hookPreset : undefined);
  var isLead = false;
  if (typeof preset === 'string' && preset) {
    isLead = preset === 'lead';
  } else {
    var remote = props.remote || (typeof props.resolveRemote === 'function' ? props.resolveRemote() : null);
    var hostDef = props.hostDefaultPreset !== undefined
      ? props.hostDefaultPreset
      : readHostDefaultPreset(remote);
    isLead = hostDef === 'lead';
  }

  React.useEffect(function () {
    if (!isBlank || hasBoundRun) return undefined;
    var heroKey = sid || '__hero__';
    setHeroLeadActive(heroKey, isLead);
    return function () { clearHeroLeadActive(heroKey); };
  }, [isBlank, hasBoundRun, sid, isLead]);

  if (!isBlank || hasBoundRun) return null;
  var dismissed = Boolean(sid && dismissedBySession[sid]);
  if (dismissed && !intake && !isDefaultWs) return null;

  var showNonLeadDefaultWsCue = Boolean(!isLead && isDefaultWs && typeof props.onUseDefaultWorkspace === 'function');
  var showNonLeadErrCue = Boolean(!isLead && intake && intake.status === 'error');
  if (!isLead && !showNonLeadDefaultWsCue && !showNonLeadErrCue) return null;

  var canDraft = Boolean(props.inputActions && typeof props.inputActions.setDraft === 'function');
  if (isLead && !canDraft) return null;

  var draft = props.input && typeof props.input.draft === 'string'
    ? props.input.draft
    : (typeof hookDraft === 'string' ? hookDraft : '');
  var resolvedAttachments = null;
  if (Array.isArray(hookAttIds) && hookAttIds.length > 0 && typeof props.resolveDraftAttachments === 'function') {
    resolvedAttachments = props.resolveDraftAttachments(hookAttIds);
  }
  var effectiveAttachments = (Array.isArray(resolvedAttachments) && resolvedAttachments.length > 0)
    ? resolvedAttachments
    : (props.input && Array.isArray(props.input.attachments) ? props.input.attachments : hookAttList);
  var hookAttCount = Array.isArray(hookAttIds) ? hookAttIds.length : (Array.isArray(hookAttList) ? hookAttList.length : 0);
  var hasDraft = String(draft).trim() !== '';
  var hasDoc = hasAnyAttachment(props.input, resolvedAttachments, hookAttCount) || Boolean(intake && intake.status === 'ready');
  var excelWarn = isLead ? hasExcelAttachment(effectiveAttachments, draft) : false;
  var cueNode = renderCueBanner({
    t: t,
    intake: intake,
    sid: sid,
    dismissed: isLead ? dismissed : true,
    isDefaultWs: isDefaultWs,
    defaultWsName: defaultWsName,
    onUseDefaultWorkspace: props.onUseDefaultWorkspace,
    excelWarn: excelWarn,
    hasDoc: isLead ? hasDoc : false,
    hasDraft: isLead ? hasDraft : false,
  });

  var showEmptyGuide = isLead && !dismissed && !hasDraft && !hasDoc && !isDefaultWs;
  if (!cueNode && !showEmptyGuide) return null;

  return React.createElement('section', {
    className: showEmptyGuide ? 'bsim-intake-strip' : 'bsim-intake-strip bsim-intake-strip--cue-only',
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
          ? (function () {
            var isPicking = Boolean(intake && intake.status === 'picking');
            var importBusy = Boolean(intake && (isPicking || intake.status === 'importing'));
            return React.createElement(DshButton, {
              variant: 'outline',
              size: 'sm',
              disabled: importBusy,
              onClick: function () {
                if (importBusy) return;
                props.onImportFolder({ sessionId: sid, workspace: cwd, inputActions: props.inputActions });
              },
            }, dshIcon('IconFolderOpenOutlineRegular', { size: 13 }) || null, tr(t, isPicking ? 'cases.picking' : importBusy ? 'intake.importing' : 'intake.importFolder'));
          }())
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
