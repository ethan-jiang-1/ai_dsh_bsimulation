// Client module: surfaces/ambient.js.

import { React } from '../react.mjs';
import { DshButton, DshMenuSurface, DshStateDot, DshTag, usePopoverDismiss } from '../dsh-primitives.mjs';
import { caseQuestion } from '../cases.mjs';
import { BizSimMark, openCockpitTab, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
import { deriveCaseViewModel } from '../view-model.mjs';
import { cwdKey, hasAutoOpenedSession, onStoreReset, tryAutoOpenCockpitTab, useDecisionViewActive, usePassiveProjection, useProjection } from '../store.mjs';
import { text, tr } from '../style.mjs';

var latestTurnBySession = {};
var turnListenersBySession = {};

export function resetAmbientState() {
  latestTurnBySession = {};
  turnListenersBySession = {};
}

function subscribeTurnUpdate(sid, fn) {
  if (!sid || typeof fn !== 'function') return function () {};
  if (!turnListenersBySession[sid]) turnListenersBySession[sid] = [];
  turnListenersBySession[sid].push(fn);
  return function () {
    if (!turnListenersBySession[sid]) return;
    turnListenersBySession[sid] = turnListenersBySession[sid].filter(function (item) { return item !== fn; });
  };
}

function stepLabel(t, stepId) {
  var key = 'step.' + stepId;
  var mapped = t ? t(key) : null;
  if (mapped && mapped !== key) return mapped;
  return tr(t, 'phase.' + stepId, stepId);
}

function caseHeadline(t, p, fallback) {
  if (p && p.run) return caseQuestion(t, p.run.question);
  return fallback || '';
}

onStoreReset(resetAmbientState);

function isBizSimView(view, props) {
  if (!props || (!props.sessionId && !props.cwd)) return false;
  if (view.failure && (view.failure.code === 'no-run' || view.failure.code === 'no-case' || view.failure.code === 'run-set-as-workspace')) {
    return false;
  }
  var p = view.data;
  return Boolean(p && p.run && !p.error);
}

function useSessionCwd(props) {
  return props.useSessions
    ? props.useSessions(function (state) {
      var session = state && state.byId ? state.byId[props.sessionId] : undefined;
      return session ? session.cwd : undefined;
    })
    : undefined;
}

function shouldAutoOpen(p, view) {
  return deriveCaseViewModel({ view: view, projection: p }).shouldAutoOpen;
}

function useOneShotAutoOpen(sessionId, view, sidebarRight) {
  var tickState = React.useState(0);
  var tick = tickState[0];
  var setTick = tickState[1];
  React.useEffect(function () {
    var mounted = sidebarRight && sidebarRight.mounted;
    if (!mounted || typeof mounted.subscribe !== 'function') return undefined;
    return mounted.subscribe(function () {
      setTick(function (v) { return v + 1; });
    });
  }, [sidebarRight]);

  React.useEffect(function () {
    if (!sessionId || hasAutoOpenedSession(sessionId)) return undefined;
    var mounted = sidebarRight && sidebarRight.mounted;
    if (!mounted || typeof mounted.getSnapshot !== 'function') return undefined;
    if (mounted.getSnapshot() !== sessionId) return undefined;
    if (!shouldAutoOpen(view.data, view)) return undefined;
    if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return undefined;
    if (typeof setTimeout !== 'function') return undefined;
    var delays = [20, 60, 150, 350, 700];
    var idx = 0;
    var timer = null;
    var cancelled = false;
    var retry = function () {
      if (cancelled || hasAutoOpenedSession(sessionId) || mounted.getSnapshot() !== sessionId) return;
      if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return;
      if (idx < delays.length) {
        timer = setTimeout(retry, delays[idx]);
        idx += 1;
      }
    };
    timer = setTimeout(retry, delays[idx]);
    idx += 1;
    return function () {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
    };
  }, [sessionId, view.data, view.failure, sidebarRight, tick]);
}

function callSummaryTag(t, p) {
  var vm = deriveCaseViewModel({ projection: p });
  if (vm.recommendation) {
    return {
      label: tr(t, 'recommendation.' + vm.recommendation, vm.recommendation),
      tone: toneForRecommendation(vm.recommendation),
    };
  }
  return {
    label: tr(t, 'readiness.' + vm.readinessState, vm.readinessState),
    tone: toneForReadiness(vm.readinessState),
  };
}

function activeDotState(p) {
  if (p && p.ask && p.ask.hitl && p.ask.hitl.type === 'blocked') return 'blocked';
  if (p && p.ask && p.ask.hitl && p.ask.hitl.type) return 'rework';
  var state = p && p.readiness && p.readiness.state;
  return state === 'ready' || state === 'ready_with_gaps' ? 'done' : 'active';
}

export function SessionHeaderChip(props) {
  var t = props.t || function (key) { return key; };
  var cwd = useSessionCwd(props);
  var view = useProjection(cwdKey(props, cwd));
  useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
  var openState = React.useState(false);
  var menuOpen = openState[0];
  var setMenuOpen = openState[1];
  var alignState = React.useState(false);
  var alignStart = alignState[0];
  var setAlignStart = alignState[1];
  var containerRef = React.useRef(null);
  var triggerRef = React.useRef(null);
  usePopoverDismiss(menuOpen, function () { setMenuOpen(false); }, containerRef, triggerRef);
  var shouldFlipPopoverStart = function () {
    if (!containerRef.current || typeof containerRef.current.getBoundingClientRect !== 'function') return false;
    var rect = containerRef.current.getBoundingClientRect();
    var vw = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0;
    if (!rect || vw <= 0) return false;
    var popEl = typeof containerRef.current.querySelector === 'function' ? containerRef.current.querySelector('.bsim-header-popover') : null;
    var popWidth = (popEl && typeof popEl.getBoundingClientRect === 'function' ? popEl.getBoundingClientRect().width : 0) || 188;
    return rect.right - popWidth < 8 && rect.left + popWidth <= vw - 8;
  };
  React.useEffect(function () {
    if (!menuOpen) return;
    setAlignStart(shouldFlipPopoverStart());
  }, [menuOpen]);
  if (!isBizSimView(view, props)) return null;
  var p = view.data;
  var summary = callSummaryTag(t, p);
  var openSection = function (section) {
    setMenuOpen(false);
    openCockpitTab(props.sidebarRight, section, props.sessionId);
  };
  return React.createElement('div', { className: 'bsim-header-chip', ref: containerRef },
    React.createElement(DshButton, {
      variant: 'ghost',
      size: 'sm',
      className: 'bsim-header-trigger',
      buttonRef: triggerRef,
      'aria-expanded': menuOpen,
      onClick: function () {
        if (!menuOpen) setAlignStart(shouldFlipPopoverStart());
        setMenuOpen(!menuOpen);
      },
    },
    React.createElement(DshStateDot, { state: activeDotState(p), size: 7 }),
    React.createElement('span', null, tr(t, 'tab.title')),
    React.createElement(DshTag, { tone: summary.tone }, summary.label)),
    menuOpen
      ? React.createElement(DshMenuSurface, { className: 'bsim-header-popover' + (alignStart ? ' bsim-header-popover--start' : '') },
        React.createElement('div', { className: 'bsim-popover-meta', title: text(p.run.id, '') }, caseHeadline(t, p, '')),
        React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: function () { openSection('brief'); } }, tr(t, 'ambient.openBrief')),
        React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: function () { openSection('process'); } }, tr(t, 'ambient.openProcess')),
        React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: function () { openSection('settings'); } }, tr(t, 'ambient.openSettings')))
      : null);
}

