// Client module: surfaces/actions.js.

import { openCaseDocument } from '../dsh-primitives.mjs';
import { isLinkedSessionLive } from '../cases.mjs';
import { pickDirectoryFromHost } from '../helpers.mjs';
import { hasAutoOpenedSession, onStoreReset, tryAutoOpenCockpitTab } from '../store.mjs';
import { fill, tr } from '../style.mjs';
import { blankWorkspaceMembers, currentTabViewer, setTabActiveViewer, trackTabMainView } from '../viewer-tabs.mjs';

var viewSessions = {};
var composerBlockSyncers = [];
var openGeneration = 0;
var activeAutoOpenCleanups = [];
var pendingAutoOpenBySidebar = new WeakMap();

function notifyComposerBlockSyncers() {
  composerBlockSyncers.slice().forEach(function (fn) {
    try { fn(); } catch (_err) { /* listener isolated */ }
  });
}

onStoreReset(function () {
  viewSessions = {};
  openGeneration += 1;
  setTabActiveViewer('');
  notifyComposerBlockSyncers();
  activeAutoOpenCleanups.splice(0).forEach(function (fn) { fn(); });
});

function readHttpError(response) {
  return response.json().catch(function () { return null; }).then(function (body) {
    throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
  });
}

function liveLinkedSessionId(sessions, listed, options) {
  var linkedId = options && options.view && typeof options.sessionId === 'string' ? options.sessionId : '';
  if (!linkedId || !sessions || !sessions.list || typeof sessions.list.getSnapshot !== 'function') return '';
  return isLinkedSessionLive(sessions.list.getSnapshot(), listed, linkedId) ? linkedId : '';
}

var AUTO_OPEN_DELAYS_MS = [20, 50, 100, 200, 400, 800];

function triggerAutoOpenWhenMounted(sidebarRight, sessionId, runPath, openDoc) {
  if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return;
  var previous = pendingAutoOpenBySidebar.get(sidebarRight);
  if (typeof previous === 'function') previous();
  if (hasAutoOpenedSession(sessionId) && !openDoc) return;
  var mounted = sidebarRight.mounted;
  var dispose = null;
  var timer = null;
  var attemptIndex = 0;
  var cleaned = false;
  var cleanup = function () {
    if (cleaned) return;
    cleaned = true;
    var idx = activeAutoOpenCleanups.indexOf(cleanup);
    if (idx >= 0) activeAutoOpenCleanups.splice(idx, 1);
    if (pendingAutoOpenBySidebar.get(sidebarRight) === cleanup) pendingAutoOpenBySidebar.delete(sidebarRight);
    if (typeof dispose === 'function') { dispose(); dispose = null; }
    if (timer !== null) { clearTimeout(timer); timer = null; }
  };
  activeAutoOpenCleanups.push(cleanup);
  pendingAutoOpenBySidebar.set(sidebarRight, cleanup);
  var isMountedForSession = function () {
    return !mounted || typeof mounted.getSnapshot !== 'function' || mounted.getSnapshot() === sessionId;
  };
  var attempt = function () {
    if (cleaned) return;
    if (!isMountedForSession()) {
      if (timer !== null) { clearTimeout(timer); timer = null; }
      return;
    }
    var tabOk = hasAutoOpenedSession(sessionId) || tryAutoOpenCockpitTab(sidebarRight, sessionId);
    var docOk = !openDoc || openCaseDocument(sidebarRight, sessionId, runPath, openDoc);
    if (tabOk && docOk) { cleanup(); return; }
    if (timer === null && attemptIndex < AUTO_OPEN_DELAYS_MS.length && typeof setTimeout === 'function') {
      var delay = AUTO_OPEN_DELAYS_MS[attemptIndex++];
      timer = setTimeout(function () { timer = null; attempt(); }, delay);
    } else if (timer === null && attemptIndex >= AUTO_OPEN_DELAYS_MS.length) {
      cleanup();
    }
  };
  if (typeof mounted === 'object' && mounted !== null && typeof mounted.subscribe === 'function') {
    dispose = mounted.subscribe(function () { if (!cleaned && isMountedForSession()) attempt(); });
    if (cleaned && typeof dispose === 'function') { dispose(); dispose = null; }
  }
  attempt();
}

