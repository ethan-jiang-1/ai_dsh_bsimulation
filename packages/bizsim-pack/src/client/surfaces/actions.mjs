// Client module: surfaces/actions.js.

export function openCase(ctx, workspaceId, runPath, options) {
      var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
      if (!sessions || typeof sessions.create !== 'function') {
        return Promise.reject(new Error('sessions.create is unavailable'));
      }
      var mode = options && options.view ? 'view' : 'bind';
      var workspacePath = options && options.workspacePath;
      if (!workspacePath) {
        var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
        var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
          ? workspaces.list.getSnapshot()
          : null;
        var match = listed && Array.isArray(listed.items)
          ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
          : null;
        if (match && match.path) workspacePath = match.path;
      }
      var request = workspacePath
        ? { cwd: workspacePath, agentPreset: 'lead' }
        : { workspaceId: workspaceId, agentPreset: 'lead' };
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
          return fetch('/bizsim/session/enter', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId: sessionId, run: runPath, mode: mode }),
            cache: 'no-store',
          }).then(function (response) {
            if (response.ok) return sessionId;
            return response.json().then(function (body) {
              throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
            });
          });
        })
        .then(function (sessionId) {
          var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
          if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
            throw new Error('uiWorkspace.openSession is unavailable');
          }
          uiWorkspace.openSession(sessionId);
          return sessionId;
        });
    }

    /**
     * First-run onboarding: reuse DSH's directory picker and register the
     * project as a workspace (idempotent). It does not create a session or a
     * run; the new-simulation entry creates both after the user submits.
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
        return response.json().then(function (body) {
          if (!response.ok) throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
          return body;
        });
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
                return response.json().then(function (body) {
                  throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
                });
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
