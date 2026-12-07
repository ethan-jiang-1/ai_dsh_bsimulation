// Client module: surfaces/cases.js.

import { React } from '../react.mjs';
import { classifyPickerError, createLatestAction, resolvePickerTimeoutMs } from '../async-guard.mjs';
import { DshButton, DshInput, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
import { caseQuestion, groupCases, isClosedCaseRow, joinCases, rowNeedsHuman, sessionLivenessOf, unreadableRowHint } from '../cases.mjs';
import { RunSetState, projectionState, useDefaultWorkspaceName } from '../helpers.mjs';
import { isDshDefaultWorkspacePath } from './intake-actions.mjs';
import { CaseCard, CasesNavIcon } from './case-card.mjs';
export { CaseCard, CasesNavIcon };
import { FinalLink, Section, Skeleton, StateBox } from '../primitives.mjs';
import { normalizePath, useCases, useProjection } from '../store.mjs';
import { fill, text, tr } from '../style.mjs';
import { briefDocument, briefNotReady } from './brief.mjs';

function unreadableDetailBody(t, row) {
  return React.createElement(StateBox, { error: true },
    React.createElement('div', null, unreadableRowHint(t, row)),
    row && row.error
      ? React.createElement('p', { className: 'bsim-note bsim-note--muted', style: { marginTop: 6 } }, String(row.error))
      : null);
}

function CaseDetailPane(props) {
  var t = props.t;
  var selected = props.selected;
  var rowError = selected && selected.row && selected.row.error ? String(selected.row.error) : '';
  var key = selected && !rowError ? selected.row.path : null;
  var view = useProjection(key);
  if (!selected) return null;
  var docSessionId = (selected.row && selected.row.sessionId) || props.sessionId || null;
  var openDetailDocument = typeof props.openWithDoc === 'function'
    ? function (_sid, _rpath, rel) { props.openWithDoc(rel); return true; }
    : (typeof props.openDocument === 'function'
      ? function (sid, rpath, rel) { return props.openDocument(sid, rpath, rel) !== false; }
      : undefined);
  var p = view.data;
  var state = projectionState(view);
  var body = rowError
    ? unreadableDetailBody(t, selected.row)
    : view.loading && !p
      ? React.createElement(Skeleton, null)
      : state.kind === 'run-set'
        ? React.createElement(RunSetState, { t: t, workspace: state.workspace, runSet: selected.row.path })
        : state.kind === 'no-case'
          ? React.createElement(StateBox, null, React.createElement('div', null, tr(t, 'brief.noCase')), React.createElement('div', null, tr(t, 'brief.noCaseHint')))
          : !p
            ? React.createElement(StateBox, { error: true }, tr(t, 'brief.error'))
            : p.legacy
              ? React.createElement(StateBox, null,
                React.createElement('div', null, tr(t, 'brief.legacy')),
                React.createElement(FinalLink, { cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, runPath: p.run ? p.run.path : selected.row.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: openDetailDocument, label: tr(t, 'brief.final') }))
              : p.readiness && p.readiness.state === 'not_ready'
                ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, readonly: true, openDocument: openDetailDocument })
                : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, readonly: true, openDocument: openDetailDocument });
  var detailTitle = rowError
    ? text(selected.row.slug, tr(t, 'cases.unreadable'))
    : caseQuestion(t, selected.row.question);
  return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': selected.row.slug || tr(t, 'brief.title') },
    React.createElement('div', { className: 'bsim-cases-detail-head' },
      React.createElement('div', { style: { minWidth: 0, flex: '1 1 200px', overflowWrap: 'anywhere' } },
        React.createElement('div', { className: 'bsim-case-question-title', style: { marginBottom: 4 }, title: text(selected.row.slug, '') || undefined }, detailTitle),
        props.showWorkspace
          ? React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
            React.createElement('span', { className: 'bsim-case-ws-pill' }, text(selected.workspace.title, selected.workspace.workspaceId)))
          : null),
      React.createElement('div', { style: { display: 'flex', gap: 6, flexShrink: 0 } },
        React.createElement(DshButton, { type: 'button', variant: 'primary', size: 'sm', disabled: Boolean(selected.row.error) || props.busy || props.disableOpen, onClick: props.open }, props.busy ? tr(t, 'cases.opening') : tr(t, 'cases.open')),
        React.createElement(DshButton, { type: 'button', variant: 'ghost', size: 'sm', onClick: props.close }, tr(t, 'cases.closePreview')))),
    props.openError
      ? React.createElement('div', { className: 'bsim-state bsim-state--error bsim-cases-detail-error', role: 'alert', style: { marginBottom: 10 } }, tr(t, 'cases.openFailed') + ': ' + props.openError)
      : null,
    body);
}