export function CaseProgressDock(props) {
  var t = props.t || function (key) { return key; };
  var hookSession = typeof props.useSessions === 'function'
    ? props.useSessions(function (state) {
      return state && state.byId ? state.byId[props.sessionId] : undefined;
    })
    : undefined;
  var cwd = hookSession ? hookSession.cwd : (props.session && props.session.cwd) || props.cwd;
  var view = useProjection(cwdKey(props, cwd));
  useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
  var decisionActive = useDecisionViewActive(props.sessionId);
  var collapsedState = React.useState(false);
  var collapsed = collapsedState[0];
  var setCollapsed = collapsedState[1];
  if (decisionActive || !isBizSimView(view, props)) return null;
  var p = view.data;
  var vm = deriveCaseViewModel({
    view: view,
    projection: p,
    session: props.session || hookSession,
    cwd: cwd,
    onResumePendingCase: props.onResumePendingCase,
  });
  if (vm.capabilities.readonly) {
    var resumableHitl = vm.capabilities.canResumePendingHitl;
    var pendingHitlLabel = resumableHitl && vm.pendingHitl ? tr(t, 'hitl.' + vm.pendingHitl.type, vm.pendingHitl.type) : null;
    return React.createElement('div', { className: 'bsim-dock bsim-dock--readonly' },
      React.createElement('div', { className: 'bsim-dock-head' },
        React.createElement('span', { className: 'bsim-dock-title bsim-dock-title--nowrap' },
          React.createElement(BizSimMark, { size: 14 }),
          React.createElement(DshTag, { tone: 'neutral' }, tr(t, 'ambient.readonlyTag')),
          pendingHitlLabel ? React.createElement(DshTag, { tone: 'warn' }, pendingHitlLabel) : null,
          React.createElement('strong', { className: 'bsim-dock-question', title: text(p.run.id, '') }, caseHeadline(t, p, tr(t, 'tab.title')))),
        React.createElement('div', { className: 'bsim-dock-actions' },
          vm.canResumeInChat
            ? React.createElement(DshButton, {
              variant: 'primary', size: 'sm',
              onClick: function () {
                props.onResumePendingCase(vm.runPath, {
                  type: vm.pendingHitl.type,
                  question: vm.pendingHitl.question || (vm.pendingAsk && vm.pendingAsk.question) || (vm.ask && vm.ask.question) || '',
                });
              },
            }, tr(t, 'viewer.resumePendingInChat'))
            : (props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
              ? React.createElement(DshButton, {
                variant: 'ghost', size: 'sm',
                onClick: function () { openCockpitTab(props.sidebarRight, 'brief', props.sessionId); },
              }, tr(t, 'ambient.openBrief'))
              : null),
          typeof props.onNewSimulation === 'function'
            ? React.createElement(DshButton, {
              variant: vm.canResumeInChat ? 'ghost' : 'primary', size: 'sm',
              onClick: function () { props.onNewSimulation(); },
            }, tr(t, 'ambient.startNewSim'))
            : null)),
      React.createElement('div', { className: 'bsim-note', style: { margin: 0 } },
        tr(t, resumableHitl ? 'ambient.readonlyPendingHint' : 'ambient.readonlyHint')));
  }
  var rawSteps = p.process && Array.isArray(p.process.steps) ? p.process.steps : [];
  var steps = rawSteps.filter(function (step) { return step && step.state !== 'n/a'; });
  var summary = callSummaryTag(t, p);
  var hitl = p.ask && p.ask.hitl && p.ask.hitl.type ? tr(t, 'hitl.' + p.ask.hitl.type, p.ask.hitl.type) : null;
  return React.createElement('div', { className: 'bsim-dock' },
    React.createElement('div', { className: 'bsim-dock-head' },
      React.createElement('span', { className: 'bsim-dock-title' },
        React.createElement(BizSimMark, { size: 14 }),
        React.createElement('strong', { className: 'bsim-dock-question', title: text(p.run.id, '') }, caseHeadline(t, p, tr(t, 'tab.title'))),
        React.createElement(DshTag, { tone: summary.tone }, summary.label),
        hitl ? React.createElement(DshTag, { tone: 'warn' }, hitl) : null),
      React.createElement('div', { className: 'bsim-dock-actions' },
        props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
          ? React.createElement(DshButton, {
            variant: 'ghost', size: 'sm',
            onClick: function () { openCockpitTab(props.sidebarRight, 'brief', props.sessionId); },
          }, tr(t, 'ambient.openBrief'))
          : null,
        React.createElement(DshButton, {
          variant: 'ghost', size: 'sm',
          'aria-expanded': !collapsed,
          onClick: function () { setCollapsed(!collapsed); },
        }, tr(t, collapsed ? 'ambient.expand' : 'ambient.collapse')))),
    !collapsed && steps.length
      ? React.createElement('div', { className: 'bsim-dock-steps' }, steps.map(function (step) {
        var dotState = step.state === 'ran' ? 'done'
          : (step.state === 'running' || step.state === 'active') ? 'active'
            : (step.state === 'blocked' || step.state === 'unreadable') ? 'blocked'
              : 'pending';
        var label = stepLabel(t, step.id);
        return React.createElement('span', { key: step.id, className: 'bsim-dock-step', title: label },
          React.createElement(DshStateDot, { state: dotState, size: 6 }),
          React.createElement('span', null, label));
      }))
      : null);
}

