// Client module: surfaces/quickstart.js.
// Executive Concierge intake strip on `conversation.input.dock` for blank Lead sessions.

import { React } from '../react.mjs';
import { DshButton, dshIcon } from '../dsh-primitives.mjs';
import { BizSimMark, useDefaultWorkspaceName } from '../helpers.mjs';
import { settingsEntry, useLocaleValue, useRunSettings } from '../settings.mjs';
import { cwdKey, onStoreReset, useCases, useProjection } from '../store.mjs';
import { fill, tr } from '../style.mjs';
import {
  canShowBlankIntake, clearHeroLeadActive, clearIntakeState, intakeErrorKey,
  isDshDefaultWorkspacePath, readHostDefaultPreset, resetIntakeState, setHeroLeadActive,
  setIntakeError, setOptionalRemote as setIntakeOptionalRemote, setQuickstartGuideActive,
  subscribeHostDefaultPreset, useIntakeState,
} from './intake-actions.mjs';
import { subscribeViewSessions } from './viewer-lock.mjs';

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

var EXCEL_FILE_RE = /\.(xlsx|xls|xlsm|xlsb|csv)$/i;
var NARRATIVE_PLAN_RE = /\.(pdf|pptx|docx|md|markdown|txt)$/i;
var RESUME_CASE_DRAFT_RE = /runs[/\\](?![._])[^/\\\s)\uFF09]+/i;