function filterItems(items, filter, query) {
  var q = String(query || '').trim().toLowerCase();
  return items.filter(function (item) {
    var hasRowError = Boolean(item.row && item.row.error);
    if (filter === 'needsYou' && (hasRowError || !rowNeedsHuman(item.row))) return false;
    if (filter === 'active' && (hasRowError || isClosedCaseRow(item.row) || rowNeedsHuman(item.row))) return false;
    if (filter === 'closed' && (hasRowError || !isClosedCaseRow(item.row))) return false;
    if (!q) return true;
    var hay = [item.workspace.title, item.workspace.workspaceId, item.row.slug, item.row.question].join(' ').toLowerCase();
    return hay.indexOf(q) >= 0;
  });
}

function resolveEmptyStatePrimary(t, hasCustomWorkspace, defaultWsName, busy, props) {
  var action = hasCustomWorkspace
    ? (typeof props.onNewSimulation === 'function' ? props.onNewSimulation : (typeof props.onUseDefaultWorkspace === 'function' ? props.onUseDefaultWorkspace : null))
    : (typeof props.onUseDefaultWorkspace === 'function' ? props.onUseDefaultWorkspace : (typeof props.onNewSimulation === 'function' ? props.onNewSimulation : null));
  var label = busy
    ? tr(t, 'settings.switchingWorkspace')
    : (!hasCustomWorkspace && defaultWsName && defaultWsName !== 'default-bsim-workspace'
      ? fill(tr(t, 'settings.useDefaultBsimWorkspace'), { name: defaultWsName })
      : tr(t, 'cases.startFirst'));
  return { action: action, label: label };
}

