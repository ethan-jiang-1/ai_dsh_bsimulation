// Client module: viewer-tabs.js.

import { MAX_VIEW_CANDIDATES } from './constants.mjs';

var STORAGE_KEY = 'bizsim.activeViewers.v1';
var VIEWER_TTL_MS = 8 * 60 * 60 * 1000;
var TAB_ID = 'tab-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);
var currentTabSessionId = '';

function withTabStorage(fn, fallback) {
  try {
    var storage = typeof globalThis !== 'undefined' ? globalThis.localStorage : null;
    if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
      return fallback;
    }
    return fn(storage);
  } catch (_error) {
    return fallback;
  }
}

function readTabMap(storage) {
  var raw = storage.getItem(STORAGE_KEY);
  if (!raw) return {};
  var parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  var now = Date.now();
  var out = {};
  var keys = Object.keys(parsed);
  for (var i = 0; i < keys.length; i += 1) {
    var k = keys[i];
    var entry = parsed[k];
    if (entry && typeof entry.sessionId === 'string' && entry.sessionId !== '' && typeof entry.ts === 'number' && now - entry.ts < VIEWER_TTL_MS) {
      out[k] = entry;
    }
  }
  return out;
}

export function setTabActiveViewer(sessionId) {
  currentTabSessionId = typeof sessionId === 'string' ? sessionId : '';
  return withTabStorage(function (storage) {
    var map = readTabMap(storage);
    if (currentTabSessionId) map[TAB_ID] = { sessionId: currentTabSessionId, ts: Date.now() };
    else delete map[TAB_ID];
    var keys = Object.keys(map);
    if (keys.length === 0 && typeof storage.removeItem === 'function') storage.removeItem(STORAGE_KEY);
    else storage.setItem(STORAGE_KEY, JSON.stringify(map));
    return true;
  }, false);
}

export function currentTabViewer() {
  return currentTabSessionId;
}

export function otherTabActiveSessions() {
  return withTabStorage(function (storage) {
    var map = readTabMap(storage);
    var active = {};
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i += 1) {
      var k = keys[i];
      if (k !== TAB_ID && map[k] && map[k].sessionId) active[map[k].sessionId] = true;
    }
    return active;
  }, {});
}

export function trackTabMainView(ctx) {
  var sessions = ctx && (ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined));
  var list = sessions && sessions.list;
  var sawMainViewRetain = false;
  var syncFromSnapshot = function () {
    if (!list || typeof list.getSnapshot !== 'function') return;
    var snap = list.getSnapshot();
    var byId = snap && snap.byId;
    if (!byId) return;
    var ids = Array.isArray(snap.ids) ? snap.ids : Object.keys(byId);
    var activeId = '';
    for (var i = 0; i < ids.length; i += 1) {
      var s = byId[ids[i]];
      if (s && s.retainedBy && s.retainedBy.mainView > 0) {
        activeId = s.id || ids[i];
        break;
      }
    }
    if (activeId) {
      sawMainViewRetain = true;
      setTabActiveViewer(activeId);
    } else if (sawMainViewRetain) {
      sawMainViewRetain = false;
      setTabActiveViewer('');
    }
  };
  syncFromSnapshot();
  var unsub = list && typeof list.subscribe === 'function' ? list.subscribe(syncFromSnapshot) : null;
  var win = typeof globalThis !== 'undefined' && globalThis.window ? globalThis.window : null;
  var clear = function () {
    sawMainViewRetain = false;
    setTabActiveViewer('');
  };
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('pagehide', clear);
    win.addEventListener('beforeunload', clear);
  }
  return function () {
    if (typeof unsub === 'function') unsub();
    if (win && typeof win.removeEventListener === 'function') {
      win.removeEventListener('pagehide', clear);
      win.removeEventListener('beforeunload', clear);
    }
    clear();
  };
}

/**
 * Select blank workspace viewer candidates while sparing sessions retained in
 * other tabs or external mainView mounts.
 */
export function blankWorkspaceMembers(sessions, listed, workspace, workspacePath, keepId, runPath, onlyViewers, viewSessions, selfViewerId) {
  try {
    if (!workspace || !Array.isArray(workspace.sessionIds) || !workspacePath) return { candidates: [], activeSessions: [] };
    var snapshot = sessions.list && typeof sessions.list.getSnapshot === 'function'
      ? sessions.list.getSnapshot()
      : null;
    if (!snapshot || !snapshot.byId) return { candidates: [], activeSessions: [] };
    var otherActive = otherTabActiveSessions();
    var ids = Array.isArray(snapshot.ids) ? snapshot.ids : Object.keys(snapshot.byId);
    var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
    var matches = [];
    var rest = [];
    for (var i = 0; i < ids.length; i += 1) {
      var id = ids[i];
      if (id === keepId || archived.indexOf(id) >= 0 || workspace.sessionIds.indexOf(id) < 0 || otherActive[id]) continue;
      var summary = snapshot.byId[id];
      if (!summary || !summary.blank || summary.cwd !== workspacePath) continue;
      var isSelfViewer = Boolean((viewSessions && viewSessions[id]) || (selfViewerId && id === selfViewerId));
      if (summary.retainedBy && summary.retainedBy.mainView > 0 && !isSelfViewer) continue;
      var workingDirectory = summary.projectionValues && summary.projectionValues.workingDirectory;
      var boundElsewhere = typeof workingDirectory === 'string' && workingDirectory !== '' && workingDirectory !== workspacePath;
      if (onlyViewers && !isSelfViewer && !boundElsewhere) continue;
      if (runPath ? workingDirectory === runPath : boundElsewhere) matches.push(id);
      else rest.push(id);
    }
    return {
      candidates: matches.concat(rest).slice(0, MAX_VIEW_CANDIDATES),
      activeSessions: Object.keys(otherActive),
    };
  } catch (_error) {
    return { candidates: [], activeSessions: [] };
  }
}
