// Client module: surfaces/actions.js.

import { MAX_VIEW_CANDIDATES } from '../constants.mjs';
import { hasAutoOpenedSession, onStoreReset, tryAutoOpenCockpitTab } from '../store.mjs';

var viewSessions = {};
var activeAutoOpenCleanups = [];
var pendingAutoOpenBySidebar = new WeakMap();

onStoreReset(function () {
  viewSessions = {};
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
  var snapshot = sessions.list.getSnapshot();
  var summary = snapshot && snapshot.byId ? snapshot.byId[linkedId] : null;
  if (!summary || summary.blank !== false || summary.archived) return '';
  var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
  return archived.indexOf(linkedId) >= 0 ? '' : linkedId;
}

var AUTO_OPEN_DELAYS_MS = [20, 50, 100, 200, 400, 800];

function triggerAutoOpenWhenMounted(sidebarRight, sessionId) {
  if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return;
  var previous = pendingAutoOpenBySidebar.get(sidebarRight);
  if (typeof previous === 'function') previous();
  if (hasAutoOpenedSession(sessionId)) return;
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
    if (hasAutoOpenedSession(sessionId)) { cleanup(); return; }
    if (!isMountedForSession()) {
      if (timer !== null) { clearTimeout(timer); timer = null; }
      return;
    }
    if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) { cleanup(); return; }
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

function activateCaseSession(ctx, sessionId, runPath) {
  var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
  if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
    throw new Error('uiWorkspace.openSession is unavailable');
  }
  uiWorkspace.openSession(sessionId);
  var sidebarRight = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined);
  if (runPath) {
    triggerAutoOpenWhenMounted(sidebarRight, sessionId);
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

function retireWorkspaceViewers(ctx, workspaceId) {
  var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
  var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
  var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
    ? workspaces.list.getSnapshot()
    : null;
  var workspace = listed && Array.isArray(listed.items)
    ? listed.items.find(function (item) { return item && (item.workspaceId === workspaceId || item.id === workspaceId); })
    : null;
  if (!workspace || !workspace.path || !sessions) return Promise.resolve();
  var candidates = blankWorkspaceMembers(sessions, listed, workspace, workspace.path, null, null, true);
  if (candidates.length === 0 || typeof fetch !== 'function') return Promise.resolve();
  return postSessionEnter({ mode: 'retire', workspace: workspace.path, candidates: candidates }).then(function (response) {
    if (!response.ok) return undefined;
    return response.json().then(function (body) {
      return syncRetiredSessions(workspaces, body && body.retired);
    }, function () { return undefined; });
  }, function () { return undefined; });
}

function wrapUiWorkspace(ctx, uiWorkspace) {
  if (!uiWorkspace || typeof uiWorkspace.openWorkspace !== 'function') return function () {};
  if (uiWorkspace.__bizsimViewerGuard) return function () {};
  var originalOpenWorkspace = uiWorkspace.openWorkspace;
  var wrappedOpenWorkspace = function (workspaceId, beforeOpen, options) {
    return retireWorkspaceViewers(ctx, workspaceId)
      .catch(function (error) {
        console.warn('bizsim: viewer retire before new session failed', error);
      })
      .then(function () {
        return originalOpenWorkspace.call(uiWorkspace, workspaceId, beforeOpen, options);
      });
  };
  uiWorkspace.openWorkspace = wrappedOpenWorkspace;
  uiWorkspace.__bizsimViewerGuard = wrappedOpenWorkspace;
  return function () {
    if (uiWorkspace.openWorkspace === wrappedOpenWorkspace) {
      uiWorkspace.openWorkspace = originalOpenWorkspace;
    }
    delete uiWorkspace.__bizsimViewerGuard;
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

export function openCase(ctx, workspaceId, runPath, options) {
      var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
      var mode = options && options.view ? 'view' : 'bind';
      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
      var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
        ? workspaces.list.getSnapshot()
        : null;
      var linkedId = liveLinkedSessionId(sessions, listed, options);
      if (linkedId) {
        return Promise.resolve().then(function () {
          return activateCaseSession(ctx, linkedId, runPath);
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
          // Point the session at its run before opening, so the host resolves
          // the projection from the working directory rather than guessing
          // among runs. A case owned by another session opens in view mode:
          // the working directory changes, the owner does not.
          if (!runPath) return sessionId;
          var body = { sessionId: sessionId, run: runPath, mode: mode };
          if (mode === 'view') {
            // The same predicate DSH's blank reuse reads: an unarchived member
            // of this workspace with this project cwd and no turn. The host
            // re-reads each one and retires only a prior blank view binding, so
            // a viewer from before this flow cannot hijack "New session" again.
            body.candidates = blankWorkspaceMembers(sessions, listed, match, workspacePath, sessionId, runPath);
          }
          return postSessionEnter(body).then(function (response) {
            if (!response.ok) {
              return readHttpError(response);
            }
            if (mode === 'view') viewSessions[sessionId] = true;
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
          return activateCaseSession(ctx, sessionId, runPath);
        });
    }

    /**
     * The workspace members DSH's blank reuse would select: listed, unarchived,
     * blank, and still on the project cwd. A member whose cached effective
     * directory is this run goes first, because DSH picks the first match in
     * list order and a bounded list must not drop the one it would reuse; the
     * rest stay as a fallback for a session whose cached projection is missing.
     * When `onlyViewers` is true (new-session preflight), limit to sessions
     * tracked in `viewSessions` or whose cached `workingDirectory` differs from
     * `workspacePath` so normal blank drafts incur no request.
     * A missing list is a no-op, never an error.
     */
    function blankWorkspaceMembers(sessions, listed, workspace, workspacePath, keepId, runPath, onlyViewers) {
      try {
        if (!workspace || !Array.isArray(workspace.sessionIds) || !workspacePath) return [];
        var snapshot = sessions.list && typeof sessions.list.getSnapshot === 'function'
          ? sessions.list.getSnapshot()
          : null;
        if (!snapshot || !snapshot.byId) return [];
        var ids = Array.isArray(snapshot.ids) ? snapshot.ids : Object.keys(snapshot.byId);
        var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
        var matches = [];
        var rest = [];
        for (var i = 0; i < ids.length; i += 1) {
          var id = ids[i];
          if (id === keepId || archived.indexOf(id) >= 0 || workspace.sessionIds.indexOf(id) < 0) continue;
          var summary = snapshot.byId[id];
          if (!summary || !summary.blank || summary.cwd !== workspacePath) continue;
          var workingDirectory = summary.projectionValues && summary.projectionValues.workingDirectory;
          var boundElsewhere = typeof workingDirectory === 'string' && workingDirectory !== '' && workingDirectory !== workspacePath;
          if (onlyViewers && !viewSessions[id] && !boundElsewhere) continue;
          if (runPath ? workingDirectory === runPath : boundElsewhere) matches.push(id);
          else rest.push(id);
        }
        return matches.concat(rest).slice(0, MAX_VIEW_CANDIDATES);
      } catch (_error) {
        // bizsim-lint-allow no-silent-error-collapse: best-effort client session-store query returns no candidates when store is unavailable
        return [];
      }
    }

    /**
     * First-run onboarding: reuse DSH's directory picker and register the
     * project as a workspace (idempotent). It does not create a session or a
     * run; starting a new Lead session creates the case at H0.
     * A cancel is a no-op: no workspace, no session, no write.
     */
    export function chooseProject(ctx) {
      var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
      if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== 'function') {
        return Promise.reject(new Error('directory picker is unavailable'));
      }
      if (!workspaces || typeof workspaces.create !== 'function') {
        return Promise.reject(new Error('workspaces.create is unavailable'));
      }
      return Promise.resolve(uiWorkspace.pickDirectory()).then(function (picked) {
        if (!picked) return null;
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
