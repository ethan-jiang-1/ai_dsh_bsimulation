// Client module: enhancements.js.

import { React } from './react.mjs';
import { CASES_ID, KIND, NS } from './constants.mjs';
import { BizSimMark, openCockpitTab } from './helpers.mjs';
import { saveSettingsDraft, settingsEntry, subscribeSettings, syncSettingsLocale, updateSettings } from './settings.mjs';
import { onStoreData, onStoreSubscribe, refreshAllProjections, refreshProjection, store } from './store.mjs';
import { isDshDefaultWorkspacePath } from './surfaces/intake-actions.mjs';
import { HeroOptionsEntry, setOptionalRemote } from './surfaces/quickstart.mjs';
import { tr } from './style.mjs';

function BizSimCommandIcon(props) {
  var size = props && props.size ? props.size : 14;
  return React.createElement(BizSimMark, { size: size });
}

function warnOptional(scope, err) {
  if (typeof console !== 'undefined' && typeof console.warn === 'function') {
    console.warn('bizsim: optional ' + scope + ' unavailable', err);
  }
}

function getService(scope, name) {
  if (!scope) return null;
  return (typeof scope.get === 'function' ? scope.get(name) : scope[name]) || null;
}

function sessionCwdOf(ctx, sessionId) {
  var list = ctx && ctx.sessions && ctx.sessions.list && typeof ctx.sessions.list.getSnapshot === 'function'
    ? ctx.sessions.list.getSnapshot()
    : null;
  var rec = list && list.byId && sessionId ? list.byId[sessionId] : null;
  return rec ? rec.cwd : undefined;
}

function registerCommands(ctx, commandUi, t) {
  var regBizSim = commandUi.register({
    name: 'bizsim',
    label: function () { return tr(t, 'tab.title'); },
    description: function () { return tr(t, 'cmd.bizsimDesc'); },
    icon: BizSimCommandIcon,
    available: function (session) {
      return Boolean(session && (session.sessionId || session.cwd));
    },
    ui: {
      kind: 'popupSelect',
      options: function () {
        return Promise.resolve([
          { id: 'brief', label: tr(t, 'hub.brief') },
          { id: 'process', label: tr(t, 'process.title') },
          { id: 'settings', label: tr(t, 'settings.title') },
          { id: 'cases', label: tr(t, 'cases.title') },
        ]);
      },
      onSelect: function (option) {
        if (option && option.id === 'cases') {
          var layout = getService(ctx, 'layout');
          if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(CASES_ID);
          return undefined;
        }
        var section = option && option.id ? option.id : 'brief';
        openCockpitTab(ctx.sidebarRight, section);
        return undefined;
      },
    },
  });
  var regPace = commandUi.register({
    name: 'pace',
    label: function () { return tr(t, 'settings.pace'); },
    description: function () { return tr(t, 'cmd.paceDesc'); },
    icon: BizSimCommandIcon,
    available: function (session) {
      return Boolean(session && (session.cwd || sessionCwdOf(ctx, session.sessionId)));
    },
    ui: {
      kind: 'popupSelect',
      options: function () {
        return Promise.resolve(['auto', 'fast', 'medium', 'slow'].map(function (id) {
          return { id: id, label: tr(t, 'settings.pace.' + id) };
        }));
      },
      onSelect: function (option, session) {
        var sid = session && session.sessionId;
        var cwd = (session && session.cwd) || sessionCwdOf(ctx, sid);
        if (!cwd) throw new Error(tr(t, 'settings.noWorkspace'));
        if (isDshDefaultWorkspacePath(cwd)) throw new Error(tr(t, 'settings.dshDefaultWorkspace'));
        var rec = settingsEntry(cwd);
        var loaded = rec && (rec.persisted || rec.settings);
        var patch = { pace: option.id, pace_text: '' };
        var base = loaded ? Object.assign({}, loaded) : null;
        var next = base ? Object.assign(base, patch) : patch;
        if (base) updateSettings(cwd, next);
        return Promise.resolve(saveSettingsDraft(cwd, next, base ? patch : null)).then(function (saved) {
          if (!saved) {
            var latest = settingsEntry(cwd);
            throw new Error((latest && latest.saveError) || tr(t, 'settings.saveFailed', 'save failed'));
          }
          return saved;
        });
      },
    },
  });
  return function () {
    if (typeof regBizSim === 'function') regBizSim();
    if (typeof regPace === 'function') regPace();
  };
}

function desiredWatchTargets(entry, dir) {
  var runPath = entry && entry.data && entry.data.run && typeof entry.data.run.path === 'string'
    ? entry.data.run.path.trim()
    : '';
  if (!runPath) return dir ? [dir] : [];
  return [
    runPath,
    runPath + '/assessment',
    runPath + '/basis',
    runPath + '/scenarios',
    runPath + '/deliverables',
    runPath + '/panel',
  ];
}