function activateCaseSession(ctx, sessionId, runPath, options) {
  var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
  if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
    throw new Error('uiWorkspace.openSession is unavailable');
  }
  setTabActiveViewer(sessionId);
  uiWorkspace.openSession(sessionId);
  var sidebarRight = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined);
  if (runPath) {
    triggerAutoOpenWhenMounted(sidebarRight, sessionId, runPath, options && options.openDoc);
  }
  return sessionId;
}

function resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath) {
  if (typeof workspaceId === 'string' && workspaceId.trim() !== '') return workspaceId;
  if (match && (match.workspaceId || match.id)) return match.workspaceId || match.id;
  if (listed && Array.isArray(listed.items) && workspacePath) {
    var byPath = listed.items.find(function (item) { return item && item.path === workspacePath; });
    if (byPath && (byPath.workspaceId || byPath.id)) return byPath.workspaceId || byPath.id;
  }
  return '';
}

function syncRetiredSessions(workspaces, retired) {
  var list = Array.isArray(retired) ? retired : [];
  if (list.length === 0) return Promise.resolve();
  for (var idx = 0; idx < list.length; idx += 1) {
    delete viewSessions[list[idx]];
  }
  notifyComposerBlockSyncers();
  if (!workspaces || typeof workspaces.archiveSession !== 'function') return Promise.resolve();
  return Promise.all(list.map(function (id) {
    try {
      return Promise.resolve(workspaces.archiveSession(id)).catch(function (error) {
        console.warn('bizsim: retired viewer archive sync failed', error);
      });
    } catch (error) {
      console.warn('bizsim: retired viewer archive sync failed', error);
      return Promise.resolve();
    }
  })).then(function () { return undefined; });
}

function postSessionEnter(body) {
  return fetch('/bizsim/session/enter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
}

export function resolveTargetWorkspace(ctx, workspaceId) {
  var workspaces = ctx && (ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined));
  var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
    ? workspaces.list.getSnapshot()
    : null;
  var items = listed && Array.isArray(listed.items) ? listed.items : [];
  if (!items.length) return { listed: listed, workspace: null };
  var match = workspaceId
    ? items.find(function (item) { return item && (item.workspaceId === workspaceId || item.id === workspaceId); })
    : null;
  if (match) return { listed: listed, workspace: match };
  var sessions = ctx && (ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined));
  var snap = sessions && sessions.list && typeof sessions.list.getSnapshot === 'function' ? sessions.list.getSnapshot() : null;
  var byId = snap && snap.byId ? snap.byId : {};
  var selfViewer = currentTabViewer();
  var activeSession = (selfViewer && byId[selfViewer]) || null;
  if (!activeSession) {
    var keys = Object.keys(byId);
    for (var i = 0; i < keys.length; i += 1) {
      if (byId[keys[i]] && byId[keys[i]].retainedBy && byId[keys[i]].retainedBy.mainView > 0) {
        activeSession = byId[keys[i]];
        break;
      }
    }
  }
  if (activeSession && activeSession.cwd) {
    var byCwd = items.find(function (item) {
      return item && item.path && (activeSession.cwd === item.path || activeSession.cwd.indexOf(item.path + '/') === 0);
    });
    if (byCwd) return { listed: listed, workspace: byCwd };
  }
  return { listed: listed, workspace: items[0] || null };
}

function resetLandedSessionIfNeeded(ctx, sessionId, workspacePath) {
  if (!ctx || !sessionId || !workspacePath || typeof fetch !== 'function') return Promise.resolve();
  var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
  var snap = sessions && sessions.list && typeof sessions.list.getSnapshot === 'function' ? sessions.list.getSnapshot() : null;
  var summary = snap && snap.byId ? snap.byId[sessionId] : null;
  if (summary && summary.blank === false) return Promise.resolve();
  var wd = summary && summary.projectionValues ? summary.projectionValues.workingDirectory : '';
  var boundElsewhere = typeof wd === 'string' && wd !== '' && wd !== workspacePath;
  if (!boundElsewhere && !viewSessions[sessionId]) return Promise.resolve();
  delete viewSessions[sessionId];
  notifyComposerBlockSyncers();
  return postSessionEnter({ sessionId: sessionId, mode: 'reset', workspace: workspacePath }).then(function (response) {
    if (response.ok && sessions && typeof sessions.refreshProjections === 'function') {
      return Promise.resolve(sessions.refreshProjections(sessionId)).catch(function () { return undefined; });
    }
    return undefined;
  }, function () { return undefined; });
}