function hasExcelAttachment(attachments, draft, inboxReady) {
  if (inboxReady) return false;
  if (Array.isArray(attachments) && attachments.length > 0) {
    var hasExcel = attachments.some(function (att) {
      return EXCEL_FILE_RE.test(String(attachmentName(att)));
    });
    if (!hasExcel) return false;
    var hasNarrative = attachments.some(function (att) {
      return NARRATIVE_PLAN_RE.test(String(attachmentName(att)));
    });
    return !hasNarrative;
  }
  return /\b[^\s]+\.(xlsx|xls)\b/i.test(String(draft || ''))
    && !/\b[^\s]+\.(pdf|pptx|docx|md|markdown|txt)\b/i.test(String(draft || ''));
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

function switchWorkspaceLabel(t, defaultWsName) {
  if (!defaultWsName || defaultWsName === 'default-bsim-workspace') {
    return tr(t, 'intake.switchWorkspace');
  }
  return fill(tr(t, 'intake.switchWorkspaceNamed'), { name: defaultWsName });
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
          }, switchWorkspaceLabel(t, defaultWsName))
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
      }, switchWorkspaceLabel(t, defaultWsName)));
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
    ? props.useSessions(function (state) { return sid && state && state.byId ? state.byId[sid] : null; })
    : null;
  var hookDraft = typeof props.useInput === 'function'
    ? props.useInput(function (state) { return state ? state.draft : undefined; })
    : undefined;
  var hookAttIds = typeof props.useInput === 'function'
    ? props.useInput(function (state) { return state && Array.isArray(state.attachmentIds) ? state.attachmentIds : null; })
    : null;
  var hookAttList = typeof props.useInput === 'function'
    ? props.useInput(function (state) { return state && Array.isArray(state.attachments) ? state.attachments : null; })
    : null;
  var hookPreset = typeof props.useProjection === 'function' ? props.useProjection('agentPreset') : undefined;
  var hookWorkingDir = typeof props.useProjection === 'function' ? props.useProjection('workingDirectory') : undefined;

  var cwd = (hookSession && hookSession.cwd) || (props.session && props.session.cwd) || props.cwd || '';
  var view = useProjection(cwdKey({ sessionId: sid, cwd: cwd }, cwd));
  var intake = useIntakeState(sid);
  var isDefaultWs = isDshDefaultWorkspacePath(cwd);
  var defaultWsName = useDefaultWorkspaceName(isDefaultWs);

  React.useEffect(function () {
    var unsubPreset = subscribeHostDefaultPreset(function () { setTick(function (v) { return v + 1; }); });
    var unsubView = subscribeViewSessions(function () { setTick(function (v) { return v + 1; }); });
    return function () { unsubPreset(); unsubView(); };
  }, []);

  var hookComposerBlock = typeof props.useComposerBlock === 'function'
    ? props.useComposerBlock(function (s) { return s; })
    : undefined;
  var composerBlock = props.composerBlock !== undefined ? props.composerBlock : hookComposerBlock;

  var allowIntake = canShowBlankIntake({
    sid: sid,
    propSession: props.session,
    hookSession: hookSession,
    hookWorkingDir: hookWorkingDir,
    cwd: cwd,
    view: view,
    composerBlock: composerBlock,
    t: t,
  });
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
    if (!allowIntake) return undefined;
    var heroKey = sid || '__hero__';
    setHeroLeadActive(heroKey, isLead);
    return function () { clearHeroLeadActive(heroKey); };
  }, [allowIntake, sid, isLead]);

  var dismissed = Boolean(sid && dismissedBySession[sid]);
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
  var canDraft = Boolean(props.inputActions && typeof props.inputActions.setDraft === 'function');
  var showEmptyGuide = allowIntake && isLead && canDraft && !dismissed && !hasDraft && !hasDoc && !isDefaultWs;

  React.useEffect(function () {
    setQuickstartGuideActive(sid, showEmptyGuide);
    return function () { setQuickstartGuideActive(sid, false); };
  }, [sid, showEmptyGuide]);

  if (!allowIntake) return null;
  if (dismissed && !intake && !isDefaultWs) return null;

  var showNonLeadDefaultWsCue = Boolean(!isLead && isDefaultWs && typeof props.onUseDefaultWorkspace === 'function');
  var showNonLeadErrCue = Boolean(!isLead && intake && intake.status === 'error');
  if (!isLead && !showNonLeadDefaultWsCue && !showNonLeadErrCue) return null;
  if (isLead && !canDraft) return null;

  var excelWarn = isLead ? hasExcelAttachment(effectiveAttachments, draft, Boolean(intake && intake.status === 'ready')) : false;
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
    hasDraft: isLead ? (hasDraft && !RESUME_CASE_DRAFT_RE.test(String(draft || ''))) : false,
  });

  if (!cueNode && !showEmptyGuide) return null;

  var isPicking = Boolean(intake && intake.status === 'picking');
  var importBusy = Boolean(intake && (isPicking || intake.status === 'importing'));
  var warnSubmit = function (err) {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn('bizsim: quickstart sample submit failed', err);
  };
  var runSampleDemo = function () {
    props.inputActions.setDraft(tr(t, 'intake.draft.sample'));
    if (!composerBlock && typeof props.inputActions.submit === 'function') {
      try {
        Promise.resolve(props.inputActions.submit()).catch(warnSubmit);
      } catch (err) {
        warnSubmit(err);
      }
    }
  };

  return React.createElement('section', {
    className: showEmptyGuide ? 'bsim-intake-strip' : 'bsim-intake-strip bsim-intake-strip--cue-only',
    'aria-label': tr(t, 'intake.title'),
  },
  cueNode,
  showEmptyGuide
    ? React.createElement('div', { className: 'bsim-v7-head' },
      React.createElement('span', { className: 'bsim-v7-title' },
        React.createElement(BizSimMark, { size: 14 }),
        React.createElement('span', null, tr(t, 'intake.title'))),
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
    ? React.createElement('div', { className: 'bsim-v7-cards' },
      typeof props.onImportFolder === 'function'
        ? React.createElement('button', {
          type: 'button',
          className: 'bsim-v7-card bsim-v7-card--primary',
          disabled: importBusy,
          onClick: function () {
            if (importBusy) return;
            props.onImportFolder({ sessionId: sid, workspace: cwd, inputActions: props.inputActions });
          },
        },
        React.createElement('span', { className: 'bsim-v7-card-title' },
          dshIcon('IconFolderOpenOutlineRegular', { size: 13 }) || null,
          tr(t, isPicking ? 'cases.picking' : importBusy ? 'intake.importing' : 'intake.v7.uploadTitle')),
        React.createElement('span', { className: 'bsim-v7-card-desc' }, tr(t, 'intake.v7.uploadDesc')))
        : null,
      React.createElement('button', {
        type: 'button',
        className: 'bsim-v7-card',
        onClick: function () { props.inputActions.setDraft(tr(t, 'intake.draft.noDoc')); },
      },
      React.createElement('span', { className: 'bsim-v7-card-title' }, tr(t, 'intake.v7.ideaTitle')),
      React.createElement('span', { className: 'bsim-v7-card-desc' }, tr(t, 'intake.v7.ideaDesc'))),
      React.createElement('button', {
        type: 'button',
        className: 'bsim-v7-card',
        onClick: runSampleDemo,
      },
      React.createElement('span', { className: 'bsim-v7-card-title' }, tr(t, 'intake.v7.demoTitle')),
      React.createElement('span', { className: 'bsim-v7-card-desc' }, tr(t, 'intake.v7.demoDesc'))))
    : null,
  showEmptyGuide
    ? React.createElement('div', { className: 'bsim-intake-formats' }, tr(t, 'intake.singleHint'))
    : null);
}