export function SessionRowMark(props) {
  var t = props.t || function (key) { return key; };
  var cached = usePassiveProjection(props.sessionId);
  if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
  return React.createElement('span', {
    className: 'bsim-row-mark',
    title: text(cached.data.run.id, tr(t, 'tab.title')),
    'aria-label': tr(t, 'tab.title'),
  }, React.createElement(BizSimMark, { size: 13 }));
}

export function SessionRowHover(props) {
  var t = props.t || function (key) { return key; };
  var cached = usePassiveProjection(props.sessionId);
  if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
  var summary = callSummaryTag(t, cached.data);
  var runId = text(cached.data.run.id, '');
  return React.createElement('div', { className: 'bsim-row-hover' },
    React.createElement('span', {
      className: 'bsim-note bsim-row-hover-title',
      title: runId || undefined,
      style: { margin: 0 },
    }, caseHeadline(t, cached.data, tr(t, 'tab.title'))),
    React.createElement(DshTag, { tone: summary.tone }, summary.label));
}

export function DeliverableTurnCard(props) {
  var t = props.t || function (key) { return key; };
  var cwd = useSessionCwd(props);
  var view = useProjection(cwdKey(props, cwd));
  var sid = props.sessionId || '';
  var seq = typeof props.seq === 'number' ? props.seq : (typeof props.turn === 'number' ? props.turn : 0);
  var tickState = React.useState(0);
  var setTick = tickState[1];
  React.useEffect(function () {
    if (sid && seq > (latestTurnBySession[sid] || 0)) {
      latestTurnBySession[sid] = seq;
      var listeners = (turnListenersBySession[sid] || []).slice();
      listeners.forEach(function (fn) { fn(); });
    }
    return subscribeTurnUpdate(sid, function () { setTick(function (v) { return v + 1; }); });
  }, [sid, seq]);
  if (!isBizSimView(view, props)) return null;
  if (sid && seq < (latestTurnBySession[sid] || 0)) return null;
  var p = view.data;
  var ready = p.readiness && (p.readiness.state === 'ready' || p.readiness.state === 'ready_with_gaps');
  if (!ready && !(p.final && p.final.exists)) return null;
  var summary = callSummaryTag(t, p);
  return React.createElement('div', { className: 'bsim-turn-card' },
    React.createElement('div', { className: 'bsim-turn-meta' },
      React.createElement(BizSimMark, { size: 14 }),
      React.createElement('strong', { title: text(p.run.id, '') }, tr(t, 'ambient.deliverable') + ' · ' + caseHeadline(t, p, '')),
      React.createElement(DshTag, { tone: summary.tone }, summary.label)),
    React.createElement('div', { className: 'bsim-dock-actions' },
      props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
        ? React.createElement(DshButton, {
          variant: 'ghost', size: 'sm',
          onClick: function () { openCockpitTab(props.sidebarRight, 'brief', props.sessionId); },
        }, tr(t, 'ambient.openBrief'))
        : null,
      p.final && p.final.exists
        ? React.createElement(DshButton, {
          variant: 'primary', size: 'sm',
          className: 'bsim-turn-card-final',
          onClick: function () {
            if (typeof props.openDocument === 'function') {
              var ok = props.openDocument(props.sessionId, p.run.path, 'deliverables/FINAL.md');
              if (ok) return;
            }
            if (typeof props.openFile === 'function' && p.run && p.run.path) {
              props.openFile(p.run.path + '/deliverables/FINAL.md');
            }
          },
        }, tr(t, 'doc.previewFinal'))
        : null));
}