export function retireWorkspaceViewers(ctx, workspaceId, capturedViewer) {
  var selfViewer = typeof capturedViewer === 'string' && capturedViewer !== '' ? capturedViewer : currentTabViewer();
  setTabActiveViewer('');
  var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
  var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
  var resolved = resolveTargetWorkspace(ctx, workspaceId);
  var listed = resolved.listed;
  var workspace = resolved.workspace;
  if (!workspace || !workspace.path || !sessions) return Promise.resolve();
  var selection = blankWorkspaceMembers(sessions, listed, workspace, workspace.path, null, null, true, viewSessions, selfViewer);
  if (selection.candidates.length === 0 || typeof fetch !== 'function') return Promise.resolve();
  var payload = { mode: 'retire', workspace: workspace.path, candidates: selection.candidates };
  if (selection.activeSessions.length > 0) payload.activeSessions = selection.activeSessions;
  return postSessionEnter(payload).then(function (response) {
    if (!response.ok) return undefined;
    return response.json().then(function (body) {
      return syncRetiredSessions(workspaces, body && body.retired);
    }, function () { return undefined; });
  }, function () { return undefined; });
}

function wrapUiWorkspace(ctx, uiWorkspace) {
  if (!uiWorkspace || typeof uiWorkspace.openWorkspace !== 'function') return function () {};
  var state = uiWorkspace.__bizsimViewerGuard;
  if (state && typeof state === 'object' && state.active) return function () {};
  var untrack = trackTabMainView(ctx);
  if (state && typeof state === 'object') {
    state.active = true;
    state.ctx = ctx;
    return function () {
      untrack();
      if (uiWorkspace.__bizsimViewerGuard !== state) return;
      state.active = false;
      state.ctx = null;
    };
  }
  var hadOwn = Object.prototype.hasOwnProperty.call(uiWorkspace, 'openWorkspace');
  var originalOpenWorkspace = uiWorkspace.openWorkspace;
  state = { active: true, ctx: ctx };
  var wrappedOpenWorkspace = function (workspaceId, beforeOpen, options) {
    if (!state.active || !state.ctx) {
      return originalOpenWorkspace.call(uiWorkspace, workspaceId, beforeOpen, options);
    }
    var activeCtx = state.ctx;
    var selfViewer = currentTabViewer();
    var target = resolveTargetWorkspace(activeCtx, workspaceId);
    var wsId = workspaceId || (target.workspace && (target.workspace.workspaceId || target.workspace.id));
    var wsPath = target.workspace && target.workspace.path ? target.workspace.path : '';
    var resetTask = Promise.resolve();
    var wrappedBeforeOpen = function (landedId) {
      if (typeof beforeOpen === 'function') beforeOpen(landedId);
      if (landedId && wsPath) resetTask = resetLandedSessionIfNeeded(activeCtx, landedId, wsPath);
    };
    return retireWorkspaceViewers(activeCtx, wsId, selfViewer)
      .catch(function (error) {
        console.warn('bizsim: viewer retire before new session failed', error);
      })
      .then(function () {
        return originalOpenWorkspace.call(uiWorkspace, wsId, wrappedBeforeOpen, options);
      })
      .then(function (res) {
        return Promise.resolve(resetTask).then(function () { return res; });
      });
  };
  uiWorkspace.openWorkspace = wrappedOpenWorkspace;
  uiWorkspace.__bizsimViewerGuard = state;
  return function () {
    untrack();
    if (uiWorkspace.__bizsimViewerGuard !== state) return;
    state.active = false;
    state.ctx = null;
    if (!hadOwn) {
      delete uiWorkspace.openWorkspace;
      delete uiWorkspace.__bizsimViewerGuard;
    } else if (uiWorkspace.openWorkspace === wrappedOpenWorkspace) {
      uiWorkspace.openWorkspace = originalOpenWorkspace;
      delete uiWorkspace.__bizsimViewerGuard;
    }
  };
}

