// Client module: store.js.

import { React } from './react.mjs';
import { KIND, MAX_CASE_PATHS, POLL_MS } from './constants.mjs';
import { begin, bump, createGeneration, isCurrent } from './async-guard.mjs';

    // --- Host bridge: one store, conditional fetch, polling hooks ---
    export var store = {};
    var storeGeneration = createGeneration();
    var passiveBySession = {};
    var passiveSeeded = {};
    var passiveListeners = {};
    var autoOpenedSessions = {};
    var decisionViewCounts = {};
    var decisionViewListeners = {};
    var resetHooks = [];
    var subscribeHooks = [];
    var dataHooks = [];

    function decisionViewKey(sessionId) {
      return sessionId ? String(sessionId) : '*';
    }
    export function retainDecisionView(sessionId) {
      var key = decisionViewKey(sessionId);
      var prev = decisionViewCounts[key] || 0;
      decisionViewCounts[key] = prev + 1;
      if (prev === 0 && decisionViewListeners[key]) {
        decisionViewListeners[key].slice().forEach(function (fn) { fn(true); });
      }
      return function () {
        var cur = decisionViewCounts[key] || 0;
        if (cur > 1) {
          decisionViewCounts[key] = cur - 1;
        } else if (cur === 1) {
          delete decisionViewCounts[key];
          if (decisionViewListeners[key]) {
            decisionViewListeners[key].slice().forEach(function (fn) { fn(false); });
          }
        }
      };
    }
    export function useDecisionViewActive(sessionId) {
      var key = decisionViewKey(sessionId);
      var s = React.useState(Boolean(decisionViewCounts[key] > 0));
      React.useEffect(function () {
        var list = (decisionViewListeners[key] = decisionViewListeners[key] || []);
        list.push(s[1]);
        s[1](Boolean(decisionViewCounts[key] > 0));
        return function () {
          if (!decisionViewListeners[key]) return;
          decisionViewListeners[key] = decisionViewListeners[key].filter(function (fn) { return fn !== s[1]; });
          if (decisionViewListeners[key].length === 0) delete decisionViewListeners[key];
        };
      }, [key]);
      return s[0];
    }
    export function hasAutoOpenedSession(sessionId) { return Boolean(sessionId && autoOpenedSessions[sessionId]); }
    export function markAutoOpenedSession(sessionId) { if (sessionId) autoOpenedSessions[sessionId] = true; }
    export function tryAutoOpenCockpitTab(sidebarRight, sessionId) {
      if (!sessionId || hasAutoOpenedSession(sessionId)) return true;
      if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return false;
      try {
        sidebarRight.openTab(KIND, { params: { section: 'brief' } });
        markAutoOpenedSession(sessionId);
        return true;
      } catch (_error) {
        // bizsim-lint-allow no-silent-error-collapse: DSH sidebarRight.openTab throws until the session pane React tree calls adopt(sessionId); caller retries on a bounded backoff
        return false;
      }
    }
    function notifyPassive(sessionId) {
      var list = sessionId ? passiveListeners[sessionId] : null;
      if (list) list.slice().forEach(function (fn) { fn(); });
    }
    export function usePassiveProjection(sessionId) {
      var setTick = React.useState(0)[1];
      React.useEffect(function () {
        if (!sessionId) return undefined;
        var fn = function () { setTick(function (v) { return v + 1; }); };
        (passiveListeners[sessionId] = passiveListeners[sessionId] || []).push(fn);
        return function () {
          if (!passiveListeners[sessionId]) return;
          passiveListeners[sessionId] = passiveListeners[sessionId].filter(function (item) { return item !== fn; });
          if (passiveListeners[sessionId].length === 0) delete passiveListeners[sessionId];
        };
      }, [sessionId]);
      return getCachedProjection(sessionId);
    }
    export function onStoreReset(fn) {
      if (typeof fn === 'function' && resetHooks.indexOf(fn) < 0) resetHooks.push(fn);
    }
    export function onStoreSubscribe(fn) {
      if (typeof fn !== 'function') return function () {};
      if (subscribeHooks.indexOf(fn) < 0) subscribeHooks.push(fn);
      return function () { subscribeHooks = subscribeHooks.filter(function (item) { return item !== fn; }); };
    }
    export function onStoreData(fn) {
      if (typeof fn !== 'function') return function () {};
      if (dataHooks.indexOf(fn) < 0) dataHooks.push(fn);
      return function () { dataHooks = dataHooks.filter(function (item) { return item !== fn; }); };
    }
    export function projectionFingerprint(key) {
      var data = key && store[key] && store[key].data;
      if (!data || data.code === 'no-run' || !data.run) return '';
      return [data.run.path || '', data.run.phase || '', data.run.iteration != null ? String(data.run.iteration) : '', data.run.updated_at || data.run.as_of || '', (data.readiness && data.readiness.state) || '', (data.ask && data.ask.hitl && data.ask.hitl.type) || ''].join('|');
    }
    export function getCachedProjection(sessionId) {
      if (!sessionId) return null;
      if (passiveBySession[sessionId]) return passiveBySession[sessionId];
      var live = store['session:' + sessionId];
      if (live && live.data && live.data.code !== 'no-run') return { data: live.data, noCase: false };
      return null;
    }
    export function refreshProjection(key) {
      var current = key ? store[key] : null;
      if (current && (current.started || current.listeners.length > 0)) load(key);
    }
    export function refreshAllProjections() { Object.keys(store).forEach(refreshProjection); }
    export function entry(key) {
      if (!store[key]) store[key] = { data: null, error: null, failure: null, loading: true, listeners: [], timer: null, started: false, seq: { value: 0 } };
      return store[key];
    }
    export function snapshot(current) { return { loading: current.loading, data: current.data, error: current.error, failure: current.failure }; }
    export function notify(current) { var next = snapshot(current); for (var i = 0; i < current.listeners.length; i += 1) current.listeners[i](next); }
    export function schedule(key) {
      var current = entry(key);
      if (current.timer) clearTimeout(current.timer);
      if (!current.started || current.listeners.length === 0) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      current.timer = setTimeout(function () { load(key); }, POLL_MS);
    }
    export function pause(key) { var current = store[key]; if (!current) return; if (current.timer) clearTimeout(current.timer); current.timer = null; }
    export function projectionUrl(key, detail) {
      var base = /^session:/.test(key) ? 'bizsim/projection?session=' + encodeURIComponent(key.slice('session:'.length)) : 'bizsim/projection?run=' + encodeURIComponent(key);
      return detail ? base + '&detail=' + detail : base;
    }
    export function load(key) {
      var current = entry(key);
      // One key, one current answer: a response applies only to the request that
      // produced it, so a focus reload cannot be overwritten by an older poll.
      var token = begin(current.seq, storeGeneration);
      if (current.loading && !current.data) notify(current);
      if (typeof fetch !== 'function') {
        current.loading = false;
        current.error = 'fetch unavailable';
        notify(current);
        return;
      }
      fetch(projectionUrl(key), { cache: 'no-store' })
        .then(function (response) {
          if (response.ok) return response.json();
          // A refusal carries a code; the status is diagnosis, not copy.
          return response.json().catch(function () { return {}; }).then(function (body) {
            var failure = /** @type {any} */ (new Error((body && body.error) || 'projection read failed'));
            failure.code = (body && body.code) || 'error';
            failure.status = response.status;
            // The run-set refusal names the parent so the panel can render it.
            if (body && typeof body.workspace === 'string') failure.workspace = body.workspace;
            throw failure;
          });
        })
        .then(function (data) {
          if (!isCurrent(current.seq, storeGeneration, token)) return;
          current.data = data;
          current.error = null;
          current.failure = null;
          current.loading = false;
          if (/^session:/.test(key)) {
            var hitSid = key.slice('session:'.length);
            var miss = data && data.code === 'no-run';
            delete passiveSeeded[hitSid];
            passiveBySession[hitSid] = miss ? { data: null, noCase: true } : { data: data, noCase: false };
            notifyPassive(hitSid);
          }
          notify(current);
          dataHooks.slice().forEach(function (fn) { fn(key); });
          schedule(key);
        })
        .catch(function (error) {
          if (!isCurrent(current.seq, storeGeneration, token)) return;
          current.error = error.message;
          current.failure = {
            code: error.code || 'error',
            status: error.status || 0,
            ...(error.workspace ? { workspace: error.workspace } : {}),
          };
          current.loading = false;
          if (current.failure.code === 'no-run') current.data = null;
          if (/^session:/.test(key) && (current.failure.code === 'no-run' || current.failure.code === 'no-case')) {
            var missSid = key.slice('session:'.length);
            delete passiveSeeded[missSid];
            passiveBySession[missSid] = { data: null, noCase: true };
            notifyPassive(missSid);
          }
          notify(current);
          schedule(key);
        });
    }
    export function subscribe(key, listener) {
      var current = entry(key);
      current.listeners.push(listener);
      if (!current.started) {
        current.started = true;
        load(key);
        subscribeHooks.slice().forEach(function (fn) { fn(key, true); });
      } else {
        listener(snapshot(current));
      }
      return function () {
        current.listeners = current.listeners.filter(function (item) { return item !== listener; });
        if (current.listeners.length === 0) {
          current.started = false;
          pause(key);
          subscribeHooks.slice().forEach(function (fn) { fn(key, false); });
        }
      };
    }
    export function cwdKey(props, cwd) {
      return props && props.sessionId ? 'session:' + props.sessionId : cwd;
    }
    export function useProjection(cwd) {
      var state = React.useState({ loading: Boolean(cwd), data: null, error: null });
      var view = state[0];
      var setView = state[1];
      React.useEffect(function () {
        if (!cwd) { setView({ loading: false, data: null, error: 'no-workspace', failure: null }); return undefined; }
        setView({ loading: true, data: null, error: null, failure: null });
        var unsubscribe = subscribe(cwd, setView);
        var focus = function () { load(cwd); };
        var visibility = function () { if (typeof document !== 'undefined' && document.visibilityState === 'hidden') pause(cwd); else load(cwd); };
        if (typeof window !== 'undefined') window.addEventListener('focus', focus);
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visibility);
        return function () {
          unsubscribe();
          if (typeof window !== 'undefined') window.removeEventListener('focus', focus);
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibility);
        };
      }, [cwd]);
      return {
        loading: view.loading,
        data: view.data,
        error: view.error,
        failure: view.failure,
        reload: function () { load(cwd); },
      };
    }

    export function normalizePath(value) {
      if (typeof value !== 'string' || value === '') return null;
      var trimmed = value.replace(/\/+$/, '');
      return trimmed === '' ? '/' : trimmed;
    }

    // The client sends only the workspace paths it already has, at most the
    // host bound. It never scans a runs root for cases.
    export function workspacePaths(items) {
      var seen = {};
      var paths = [];
      for (var i = 0; i < items.length; i += 1) {
        var current = normalizePath(items[i] && items[i].path);
        if (!current || seen[current]) continue;
        seen[current] = true;
        paths.push(current);
        if (paths.length === MAX_CASE_PATHS) break;
      }
      return paths;
    }

    export function workspaceSnapshot(workspaces) {
      return workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
        ? workspaces.list.getSnapshot()
        : null;
    }

    // The process document is heavy; fetch it lazily for the visible tab only,
    // never on the Brief/Decision 2s poll. Focus refreshes it.
    export function useProcess(cwd) {
      var state = React.useState({ loading: Boolean(cwd), data: null, error: null });
      var view = state[0];
      var setView = state[1];
      React.useEffect(function () {
        if (!cwd) {
          setView({ loading: false, data: null, error: 'no-workspace' });
          return undefined;
        }
        setView({ loading: true, data: null, error: null });
        var alive = true;
        var seq = { value: 0 };
        var fetchProcess = function () {
          var token = begin(seq, storeGeneration);
          fetch(projectionUrl(cwd, 'process'), { cache: 'no-store' })
            .then(function (response) {
              if (!response.ok) throw new Error('process HTTP ' + response.status);
              return response.json();
            })
            .then(function (data) {
              if (!alive || !isCurrent(seq, storeGeneration, token)) return;
              setView({ loading: false, data: data, error: null });
            })
            .catch(function (error) {
              if (!alive || !isCurrent(seq, storeGeneration, token)) return;
              setView(function (current) {
                return { loading: false, data: current.data, error: error && error.message ? error.message : String(error) };
              });
            });
        };
        var lastFp = projectionFingerprint(cwd);
        fetchProcess();
        var offData = onStoreData(function (changedKey) {
          if (changedKey !== cwd) return;
          var nextFp = projectionFingerprint(cwd);
          if (!nextFp) return;
          if (!lastFp) { lastFp = nextFp; return; }
          if (nextFp !== lastFp) { lastFp = nextFp; fetchProcess(); }
        });
        var focus = function () { fetchProcess(); };
        if (typeof window !== 'undefined') window.addEventListener('focus', focus);
        return function () {
          alive = false;
          offData();
          if (typeof window !== 'undefined') window.removeEventListener('focus', focus);
        };
      }, [cwd]);
      return view;
    }

    export function useCases(workspaces, refresh, sessionId) {
      var version = React.useState(0);
      var setVersion = version[1];
      React.useEffect(function () {
        var list = workspaces && workspaces.list;
        if (!list || typeof list.subscribe !== 'function') return undefined;
        return list.subscribe(function () { setVersion(function (value) { return value + 1; }); });
      }, [workspaces]);
      var snapshot = workspaceSnapshot(workspaces);
      var items = snapshot && snapshot.items ? snapshot.items : [];
      var paths = workspacePaths(items);
      var key = paths.join('\n');
      var state = React.useState({ loading: true, rows: [], error: null, currentRun: undefined });
      var view = state[0];
      var setView = state[1];
      React.useEffect(function () {
        if (paths.length === 0) {
          setView({ loading: false, rows: [], error: null, currentRun: undefined });
          return undefined;
        }
        if (typeof fetch !== 'function') {
          setView({ loading: false, rows: [], error: 'fetch unavailable', currentRun: undefined });
          return undefined;
        }
        var alive = true;
        var seq = { value: 0 };
        var token = begin(seq, storeGeneration);
        setView(function (current) { return { loading: true, rows: current.rows, error: null, currentRun: current.currentRun }; });
        fetch('bizsim/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sessionId ? { paths: paths, session: sessionId } : { paths: paths }),
          cache: 'no-store',
        })
          .then(function (response) {
            if (!response.ok) throw new Error('cases HTTP ' + response.status);
            return response.json();
          })
          .then(function (data) {
            if (!alive || !isCurrent(seq, storeGeneration, token)) return;
            var rows = Array.isArray(data) ? data : data && Array.isArray(data.cases) ? data.cases : [];
            // Keep "the host answered null" (no run bound) distinct from "the host does not
            // answer currentRun at all" (a legacy projection the owner row may stand in for).
            var currentRun = data && typeof data === 'object' && !Array.isArray(data) && 'currentRun' in data
              ? (typeof data.currentRun === 'string' ? data.currentRun : null)
              : undefined;
            rows.forEach(function (ws) {
              (ws && Array.isArray(ws.runs) ? ws.runs : []).forEach(function (run) {
                if (!run || !run.isRun || !run.sessionId) return;
                var prev = passiveBySession[run.sessionId];
                if (prev && !prev.noCase && !passiveSeeded[run.sessionId]) return;
                var canRec = run.ready === 'ready' || run.ready === 'ready_with_gaps';
                passiveSeeded[run.sessionId] = true;
                passiveBySession[run.sessionId] = {
                  noCase: false,
                  data: {
                    run: { id: run.slug, path: run.path, question: run.question || null },
                    readiness: { state: run.ready || 'not_ready' },
                    brief: canRec && run.recommendation ? { call: { recommendation: run.recommendation } } : null,
                    ask: { hitl: run.pending ? { type: run.pending } : null },
                  },
                };
                notifyPassive(run.sessionId);
              });
            });
            setView({ loading: false, rows: rows, error: null, currentRun: currentRun });
          })
          .catch(function (error) {
            if (!alive || !isCurrent(seq, storeGeneration, token)) return;
            // Keep the last good rows: one failed refresh must not blank the
            // whole cases home while a single degraded row is being reported.
            setView(function (current) { return { loading: false, rows: current.rows, error: error.message, currentRun: current.currentRun }; });
          });
        return function () { alive = false; };
      }, [key, refresh, version[0], sessionId]);
      return { view: view, items: items, paths: paths, snapshot: snapshot };
    }

    /** Drop every cached projection and its poll timer; a fresh client starts empty. */
    export function resetStore() {
      bump(storeGeneration);
      Object.keys(store).forEach(function (key) { pause(key); });
      store = {}; passiveBySession = {}; passiveSeeded = {}; passiveListeners = {}; autoOpenedSessions = {};
      decisionViewCounts = {}; decisionViewListeners = {}; subscribeHooks = []; dataHooks = [];
      resetHooks.forEach(function (fn) { fn(); });
    }