export function Cases(props) {
  var t = props.t || function (key) { return key; };
  var resolvedSessionId = props.useSessions
    ? props.useSessions(function (state) {
      var byId = state && state.byId ? state.byId : {};
      if (props.sessionId && byId[props.sessionId]) return props.sessionId;
      var keys = Object.keys(byId);
      for (var i = 0; i < keys.length; i += 1) {
        var candidate = byId[keys[i]];
        if (candidate && candidate.retainedBy && (candidate.retainedBy.mainView || 0) > 0) {
          return candidate.id || keys[i];
        }
      }
      return props.sessionId;
    })
    : props.sessionId;
  var currentCwd = props.useSessions
    ? props.useSessions(function (state) {
      var session = state && state.byId && resolvedSessionId ? state.byId[resolvedSessionId] : undefined;
      return session ? session.cwd : undefined;
    })
    : undefined;
  var fallbackSessionId = props.useSessions
    ? props.useSessions(function (state) {
      var byId = state && state.byId ? state.byId : {};
      var keys = Object.keys(byId);
      return keys.length > 0 ? ((byId[keys[0]] && byId[keys[0]].id) || keys[0]) : undefined;
    })
    : undefined;
  var hookSessionSnapshot = props.useSessions ? props.useSessions(function (state) { return state; }) : null;
  var sessionsList = props.sessions && props.sessions.list ? props.sessions.list : null;
  var sessionTickState = React.useState(0);
  var setSessionTick = sessionTickState[1];
  React.useEffect(function () {
    if (!sessionsList || typeof sessionsList.subscribe !== 'function') return undefined;
    return sessionsList.subscribe(function () { setSessionTick(function (v) { return v + 1; }); });
  }, [sessionsList]);
  var listSessionSnapshot = sessionsList && typeof sessionsList.getSnapshot === 'function' ? sessionsList.getSnapshot() : null;
  var sessionSnapshot = listSessionSnapshot || hookSessionSnapshot;
  var refreshState = React.useState(0);
  var refresh = refreshState[0];
  var setRefresh = refreshState[1];
  var filterState = React.useState('all');
  var filter = filterState[0];
  var setFilter = filterState[1];
  var searchState = React.useState('');
  var search = searchState[0];
  var setSearch = searchState[1];
  var selectedState = React.useState(null);
  var selectedPath = selectedState[0];
  var setSelectedPath = selectedState[1];
  var hasHostOverlay = function () {
    return typeof document !== 'undefined'
      && typeof document.querySelector === 'function'
      && Boolean(document.querySelector('[data-shortcut-modal], [role="dialog"], [role="menu"], [role="listbox"]'));
  };
  React.useEffect(function () {
    if (!selectedPath || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
    var onKey = function (event) {
      if (!event || event.key !== 'Escape' || event.defaultPrevented) return;
      if (hasHostOverlay()) return;
      setSelectedPath(null);
    };
    document.addEventListener('keydown', onKey);
    return function () { document.removeEventListener('keydown', onKey); };
  }, [selectedPath]);
  var loaded = useCases(props.workspaces, refresh, resolvedSessionId);
  var view = loaded.view;
  var joined = joinCases(loaded.items, view.rows, loaded.paths);
  var filtered = filterItems(joined.cases, filter, search);
  var selectedItem = selectedPath ? filtered.find(function (item) { return normalizePath(item.row.path) === normalizePath(selectedPath); }) || null : null;
  var snapshot = loaded.snapshot;
  var workspaceError = snapshot && snapshot.error ? text(snapshot.error.message, String(snapshot.error)) : null;
  var workspacePending = !snapshot || snapshot.phase !== 'ready';
  React.useEffect(function () {
    if (selectedPath && !workspacePending && !view.loading && !selectedItem) {
      setSelectedPath(null);
    }
  }, [selectedPath, workspacePending, view.loading, selectedItem]);
  var openState = React.useState({ id: null, error: null });
  var opening = openState[0];
  var setOpening = openState[1];
  var pickState = React.useState({ busy: false, error: null, canceled: false, workspace: null });
  var picking = pickState[0];
  var setPicking = pickState[1];
  var defaultWsState = React.useState({ busy: false, error: null });
  var switchingDefault = defaultWsState[0];
  var setSwitchingDefault = defaultWsState[1];
  var hasCustomWorkspace = loaded.items.some(function (w) {
    return Boolean(w && w.path && !isDshDefaultWorkspacePath(w.path));
  });
  var hasAbnormalEmptyRow = Array.isArray(view.rows) && view.rows.some(function (r) {
    return Boolean(r && (r.error || r.legacyRun));
  });
  var defaultWsName = useDefaultWorkspaceName(!workspacePending && !view.loading && !view.error && joined.cases.length === 0 && !hasCustomWorkspace && typeof props.onUseDefaultWorkspace === 'function');
  var pickActionRef = React.useRef(null);
  if (!pickActionRef.current) pickActionRef.current = createLatestAction();
  var mountedRef = React.useRef(true);
  React.useEffect(function () {
    mountedRef.current = true;
    return function () {
      mountedRef.current = false;
      if (pickActionRef.current) pickActionRef.current.cancel();
    };
  }, []);
  var retry = function () { setRefresh(refresh + 1); };
  var retryButton = React.createElement('div', { style: { marginTop: 6 } },
    React.createElement(DshButton, { type: 'button', variant: 'ghost', size: 'sm', onClick: retry }, tr(t, 'cases.refresh')));
  var openSeqRef = React.useRef(0);
  function openSelected(workspaceId, runPath, options) {
    if (typeof props.openCase !== 'function') {
      setOpening({ id: null, error: tr(t, 'cases.noService') });
      return;
    }
    var seq = ++openSeqRef.current;
    var token = runPath || workspaceId;
    setOpening({ id: token, error: null });
    props.openCase(workspaceId, runPath, options).then(function () {
      if (!mountedRef.current || openSeqRef.current !== seq) return;
      setOpening({ id: null, error: null });
    }).catch(function (error) {
      if (!mountedRef.current || openSeqRef.current !== seq) return;
      setOpening({ id: null, error: error && error.message ? error.message : String(error) });
    });
  }
  var count = joined.cases.length;
  var newAction = React.createElement(DshButton, {
    variant: 'primary',
    size: 'sm',
    onClick: function () {
      var start = typeof props.onNewSimulation === 'function' ? props.onNewSimulation : null;
      if (!start) return;
      Promise.resolve(start()).catch(function (error) {
        setOpening({ id: null, error: error && error.message ? error.message : String(error) });
      });
    },
  }, tr(t, 'cases.newSession'));
  var renderHeadBar = function (showNewAction) {
    return React.createElement('div', { className: 'bsim-cases-head' },
      React.createElement('div', { style: { display: 'flex', alignItems: 'baseline', gap: 10 } },
        React.createElement('h1', null, tr(t, 'cases.title')),
        count ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'cases.found').replace('{n}', String(count))) : null),
      React.createElement('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
        React.createElement(DshButton, {
          type: 'button',
          variant: 'ghost',
          size: 'sm',
          onClick: retry,
        }, tr(t, 'cases.refresh')),
        showNewAction ? newAction : null));
  };
  var headBar = renderHeadBar(count > 0);
  var wrapMaster = function (content, showNewAction) {
    return React.createElement('section', {
      className: 'bsim-cases-page',
      'aria-label': tr(t, 'cases.title'),
      onKeyDown: function (event) {
        if (event && event.key === 'Escape' && !event.defaultPrevented && !hasHostOverlay() && selectedPath) setSelectedPath(null);
      },
    }, React.createElement('div', { className: 'bsim-cases-master' },
      React.createElement('div', { className: 'bsim-cases-inner' }, renderHeadBar(showNewAction !== false), content)));
  };
  if (!props.workspaces) return wrapMaster(React.createElement(StateBox, { error: true }, tr(t, 'cases.noService')));
  if (workspaceError) return wrapMaster(React.createElement('div', null, React.createElement(StateBox, { error: true }, tr(t, 'cases.error'), retryButton)));
  if ((workspacePending || view.loading) && joined.cases.length === 0) return wrapMaster(React.createElement(Skeleton, null), false);
  if (view.error && joined.cases.length === 0) return wrapMaster(React.createElement('div', null, React.createElement(StateBox, { error: true }, tr(t, 'cases.error'), retryButton)), false);
  if (joined.cases.length === 0) {
    var emptyPrimary = resolveEmptyStatePrimary(t, hasCustomWorkspace, defaultWsName, switchingDefault.busy, props);
    var primaryStart = emptyPrimary.action;
    var primaryLabel = emptyPrimary.label;
    return wrapMaster(React.createElement('div', null,
      React.createElement(StateBox, null, tr(t, 'cases.empty')),
      React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.entryHint')),
      primaryStart
        ? React.createElement('div', { style: { marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' } },
          React.createElement(DshButton, {
            type: 'button', variant: 'primary', size: 'sm', disabled: switchingDefault.busy,
            onClick: function () {
              if (switchingDefault.busy) return;
              setSwitchingDefault({ busy: true, error: null });
              Promise.resolve().then(function () { return primaryStart(); }).then(function () {
                setSwitchingDefault({ busy: false, error: null });
                retry();
              }).catch(function (error) {
                setSwitchingDefault({ busy: false, error: error && error.message ? error.message : String(error) });
              });
            },
          }, primaryLabel))
        : null,
      React.createElement('details', { className: 'bsim-cases-advanced' },
        React.createElement('summary', null, tr(t, 'cases.advancedToggle')),
        React.createElement('p', { className: 'bsim-note', style: { marginTop: 6 } }, tr(t, 'cases.pickHint')),
        React.createElement('div', { style: { marginTop: 6, display: 'flex', gap: 8, flexWrap: 'wrap' } },
          React.createElement(DshButton, {
            type: 'button', variant: primaryStart ? 'outline' : 'primary', size: 'sm',
            disabled: picking.busy || typeof props.pickProject !== 'function',
            onClick: function () {
              if (picking.busy || typeof props.pickProject !== 'function') return;
              var timeoutMs = resolvePickerTimeoutMs(props.pickTimeoutMs);
              setPicking({ busy: true, error: null, canceled: false, workspace: picking.workspace });
              pickActionRef.current.run(function () {
                return props.pickProject();
              }, { timeoutMs: timeoutMs }).then(function (res) {
                if (!mountedRef.current || res.stale) return;
                var picked = res.value;
                setPicking(function (prev) { return { busy: false, error: null, canceled: picked === null, workspace: picked || prev.workspace }; });
                if (picked) retry();
              }).catch(function (error) {
                if (!mountedRef.current) return;
                var kind = classifyPickerError(error);
                var msg = kind === 'no-picker'
                  ? tr(t, 'cases.pickUnavailable')
                  : kind === 'timeout'
                    ? tr(t, 'cases.pickTimeout')
                    : (error && error.message ? error.message : String(error));
                setPicking(function (prev) {
                  return { busy: false, error: msg, canceled: false, workspace: prev.workspace };
                });
              });
            },
          }, picking.busy ? tr(t, 'cases.picking') : tr(t, 'cases.pickProject')))),
      switchingDefault.error ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.switchFailed') + ': ' + switchingDefault.error) : null,
      picking.canceled ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.pickCanceled')) : null,
      picking.error ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'cases.pickFailed') + ': ' + picking.error) : null,
      joined.notRun && hasAbnormalEmptyRow ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null), false);
  }
  var hostBound = !!view && view.currentRun !== undefined;
  var boundRun = hostBound ? view.currentRun : currentCwd;
  if (!hostBound) {
    for (var boundIndex = 0; boundIndex < joined.cases.length; boundIndex += 1) {
      if (resolvedSessionId && joined.cases[boundIndex].row.sessionId === resolvedSessionId) {
        boundRun = joined.cases[boundIndex].row.path;
        break;
      }
    }
  }
  var groups = groupCases(filtered, boundRun);
  var openItem = function (item, openDoc) {
    if (!item || item.row.error) return;
    openSelected(item.workspace.workspaceId, item.row.path, { view: true, workspacePath: item.workspace.path, sessionId: item.row.sessionId || undefined, openDoc: openDoc });
  };
  var anyOpening = opening.id !== null;
  var showWorkspace = joined.workspaceCount > 1;
  var renderGroup = function (key, label, items) {
    if (!items.length) return null;
    return React.createElement(Section, { key: key, title: label }, React.createElement('div', { className: 'bsim-list' }, items.map(function (item) {
      return React.createElement(CaseCard, {
        key: item.row.path, t: t, locale: props.locale, workspace: item.workspace, row: item.row,
        showWorkspace: showWorkspace,
        sessionLiveness: sessionLivenessOf(item.row, sessionSnapshot, snapshot),
        selected: Boolean(selectedItem && normalizePath(item.row.path) === normalizePath(selectedItem.row.path)),
        current: Boolean(boundRun) && normalizePath(item.row.path) === normalizePath(boundRun),
        busy: opening.id === item.row.path,
        disableOpen: anyOpening && opening.id !== item.row.path,
        onSelect: function (nextPath) { setSelectedPath(nextPath); }, open: function () { openItem(item); },
      });
    })));
  };
  var filters = [['all', 'cases.filterAll'], ['needsYou', 'cases.filterAttention'], ['active', 'cases.filterActive'], ['closed', 'cases.filterClosed']];
  var searchProps = { type: 'search', 'aria-label': tr(t, 'cases.searchPlaceholder'), placeholder: tr(t, 'cases.searchPlaceholder'), value: search, onChange: function (event) { setSearch(event && event.target ? event.target.value : ''); } };
  var masterContent = React.createElement('div', { className: 'bsim-cases-master' },
    React.createElement('div', { className: 'bsim-cases-inner' },
      headBar,
      React.createElement('div', { className: 'bsim-filter-row', role: 'group', 'aria-label': tr(t, 'cases.title') }, filters.map(function (pair) {
        var active = filter === pair[0];
        return React.createElement('button', { key: pair[0], type: 'button', 'aria-pressed': active, className: 'bsim-filter-pill' + (active ? ' bsim-filter-pill--active' : ''), onClick: function () { setFilter(pair[0]); } }, tr(t, pair[1]));
      })),
      React.createElement('div', { className: 'bsim-search-row' }, React.createElement(hasDshPrimitives() || (PRIMITIVES && isHostPrimitive(PRIMITIVES.Input)) ? DshInput : 'input', searchProps)),
      view.error ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'cases.error'), retryButton) : null,
      opening.error ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'cases.openFailed') + ': ' + opening.error) : null,
      joined.notRun ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null,
      filtered.length === 0 ? React.createElement(StateBox, null, tr(t, 'cases.noMatches')) : null,
      renderGroup('needsYou', tr(t, 'cases.needsYou'), groups.needsYou),
      renderGroup('active', tr(t, 'cases.active'), groups.active),
      renderGroup('closed', tr(t, 'cases.closed'), groups.closed),
      renderGroup('unreadable', tr(t, 'cases.unreadableGroup'), groups.unreadable)));
  return React.createElement('section', {
    className: 'bsim-cases-page' + (selectedItem ? ' bsim-cases-page--detail' : ''), 'aria-label': tr(t, 'cases.title'),
    onKeyDown: function (event) { if (event && event.key === 'Escape' && !event.defaultPrevented && !hasHostOverlay() && selectedItem) setSelectedPath(null); },
  },
  masterContent,
  selectedItem
    ? React.createElement(CaseDetailPane, {
      t: t,
      selected: selectedItem,
      showWorkspace: showWorkspace,
      sessionId: (selectedItem.row && selectedItem.row.sessionId) || resolvedSessionId || fallbackSessionId || null,
      openDocument: props.openDocument,
      openWithDoc: typeof props.openCase === 'function' ? function (rel) { openItem(selectedItem, rel); } : undefined,
      openError: opening.error,
      busy: Boolean(opening.id === selectedItem.row.path),
      disableOpen: anyOpening && opening.id !== selectedItem.row.path,
      open: function () { openItem(selectedItem); },
      close: function () { setSelectedPath(null); },
    })
    : null);
}