export function installViewerReuseGuard(ctx) {
  var direct = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
  if (direct && typeof direct.openWorkspace === 'function') {
    return wrapUiWorkspace(ctx, direct);
  }
  if (typeof ctx.inject !== 'function') return function () {};
  var restore = null;
  ctx.inject(['uiWorkspace'], function (scope) {
    var target = scope ? (typeof scope.get === 'function' ? scope.get('uiWorkspace') : scope.uiWorkspace) : undefined;
    if (!target || typeof target.openWorkspace !== 'function') return;
    if (scope && typeof scope.effect === 'function') {
      scope.effect(function () { return wrapUiWorkspace(ctx, target); }, 'bizsim: viewer reuse guard');
    } else {
      restore = wrapUiWorkspace(ctx, target);
    }
  });
  return function () {
    if (typeof restore === 'function') restore();
    restore = null;
  };
}

function isRunBoundWorkingDir(workingDirectory, cwd) {
  return typeof workingDirectory === 'string' && workingDirectory !== '' && Boolean(cwd) && workingDirectory !== cwd;
}

/**
 * Lock DSH's native composer on any blank case viewer (`blank === true` and
 * viewed/bound to a case working directory) via `conversation.blocks`, and
 * release the lock once the session turns non-blank, resets, or unmounts.
 */
export function installReadOnlyViewerComposerLock(ctx, t) {
  var bindBlocks = function (scope) {
    var conv = scope && (typeof scope.get === 'function' ? scope.get('conversation') : scope.conversation);
    var blocks = conv && conv.blocks;
    if (!blocks || typeof blocks.set !== 'function') return function () {};
    var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
    var list = sessions && sessions.list;
    var blockedByUs = {};
    var sync = function () {
      var snap = list && typeof list.getSnapshot === 'function' ? list.getSnapshot() : null;
      var byId = snap && snap.byId ? snap.byId : {};
      var ids = snap && Array.isArray(snap.ids) ? snap.ids : Object.keys(byId);
      var shouldBlock = {};
      for (var i = 0; i < ids.length; i += 1) {
        var id = ids[i];
        var summary = byId[id];
        if (!summary || summary.blank !== true || summary.archived) continue;
        var wd = summary.projectionValues && summary.projectionValues.workingDirectory;
        if (viewSessions[id] || isRunBoundWorkingDir(wd, summary.cwd)) {
          shouldBlock[id] = true;
        }
      }
      Object.keys(blockedByUs).forEach(function (id) {
        if (!shouldBlock[id]) {
          delete blockedByUs[id];
          blocks.set(id, undefined);
        }
      });
      Object.keys(shouldBlock).forEach(function (id) {
        blockedByUs[id] = true;
        blocks.set(id, { reason: tr(t, 'viewer.composerBlocked') });
      });
    };
    sync();
    var unsub = list && typeof list.subscribe === 'function' ? list.subscribe(sync) : null;
    composerBlockSyncers.push(sync);
    return function () {
      var idx = composerBlockSyncers.indexOf(sync);
      if (idx >= 0) composerBlockSyncers.splice(idx, 1);
      if (typeof unsub === 'function') unsub();
      Object.keys(blockedByUs).forEach(function (id) {
        blocks.set(id, undefined);
      });
      blockedByUs = {};
    };
  };
  var direct = typeof ctx.get === 'function' ? ctx.get('conversation') : ctx.conversation;
  if (direct && direct.blocks && typeof direct.blocks.set === 'function') {
    return bindBlocks(ctx);
  }
  if (typeof ctx.inject !== 'function') return function () {};
  var disposeInner = null;
  ctx.inject(['conversation'], function (scope) {
    if (scope && typeof scope.effect === 'function') {
      scope.effect(function () { return bindBlocks(scope); }, 'bizsim: viewer composer lock');
    } else {
      disposeInner = bindBlocks(scope);
    }
  });
  return function () {
    if (typeof disposeInner === 'function') disposeInner();
    disposeInner = null;
  };
}