function watchWorkspaceFiles(ctx, scope, remote, workspaceFiles) {
  var wf = workspaceFiles || (remote && remote.workspaceFiles);
  if (!remote || typeof remote.$stream !== 'function' || !wf || typeof wf.changes !== 'function') {
    return undefined;
  }
  var streamsByKey = {};
  var openWatch = function (key, sid, targetPath) {
    var map = streamsByKey[key] || (streamsByKey[key] = {});
    if (map[targetPath]) return;
    try {
      var stream = remote.$stream({
        name: 'bizsim:' + targetPath,
        open: function (lifetime) { return wf.changes(sid, targetPath, lifetime); },
        ended: function () { return new Error('bizsim watch ended'); },
      });
      map[targetPath] = stream;
      Promise.resolve().then(async function () {
        for await (var item of stream) {
          if (!streamsByKey[key] || streamsByKey[key][targetPath] !== stream) break;
          if (item && item.value && item.value.kind === 'ready' && typeof item.accept === 'function') item.accept();
          if (item && item.value && item.value.kind === 'change') {
            refreshProjection(key);
            attach(key);
          }
        }
      }).catch(function (err) { warnOptional('workspaceFiles stream', err); });
    } catch (err) {
      warnOptional('workspaceFiles watch', err);
    }
  };
  var attach = function (key) {
    if (!key || !/^session:/.test(key)) return;
    var sid = key.slice('session:'.length);
    var dir = sessionCwdOf(ctx, sid) || sessionCwdOf(scope, sid);
    var targets = desiredWatchTargets(store[key], dir);
    var map = streamsByKey[key];
    if (map) {
      Object.keys(map).forEach(function (existing) {
        if (targets.indexOf(existing) < 0) {
          var old = map[existing];
          delete map[existing];
          if (old && typeof old.dispose === 'function') old.dispose();
        }
      });
    }
    targets.forEach(function (targetPath) { openWatch(key, sid, targetPath); });
  };
  var detach = function (key) {
    var map = streamsByKey[key];
    if (!map) return;
    delete streamsByKey[key];
    Object.keys(map).forEach(function (p) {
      if (map[p] && typeof map[p].dispose === 'function') map[p].dispose();
    });
  };
  Object.keys(store).forEach(function (key) {
    var current = store[key];
    if (current && (current.started || current.listeners.length > 0)) attach(key);
  });
  var unsubStore = onStoreSubscribe(function (key, active) {
    if (active) attach(key);
    else detach(key);
  });
  var unsubData = onStoreData(function (key) {
    var current = store[key];
    if (current && (current.started || current.listeners.length > 0)) attach(key);
  });
  return function () {
    unsubStore();
    unsubData();
    Object.keys(streamsByKey).forEach(detach);
  };
}

/**
 * Headless locale sync so blank sessions persist interface locale to
 * _run-settings.json even when SettingsEntry is hidden.
 */
export function installHeadlessLocaleSync(ctx, localeId) {
  var activeUnsubs = {};
  var disposers = [];
  var readLocale = function () {
    try { return typeof localeId === 'function' ? localeId() : 'zh'; } catch (e) { return 'zh'; }
  };
  var syncAll = function () {
    var nextLocale = readLocale();
    var seen = {};
    var addWs = function (ws) {
      if (typeof ws === 'string' && ws && !isDshDefaultWorkspacePath(ws)) seen[ws] = true;
    };
    try {
      var sessSnap = ctx && ctx.sessions && ctx.sessions.list && typeof ctx.sessions.list.getSnapshot === 'function'
        ? ctx.sessions.list.getSnapshot() : null;
      var byId = (sessSnap && sessSnap.byId) || {};
      Object.keys(byId).forEach(function (id) { addWs(byId[id] && byId[id].cwd); });
    } catch (err) { warnOptional('headless locale sessions', err); }
    try {
      var wsService = getService(ctx, 'workspaces');
      var wsSnap = wsService && wsService.list && typeof wsService.list.getSnapshot === 'function'
        ? wsService.list.getSnapshot() : null;
      var items = (wsSnap && wsSnap.items) || [];
      items.forEach(function (item) { addWs(item && item.path); });
    } catch (err) { warnOptional('headless locale workspaces', err); }
    Object.keys(activeUnsubs).forEach(function (ws) {
      if (!seen[ws]) { activeUnsubs[ws](); delete activeUnsubs[ws]; }
    });
    Object.keys(seen).forEach(function (ws) {
      if (!activeUnsubs[ws]) {
        activeUnsubs[ws] = subscribeSettings(ws, function (snap) {
          if (snap && !snap.loading) syncSettingsLocale(ws, readLocale());
        });
      }
      syncSettingsLocale(ws, nextLocale);
    });
  };
  try {
    if (ctx && ctx.locale && typeof ctx.locale.subscribe === 'function') {
      disposers.push(ctx.locale.subscribe(syncAll));
    }
  } catch (err) { warnOptional('headless locale subscribe', err); }
  return function () {
    disposers.forEach(function (fn) { if (typeof fn === 'function') fn(); });
    Object.keys(activeUnsubs).forEach(function (ws) { activeUnsubs[ws](); });
    activeUnsubs = {};
  };
}