/** Right-aligned Hero header controls in `conversation.hero.options`. */
export function HeroOptionsEntry(props) {
  var t = (props && props.t) || function (k) { return k; };
  var setTick = React.useState(0)[1];
  var sid = (props && (props.sessionId || (props.session && (props.session.sessionId || props.session.id)))) || '';
  var hookSession = props && typeof props.useSessions === 'function'
    ? props.useSessions(function (state) { return sid && state && state.byId ? state.byId[sid] : null; })
    : null;
  var hookPreset = props && typeof props.useProjection === 'function' ? props.useProjection('agentPreset') : undefined;
  var hookWorkingDir = props && typeof props.useProjection === 'function' ? props.useProjection('workingDirectory') : undefined;
  var cwd = (hookSession && hookSession.cwd) || (props && props.session && props.session.cwd) || (props && props.cwd) || '';
  var view = useProjection(cwdKey({ sessionId: sid, cwd: cwd }, cwd));
  var casesView = useCases(props && props.workspaces);
  var locale = useLocaleValue(props && props.locale, props && props.localeSubscribe);
  var runView = useRunSettings(cwd, locale);

  React.useEffect(function () {
    var bumpTick = function () { setTick(function (v) { return v + 1; }); };
    var unsubPreset = subscribeHostDefaultPreset(bumpTick);
    var unsubView = subscribeViewSessions(bumpTick);
    return function () { unsubPreset(); unsubView(); };
  }, []);

  if (!canShowBlankIntake({ sid: sid, propSession: props && props.session, hookSession: hookSession, hookWorkingDir: hookWorkingDir, cwd: cwd, view: view, t: t })) {
    return null;
  }

  var preset = (hookSession && hookSession.projectionValues && hookSession.projectionValues.agentPreset)
    || (props && props.session && props.session.projectionValues && props.session.projectionValues.agentPreset)
    || (typeof hookPreset === 'string' && hookPreset ? hookPreset : undefined);
  var remote = (props && props.remote) || (props && typeof props.resolveRemote === 'function' ? props.resolveRemote() : null);
  var isLead = (typeof preset === 'string' && preset) ? preset === 'lead' : readHostDefaultPreset(remote) === 'lead';
  if (!isLead) return null;

  var groups = casesView && casesView.view && Array.isArray(casesView.view.rows) ? casesView.view.rows : [];
  var casesCount = groups.reduce(function (sum, g) { return sum + (Array.isArray(g && g.runs) ? g.runs.length : 0); }, 0);
  var paceText = heroPaceLabel(t, runView, cwd);

  return React.createElement('div', { className: 'bsim-hero-options' },
    casesCount > 0 && typeof props.onOpenCases === 'function'
      ? React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: props.onOpenCases },
        fill(tr(t, 'intake.hero.casesLink'), { count: casesCount }))
      : null,
    typeof props.onOpenSettings === 'function'
      ? React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: props.onOpenSettings },
        paceText)
      : null);
}

function heroPaceLabel(t, view, cwd) {
  var base = tr(t, 'settings.entry');
  var entry = view || settingsEntry(cwd) || null;
  if (entry && entry.unavailable) return base;
  if (entry && entry.error) return tr(t, 'settings.entryUnread', base);
  if (entry && entry.localeError) return tr(t, 'settings.entryLocaleLost', base);
  if (entry && entry.saveError) return base;
  var persisted = entry && entry.persisted !== undefined ? entry.persisted : (entry && entry.settings);
  var pace = persisted && persisted.pace;
  if (pace === 'custom' && String(persisted.pace_text || '').trim() === '') {
    pace = 'auto';
  }
  if (pace !== 'fast' && pace !== 'medium' && pace !== 'slow' && pace !== 'custom') {
    pace = 'auto';
  }
  return fill(tr(t, 'intake.hero.pace'), { pace: tr(t, 'settings.pace.' + pace) });
}