/**
 * Open a fresh Lead session on the owning project workspace pre-filled (never
 * auto-sent) with a localized prompt referencing the case path and pending HITL
 * when the original linked session is dead/absent from the read-only viewer.
 */
export function resumePendingCaseInChat(ctx, runPath, hitl, t) {
  var translate = typeof t === 'function' ? t : function (k) { return k; };
  var workspaces = ctx && (ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined));
  var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
    ? workspaces.list.getSnapshot()
    : null;
  var items = listed && Array.isArray(listed.items) ? listed.items : [];
  var wsMatch = items.find(function (item) {
    return item && item.path && typeof runPath === 'string' && runPath.indexOf(item.path + '/') === 0;
  }) || resolveTargetWorkspace(ctx).workspace;
  var wsId = wsMatch && (wsMatch.workspaceId || wsMatch.id);
  if (!wsId) return Promise.reject(new Error(tr(translate, 'cases.noService')));
  var slug = typeof runPath === 'string' ? (runPath.split('/').filter(Boolean).pop() || runPath) : 'case';
  var hitlType = hitl && hitl.type ? hitl.type : 'human_review';
  var question = hitl && hitl.question ? String(hitl.question) : '';
  var draft = fill(tr(translate, 'viewer.resumePendingDraft'), {
    caseName: slug,
    runPath: String(runPath || slug),
    hitlType: hitlType,
    question: question,
  });
  var uiWorkspace = ctx && (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace);
  if (uiWorkspace && typeof uiWorkspace.startSession === 'function') {
    return Promise.resolve(uiWorkspace.startSession(wsId, {
      agentPreset: 'lead',
      prompt: draft,
      whenDraftExists: 'replace',
    }));
  }
  if (uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
    var inputActions = ctx && (typeof ctx.get === 'function' ? ctx.get('inputActions') : ctx.inputActions);
    return Promise.resolve(uiWorkspace.openWorkspace(wsId, function (sid) {
      if (inputActions && typeof inputActions.insertText === 'function') {
        inputActions.insertText(sid, draft);
      }
    }, { agentPreset: 'lead' }));
  }
  return Promise.reject(new Error(tr(translate, 'cases.noService')));
}

