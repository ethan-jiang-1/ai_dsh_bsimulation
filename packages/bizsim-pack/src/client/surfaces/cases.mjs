// Client module: surfaces/cases.js.

import { React } from '../react.mjs';
import { DshButton, DshInput, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
import { caseQuestion, caseReadiness, groupCases, isClosedCaseRow, joinCases, rowNeedsHuman, sessionLivenessOf } from '../cases.mjs';
import { BizSimMark, RunSetState, localeOf, projectionState, relativeTime, toneForRecommendation, useDefaultWorkspaceName } from '../helpers.mjs';
import { FinalLink, Section, Skeleton, StateBox, Tag } from '../primitives.mjs';
import { normalizePath, useCases, useProjection } from '../store.mjs';
import { fill, text, tr } from '../style.mjs';
import { briefDocument, briefNotReady } from './brief.mjs';

export function CasesNavIcon(props) {
  return React.createElement(BizSimMark, { size: (props && props.size) || 16 });
}

export function CaseCard(props) {
  var t = props.t;
  var row = props.row;
  var workspace = props.workspace;
  var busy = props.busy;
  var phase = row.phase ? tr(t, 'phase.' + row.phase, row.phase) : '—';
  var updated = relativeTime(row.updatedAt, localeOf(props)) || text(row.updatedAt, '—');
  var cls = 'bsim-case' + (props.selected ? ' bsim-case--selected' : '');
  var select = typeof props.onSelect === 'function' ? function () { props.onSelect(row.path); } : undefined;
  var handleKeyDown = select ? function (event) {
    if (!event) return;
    if (event.target !== undefined && event.currentTarget !== undefined && event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      if (select) select();
    }
  } : undefined;
  var cardProps = select
    ? { className: cls, role: 'button', tabIndex: 0, 'aria-pressed': Boolean(props.selected), onClick: select, onKeyDown: handleKeyDown }
    : { className: cls };
  if (row.error) {
    var errorHint = /^decisions\/DECISIONS\.md:/i.test(String(row.error))
      ? tr(t, 'cases.unreadableDecisionsHint')
      : tr(t, 'cases.unreadableHint');
    return React.createElement('div', cardProps,
      React.createElement('p', { className: 'bsim-case-question-title', title: String(row.error) }, errorHint),
      React.createElement('div', { className: 'bsim-case-head' },
        React.createElement('span', { className: 'bsim-case-ws-pill' }, text(workspace.title, workspace.workspaceId)),
        React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
      React.createElement('div', { className: 'bsim-case-meta' },
        React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.unreadable')),
        React.createElement(DshButton, {
          type: 'button',
          disabled: true,
          variant: 'ghost',
          size: 'sm',
          className: 'bsim-ml-auto',
        }, tr(t, 'cases.open'))));
  }
  var recLabel = row.recommendation ? tr(t, 'recommendation.' + row.recommendation, row.recommendation) : null;
  return React.createElement('div', cardProps,
    React.createElement('div', { className: 'bsim-case-row' },
      React.createElement('div', { className: 'bsim-case-main' },
        React.createElement('p', { className: 'bsim-case-question-title' }, caseQuestion(t, row.question)),
        React.createElement('div', { className: 'bsim-case-meta' },
          recLabel ? React.createElement(Tag, { tone: toneForRecommendation(row.recommendation) }, recLabel) : null,
          row.pending === 'blocked'
            ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.blocked'))
            : row.pending === 'human_review' || (!row.pending && rowNeedsHuman(row))
              ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.humanReview'))
              : row.pending ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.pending')) : null,
          props.current ? React.createElement(Tag, { tone: 'success' }, tr(t, 'cases.current')) : null,
          React.createElement('span', { className: 'bsim-case-ws-pill' }, text(workspace.title, workspace.workspaceId)),
          React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—')),
          React.createElement('span', null, phase),
          React.createElement('time', { className: 'bsim-time', dateTime: text(row.updatedAt, ''), title: text(row.updatedAt, '') }, updated),
          React.createElement(Tag, { tone: 'neutral' }, caseReadiness(t, row.ready)),
          (function () {
            var liveness = props.sessionLiveness || (row.session === 'linked' ? 'live' : 'unlinked');
            var tagTone = liveness === 'live' ? 'success' : 'warn';
            var tagKey = liveness === 'live' ? 'cases.linked' : (liveness === 'stale' ? 'cases.sessionStale' : 'cases.unlinked');
            return React.createElement(Tag, { tone: tagTone }, tr(t, tagKey));
          })())),
      React.createElement(DshButton, {
        type: 'button',
        disabled: Boolean(busy || props.disableOpen),
        variant: 'primary',
        size: 'sm',
        className: 'bsim-ml-auto',
        onClick: function (event) {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
          props.open();
        },
      }, busy ? tr(t, 'cases.opening') : tr(t, 'cases.open'))));
}

function CaseDetailPane(props) {
  var t = props.t;
  var selected = props.selected;
  var key = selected ? selected.row.path : null;
  var view = useProjection(key);
  if (!selected) return null;
  var docSessionId = (selected.row && selected.row.sessionId) || props.sessionId || null;
  var openDetailDocument = typeof props.openDocument === 'function'
    ? function (sid, rpath, rel) {
      if (props.openDocument(sid, rpath, rel) !== false) return true;
      if (typeof props.openWithDoc === 'function') { props.openWithDoc(rel); return true; }
      return false;
    }
    : undefined;
  var p = view.data;
  var state = projectionState(view);
  var body = view.loading && !p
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
              ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, openDocument: openDetailDocument })
              : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: docSessionId, preferRunHref: true, openDocument: openDetailDocument });
  return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': selected.row.slug || tr(t, 'brief.title') },
    React.createElement('div', { className: 'bsim-cases-detail-head' },
      React.createElement('div', { style: { minWidth: 0, flex: '1 1 200px', overflowWrap: 'anywhere' } },
        React.createElement('div', { className: 'bsim-case-question-title', style: { marginBottom: 4 } }, caseQuestion(t, selected.row.question)),
        React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } },
          React.createElement('span', { className: 'bsim-case-ws-pill' }, text(selected.workspace.title, selected.workspace.workspaceId)),
          React.createElement('span', { className: 'bsim-case-slug' }, text(selected.row.slug, '')))),
      React.createElement('div', { style: { display: 'flex', gap: 6, flexShrink: 0 } },
        React.createElement(DshButton, { type: 'button', variant: 'primary', size: 'sm', disabled: Boolean(selected.row.error) || props.busy || props.disableOpen, onClick: props.open }, props.busy ? tr(t, 'cases.opening') : tr(t, 'cases.open')),
        React.createElement(DshButton, { type: 'button', variant: 'ghost', size: 'sm', onClick: props.close }, tr(t, 'cases.closePreview')))),
    body);
}