/**
 * Mount optional host capabilities (`commandUi`, `shortcuts`, `remote`) and UX
 * v7 hero options cleanly under `ctx.inject` and `ctx.effect`.
 */
export function mountEnhancements(ctx, t, opts) {
  var o = opts || {};
  if (ctx && ctx.slots && typeof ctx.slots.inject === 'function' && typeof ctx.slots.register === 'function' && typeof ctx.effect === 'function') {
    ctx.effect(function () {
      return ctx.slots.inject('conversation.hero.options', function () {
        return ctx.slots.register({ name: 'conversation.hero.options', id: 'bizsim-hero-options', order: 10, locale: NS }, function (props) {
          return React.createElement(HeroOptionsEntry, Object.assign({}, props, {
            t: t,
            workspaces: o.workspaces || getService(ctx, 'workspaces'),
            locale: o.localeId,
            localeSubscribe: o.localeSubscribe,
            resolveRemote: o.resolveRemote,
            onOpenCases: o.openCasesHub,
            onOpenSettings: function () { openCockpitTab(ctx.sidebarRight, 'settings'); },
          }));
        });
      });
    }, 'bizsim: hero options');
  }
  if (typeof ctx.on === 'function') {
    ctx.effect(function () {
      return ctx.on('connection/reset', function () { refreshAllProjections(); });
    }, 'bizsim: connection reset sync');
  }
  if (typeof ctx.inject !== 'function') return;

  try {
    ctx.inject(['commandUi'], function (scope) {
      var commandUi = getService(scope, 'commandUi');
      if (!commandUi || typeof commandUi.register !== 'function') return;
      scope.effect(function () { return registerCommands(ctx, commandUi, t); }, 'bizsim: commands');
    });
  } catch (err) {
    warnOptional('commandUi', err);
  }

  try {
    ctx.inject(['shortcuts'], function (scope) {
      var shortcuts = getService(scope, 'shortcuts');
      if (!shortcuts || typeof shortcuts.register !== 'function') return;
      scope.effect(function () {
        return shortcuts.register({
          id: 'bizsim.cockpit.open',
          label: function () { return tr(t, 'tab.title'); },
          aliases: ['bizsim', 'cockpit', 'brief'],
          defaults: {
            'desktop:macos': { code: 'KeyJ', modifiers: ['primary', 'shift'] },
            'desktop:windows': { code: 'KeyJ', modifiers: ['primary', 'shift'] },
            'desktop:linux': { code: 'KeyJ', modifiers: ['primary', 'shift'] },
            'web:macos': { code: 'KeyJ', modifiers: ['primary', 'alt', 'shift'] },
            'web:windows': { code: 'KeyJ', modifiers: ['primary', 'alt', 'shift'] },
          },
          regions: ['page', 'editable', 'terminal'],
          modals: [],
          resolve: function (input) {
            if (ctx.sidebarRight && typeof ctx.sidebarRight.commandTarget === 'function' && typeof ctx.sidebarRight.openTabFromTarget === 'function') {
              var target = ctx.sidebarRight.commandTarget(input && input.target);
              if (!target) return { status: 'blocked', reason: tr(t, 'brief.noWorkspace') };
              return { status: 'handled', run: function () { ctx.sidebarRight.openTabFromTarget(KIND, target); } };
            }
            if (ctx.sidebarRight && ctx.sidebarRight.mounted && typeof ctx.sidebarRight.mounted.getSnapshot === 'function' && !ctx.sidebarRight.mounted.getSnapshot()) {
              return { status: 'blocked', reason: tr(t, 'brief.noWorkspace') };
            }
            return {
              status: 'handled',
              run: function () { openCockpitTab(ctx.sidebarRight, 'brief'); },
            };
          },
        });
      }, 'bizsim: shortcut');
    });
  } catch (err) {
    warnOptional('shortcuts', err);
  }

  try {
    ctx.inject(['remote'], function (scope) {
      if (typeof ctx.on !== 'function' && typeof scope.on === 'function') {
        scope.effect(function () {
          return scope.on('connection/reset', function () { refreshAllProjections(); });
        }, 'bizsim: remote connection reset');
      }
    });
  } catch (err) {
    warnOptional('remote', err);
  }

  try {
    ctx.inject(['remote.agentPresets'], function (scope) {
      var agentPresets = getService(scope, 'remote.agentPresets');
      if (agentPresets && typeof agentPresets.list === 'function') {
        scope.effect(function () {
          setOptionalRemote({ agentPresets: agentPresets });
          return function () { setOptionalRemote(null); };
        }, 'bizsim: quickstart remote');
      }
    });
  } catch (err) {
    warnOptional('remote.agentPresets', err);
  }

  try {
    ctx.inject(['remote', 'remote.workspaceFiles'], function (scope) {
      var remote = getService(scope, 'remote');
      var workspaceFiles = getService(scope, 'remote.workspaceFiles');
      if (remote) {
        scope.effect(function () { return watchWorkspaceFiles(ctx, scope, remote, workspaceFiles); }, 'bizsim: remote workspaceFiles');
      }
    });
  } catch (err) {
    warnOptional('remote.workspaceFiles', err);
  }
}