export function openCase(ctx, workspaceId, runPath, options) {
      var myGen = ++openGeneration;
      var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
      var mode = options && options.view ? 'view' : 'bind';
      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
      var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
        ? workspaces.list.getSnapshot()
        : null;
      var linkedId = liveLinkedSessionId(sessions, listed, options);
      if (linkedId) {
        return Promise.resolve().then(function () {
          if (myGen !== openGeneration) return { superseded: true };
          return activateCaseSession(ctx, linkedId, runPath, options);
        });
      }
      if (!sessions || typeof sessions.create !== 'function') {
        return Promise.reject(new Error('sessions.create is unavailable'));
      }
      var match = listed && Array.isArray(listed.items)
        ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
        : null;
      var workspacePath = (options && options.workspacePath) || (match && match.path) || undefined;
      var resolvedWorkspaceId = resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath);
      var request = resolvedWorkspaceId
        ? { workspaceId: resolvedWorkspaceId, agentPreset: 'lead' }
        : { cwd: workspacePath, agentPreset: 'lead' };
      return Promise.resolve()
        .then(function () {
          return sessions.create(request);
        })
        .then(function (sessionId) {
          if (myGen !== openGeneration) return null;
          // Point the session at its run before opening, so the host resolves
          // the projection from the working directory rather than guessing
          // among runs. A case owned by another session opens in view mode:
          // the working directory changes, the owner does not.
          if (!runPath) return sessionId;
          var body = { sessionId: sessionId, run: runPath, mode: mode };
          if (mode === 'view') {
            var selection = blankWorkspaceMembers(sessions, listed, match, workspacePath, sessionId, runPath, false, viewSessions, currentTabViewer());
            body.candidates = selection.candidates;
            if (selection.activeSessions.length > 0) body.activeSessions = selection.activeSessions;
          }
          return postSessionEnter(body).then(function (response) {
            if (!response.ok) {
              return readHttpError(response);
            }
            if (mode === 'view') {
              viewSessions[sessionId] = true;
              notifyComposerBlockSyncers();
            }
            // The host archived these to stop blank reuse; the client's own
            // workspace store still holds the old archive set, and DSH's reuse
            // predicate reads that store. Re-issue the idempotent archive
            // through the client controller so the next "New session" sees it.
            return response.json().then(function (body) {
              return syncRetiredSessions(workspaces, body && body.retired).then(function () { return sessionId; });
            }, function () { return sessionId; });
          });
        })
        .then(function (sessionId) {
          if (!sessionId || myGen !== openGeneration) return { superseded: true };
          return activateCaseSession(ctx, sessionId, runPath, options);
        });
    }



    /**
     * First-run onboarding: reuse DSH's directory picker and register the
     * project as a workspace (idempotent). It does not create a session or a
     * run; starting a new Lead session creates the case at H0.
     * A cancel is a no-op: no workspace, no session, no write.
     */
    export function chooseProject(ctx) {
      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
      return pickDirectoryFromHost(ctx).then(function (picked) {
        if (!picked) return null;
        if (!workspaces || typeof workspaces.create !== 'function') {
          throw new Error('workspaces.create is unavailable');
        }
        return workspaces.create({ path: picked }).then(function (workspace) {
          var id = workspace && (workspace.workspaceId || workspace.id);
          if (!id) throw new Error('workspace id is unavailable');
          return picked;
        });
      });
    }

    /** Ensure and switch to `default-bsim-workspace` via the host route. */
    export function useDefaultBsimWorkspace(ctx) {
      if (typeof fetch !== 'function') return Promise.reject(new Error('fetch is unavailable'));
      return fetch('/bizsim/workspace/default', { method: 'POST', cache: 'no-store' })
        .then(function (response) { return response.ok ? response.json() : readHttpError(response); })
        .then(function (result) {
          var workspaceId = result && (result.workspaceId || result.id);
          if (!workspaceId) throw new Error('workspace id is unavailable');
          var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
          if (uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
            return Promise.resolve(uiWorkspace.openWorkspace(workspaceId, undefined, { agentPreset: 'lead' })).then(function () { return result; });
          }
          var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
          if (sessions && typeof sessions.create === 'function') {
            return Promise.resolve(sessions.create({ workspaceId: workspaceId, agentPreset: 'lead' })).then(function (sessionId) {
              if (uiWorkspace && typeof uiWorkspace.openSession === 'function') uiWorkspace.openSession(sessionId);
              return result;
            });
          }
          return result;
        });
    }

    export function createNewCase(ctx, input) {
      if (!input || typeof input.workspace !== 'string' || input.workspace.trim() === '') {
        return Promise.reject(new Error('a project workspace is required before creating a run'));
      }
      return fetch('/bizsim/cases/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        cache: 'no-store',
      }).then(function (response) {
        if (!response.ok) return readHttpError(response);
        return response.json();
      }).then(function (created) {
        var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
        var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
        if (!workspaces || typeof workspaces.create !== 'function') {
          throw new Error('workspaces.create is unavailable');
        }
        if (!sessions || typeof sessions.create !== 'function') {
          throw new Error('sessions.create is unavailable');
        }
        // Register the project (idempotent), never the run. The session's
        // header.cwd must be the project; the run is its effective directory.
        return workspaces.create({ path: input.workspace }).then(function (workspace) {
          var workspaceId = workspace && (workspace.workspaceId || workspace.id);
          if (!workspaceId) throw new Error('workspace id is unavailable');
          return sessions.create({ workspaceId: workspaceId, agentPreset: 'lead' }).then(function (sessionId) {
            return fetch('/bizsim/session/enter', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: sessionId, run: created.casePath }),
              cache: 'no-store',
            }).then(function (response) {
              if (!response.ok) {
                return readHttpError(response);
              }
              var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
              if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
                throw new Error('uiWorkspace.openSession is unavailable');
              }
              uiWorkspace.openSession(sessionId);
              return Object.assign({}, created, { sessionId: sessionId });
            });
          });
        });
      });
    }
