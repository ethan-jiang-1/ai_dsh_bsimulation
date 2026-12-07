// Client module: settings-sync.js.

import { React } from './react.mjs';

var CROSS_TAB_KEY_PREFIX = 'bizsim:run-settings:';

export var SETTINGS_FIELDS = ['pace', 'evidence', 'output'];

export function persistedFieldValue(persisted, field) {
  var previous = persisted ? persisted[field] : null;
  var previousText = persisted ? String(persisted[field + '_text'] || '').trim() : '';
  if (previous && !(previous === 'custom' && previousText === '')) {
    return { value: previous, text: previous === 'custom' ? previousText : '' };
  }
  return { value: 'auto', text: '' };
}

export function settingsForSave(draft, persisted) {
  if (!draft) return null;
  var next = {};
  for (var key in draft) {
    if (Object.prototype.hasOwnProperty.call(draft, key)) next[key] = draft[key];
  }
  for (var i = 0; i < SETTINGS_FIELDS.length; i += 1) {
    var field = SETTINGS_FIELDS[i];
    if (next[field] !== 'custom' || String(next[field + '_text'] || '').trim() !== '') continue;
    var restored = persistedFieldValue(persisted, field);
    next[field] = restored.value;
    next[field + '_text'] = restored.text;
  }
  return next;
}

export function settingsLocalePatch(settings, locale) {
  if (!settings) return null;
  var rawLocale = typeof locale === 'string' ? locale.trim() : '';
  var want = (!rawLocale || /^zh(?:-|$)/i.test(rawLocale)) ? 'zh' : 'en';
  if (settings.locale === want) return null;
  var next = {};
  for (var key in settings) {
    if (Object.prototype.hasOwnProperty.call(settings, key)) next[key] = settings[key];
  }
  next.locale = want;
  return next;
}

export function hasPendingCustomDraft(current) {
  var s = current && current.settings;
  if (!s) return false;
  for (var i = 0; i < SETTINGS_FIELDS.length; i += 1) {
    var f = SETTINGS_FIELDS[i];
    if (s[f] === 'custom' && String(s[f + '_text'] || '').trim() === '') return true;
  }
  return false;
}

export function notifyCrossTabSettings(workspace) {
  try {
    if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.setItem === 'function') {
      window.localStorage.setItem(CROSS_TAB_KEY_PREFIX + workspace, String(Date.now()));
    }
  } catch (e) { /* ignore storage access errors in restricted environments */ }
}

export function attachCrossTabSync(current, canSync, onRefresh) {
  if (current.unsubscribeSync || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  var win = window;
  var doc = typeof document !== 'undefined' ? document : null;
  var refresh = function () {
    if (canSync()) onRefresh();
  };
  var onStorage = function (event) {
    if (!event || event.key === CROSS_TAB_KEY_PREFIX + current.workspace) refresh();
  };
  var onVisible = function () {
    if (!doc || !doc.hidden) refresh();
  };
  win.addEventListener('focus', refresh);
  win.addEventListener('storage', onStorage);
  if (doc && typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', onVisible);
  }
  current.unsubscribeSync = function () {
    if (typeof win.removeEventListener === 'function') {
      win.removeEventListener('focus', refresh);
      win.removeEventListener('storage', onStorage);
    }
    if (doc && typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('visibilitychange', onVisible);
    }
    current.unsubscribeSync = null;
  };
}

// A tab and the composer entry are session-scoped; the session cwd is the
// workspace. Without a session, the startup workspace is the only source.
export function useSessionWorkspace(props) {
  var currentCwd = props && props.useSessions
    ? props.useSessions(function (state) {
      var session = state && state.byId && props.sessionId ? state.byId[props.sessionId] : undefined;
      return session ? session.cwd : undefined;
    })
    : undefined;
  var state = React.useState(currentCwd || '');
  var workspace = state[0];
  var setWorkspace = state[1];
  React.useEffect(function () {
    setWorkspace(currentCwd || '');
  }, [currentCwd]);
  React.useEffect(function () {
    if (workspace || typeof fetch !== 'function') return undefined;
    var alive = true;
    fetch('bizsim/workspace', { cache: 'no-store' })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (data) {
        if (alive && data && data.workspace && data.exists) setWorkspace(data.workspace);
      })
      .catch(function () { /* the page shows no workspace */ });
    return function () { alive = false; };
  }, [workspace]);
  return workspace;
}

// The active locale id, not only its translations: the settings handoff and
// the entry label need the id (`zh` | `en`) and must follow a live switch.
export function useLocaleValue(getter, subscribe) {
  var state = React.useState(function () {
    try { return typeof getter === 'function' ? getter() : 'zh'; } catch (error) { return 'zh'; }
  });
  var locale = state[0];
  var setActiveLocale = state[1];
  React.useEffect(function () {
    if (typeof subscribe !== 'function') return undefined;
    var alive = true;
    var sync = function () {
      if (!alive) return;
      try { setActiveLocale(typeof getter === 'function' ? getter() : 'zh'); } catch (error) { setActiveLocale('zh'); }
    };
    sync();
    return subscribe(sync);
  }, [getter, subscribe]);
  return locale;
}