function filterItems(items, filter, query) {
  var q = String(query || '').trim().toLowerCase();
  return items.filter(function (item) {
    if (filter === 'needsYou' && !rowNeedsHuman(item.row)) return false;
    if (filter === 'active' && (isClosedCaseRow(item.row) || rowNeedsHuman(item.row))) return false;
    if (filter === 'closed' && !isClosedCaseRow(item.row)) return false;
    if (!q) return true;
    var hay = [item.workspace.title, item.workspace.workspaceId, item.row.slug, item.row.question].join(' ').toLowerCase();
    return hay.indexOf(q) >= 0;
  });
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
  React.useEffect(function () {
    if (!selectedPath || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
    var onKey = function (event) {
      if (event && event.key === 'Escape') setSelectedPath(null);
    };
    document.addEventListener('keydown', onKey);
    return function () { document.removeEventListener('keydown', onKey); };
  }, [selectedPath]);
  var loaded = useCases(props.workspaces, refresh, resolvedSessionId);
  var view = loaded.view;
  var joined = joinCases(loaded.items, view.rows, loaded.paths);
  var snapshot = loaded.snapshot;
  var workspaceError = snapshot && snapshot.error ? text(snapshot.error.message, String(snapshot.error)) : null;
  var workspacePending = !snapshot || snapshot.phase !== 'ready';
  var openState = React.useState({ id: null, error: null });
  var opening = openState[0];
  var setOpening = openState[1];
  var pickState = React.useState({ busy: false, error: null, canceled: false, workspace: null });
  var picking = pickState[0];
  var setPicking = pickState[1];
  var defaultWsState = React.useState({ busy: false, error: null });
  var switchingDefault = defaultWsState[0];
  var setSwitchingDefault = defaultWsState[1];
  var defaultWsName = useDefaultWorkspaceName(!workspacePending && !view.loading && !view.error && joined.cases.length === 0 && typeof props.onUseDefaultWorkspace === 'function');
  var pickGuardRef = React.useRef({ mounted: true, timer: null, seq: 0 });
  React.useEffect(function () {
    var guard = pickGuardRef.current;
    guard.mounted = true;
    return function () {
      guard.mounted = false;
      if (guard.timer) { clearTimeout(guard.timer); guard.timer = null; }
    };
  }, []);
  var retry = function () { setRefresh(refresh + 1); };
  var retryButton = React.createElement('div', { style: { marginTop: 6 } },
    React.createElement(DshButton, { type: 'button', variant: 'ghost', size: 'sm', onClick: retry }, tr(t, 'cases.refresh')));
  function openSelected(workspaceId, runPath, options) {
    if (typeof props.openCase !== 'function') {
      setOpening({ id: null, error: tr(t, 'cases.noService') });
      return;
    }
    var token = runPath || workspaceId;
    setOpening({ id: token, error: null });
    props.openCase(workspaceId, runPath, options).then(function () {
      setOpening({ id: null, error: null });
    }).catch(function (error) {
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
  var headBar = React.createElement('div', { className: 'bsim-cases-head' },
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
      newAction));
  var wrapMaster = function (content) {
    return React.createElement('section', {
      className: 'bsim-cases-page' + (selectedPath ? ' bsim-cases-page--detail' : ''),
      'aria-label': tr(t, 'cases.title'),
      onKeyDown: function (event) {
        if (event && event.key === 'Escape' && selectedPath) setSelectedPath(null);
      },
    }, React.createElement('div', { className: 'bsim-cases-master' },
      React.createElement('div', { className: 'bsim-cases-inner' }, headBar, content)));
  };
  if (!props.workspaces) return wrapMaster(React.createElement(StateBox, { error: true }, tr(t, 'cases.noService')));
  if (workspaceError) return wrapMaster(React.createElement('div', null, React.createElement(StateBox, { error: true }, tr(t, 'cases.error'), retryButton)));
  if ((workspacePending || view.loading) && joined.cases.length === 0) return wrapMaster(React.createElement(Skeleton, null));
  if (view.error && joined.cases.length === 0) return wrapMaster(React.createElement('div', null, React.createElement(StateBox, { error: true }, tr(t, 'cases.error'), retryButton)));
  if (joined.cases.length === 0) {
    return wrapMaster(React.createElement('div', null,
      React.createElement(StateBox, null, tr(t, 'cases.empty')),
      React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.entryHint')),
      React.createElement('p', { className: 'bsim-note' }, tr(t, 'new.taskDetail')),
      React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.pickHint')),
      React.createElement('div', { style: { marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' } },
        typeof props.onUseDefaultWorkspace === 'function'
          ? React.createElement(DshButton, {
            type: 'button', variant: 'primary', size: 'sm', disabled: switchingDefault.busy,
            onClick: function () {
              if (switchingDefault.busy) return;
              setSwitchingDefault({ busy: true, error: null });
              Promise.resolve().then(function () { return props.onUseDefaultWorkspace(); }).then(function () {
                setSwitchingDefault({ busy: false, error: null });
                retry();
              }).catch(function (error) {
                setSwitchingDefault({ busy: false, error: error && error.message ? error.message : String(error) });
              });
            },
          }, switchingDefault.busy ? tr(t, 'settings.switchingWorkspace') : fill(tr(t, 'settings.useDefaultBsimWorkspace'), { name: defaultWsName }))
          : null,
        React.createElement(DshButton, {
          type: 'button', variant: typeof props.onUseDefaultWorkspace === 'function' ? 'outline' : 'primary', size: 'sm',
          disabled: picking.busy || typeof props.pickProject !== 'function',
          onClick: function () {
            if (picking.busy || typeof props.pickProject !== 'function') return;
            var guard = pickGuardRef.current;
            var clearTimer = function () { if (guard.timer) { clearTimeout(guard.timer); guard.timer = null; } };
            guard.seq += 1;
            var activeSeq = guard.seq;
            clearTimer();
            var timeoutMs = typeof props.pickTimeoutMs === 'number' && props.pickTimeoutMs > 0 ? props.pickTimeoutMs : 10000;
            var settled = false;
            setPicking({ busy: true, error: null, canceled: false, workspace: picking.workspace });
            guard.timer = setTimeout(function () {
              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
              settled = true;
              guard.timer = null;
              setPicking(function (prev) { return { busy: false, error: tr(t, 'cases.pickUnavailable'), canceled: false, workspace: prev.workspace }; });
            }, timeoutMs);
            Promise.resolve().then(function () { return props.pickProject(); }).then(function (picked) {
              if (guard.seq === activeSeq) clearTimer();
              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
              settled = true;
              setPicking(function (prev) { return { busy: false, error: null, canceled: picked === null, workspace: picked || prev.workspace }; });
              if (picked) retry();
            }).catch(function (error) {
              if (guard.seq === activeSeq) clearTimer();
              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
              settled = true;
              setPicking(function (prev) {
                return { busy: false, error: error && error.message ? error.message : String(error), canceled: false, workspace: prev.workspace };
              });
            });
          },
        }, picking.busy ? tr(t, 'cases.picking') : tr(t, 'cases.pickProject'))),
      switchingDefault.error ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.switchFailed') + ': ' + switchingDefault.error) : null,
      picking.canceled ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.pickCanceled')) : null,
      picking.error ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'cases.pickFailed') + ': ' + picking.error) : null,
      joined.notRun ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null));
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
  var filtered = filterItems(joined.cases, filter, search);
  var groups = groupCases(filtered, boundRun);
  var selectedItem = selectedPath ? joined.cases.find(function (item) { return normalizePath(item.row.path) === normalizePath(selectedPath); }) || null : null;
  var openItem = function (item, openDoc) {
    if (!item || item.row.error) return;
    openSelected(item.workspace.workspaceId, item.row.path, { view: item.row.session === 'linked', workspacePath: item.workspace.path, sessionId: item.row.sessionId || undefined, openDoc: openDoc });
  };
  var anyOpening = opening.id !== null;
  var renderGroup = function (key, label, items) {
    if (!items.length) return null;
    return React.createElement(Section, { key: key, title: label }, React.createElement('div', { className: 'bsim-list' }, items.map(function (item) {
      return React.createElement(CaseCard, {
        key: item.row.path, t: t, locale: props.locale, workspace: item.workspace, row: item.row,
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
      renderGroup('closed', tr(t, 'cases.closed'), groups.closed)));
  return React.createElement('section', {
    className: 'bsim-cases-page' + (selectedItem ? ' bsim-cases-page--detail' : ''), 'aria-label': tr(t, 'cases.title'),
    onKeyDown: function (event) { if (event && event.key === 'Escape' && selectedItem) setSelectedPath(null); },
  },
  masterContent,
  selectedItem
    ? React.createElement(CaseDetailPane, {
      t: t,
      selected: selectedItem,
      sessionId: (selectedItem.row && selectedItem.row.sessionId) || resolvedSessionId || fallbackSessionId || null,
      openDocument: props.openDocument,
      openWithDoc: function (rel) { openItem(selectedItem, rel); },
      busy: Boolean(opening.id === selectedItem.row.path),
      disableOpen: anyOpening && opening.id !== selectedItem.row.path,
      open: function () { openItem(selectedItem); },
      close: function () { setSelectedPath(null); },
    })
    : null);
}
