// Client module: settings.js.

import { React } from './react.mjs';
import { resetDefaultWorkspaceName } from './helpers.mjs';
import { normalizePath } from './store.mjs';
import { bump, createGeneration } from './async-guard.mjs';

// Run settings store: one cached workspace read/write shared by the page and
    // the composer entry. It sits beside the projection store because both are
    // the host bridge. The interface locale handoff rides the same file, so a
    // save that does not mention `locale` must not be the only writer.
    export var settingsCache = {};
    // resetSettings() bumps the generation so an in-flight response cannot write
    // an entry the reset cleared or wake a listener the reset removed.
    var settingsGeneration = createGeneration();
    export function settingsEntry(workspace) {
      var key = normalizePath(workspace);
      if (!key) return null;
      if (!settingsCache[key]) {
        settingsCache[key] = {
          workspace: key, loading: true, settings: null, persisted: null, error: null, unavailable: null,
          saving: false, saved: false, saveError: null, failedDraft: null, failedPatch: null, listeners: [], started: false,
          localeSyncing: false, localeError: null, writeSeq: 0, writeChain: Promise.resolve(), loadSeq: 0,
          retryTimer: null, retryCount: 0, localeRetryTimer: null, localeRetryCount: 0, localeWanted: null,
          unsubscribeSync: null,
        };
      }
      return settingsCache[key];
    }
    export function settingsSnapshot(current) {
      return {
        loading: current.loading, settings: current.settings, persisted: current.persisted,
        error: current.error, unavailable: current.unavailable,
        saving: current.saving, saved: current.saved, saveError: current.saveError,
        failedDraft: current.failedDraft, failedPatch: current.failedPatch, localeError: current.localeError,
      };
    }
    export function notifySettings(current) {
      var next = settingsSnapshot(current);
      current.listeners.slice().forEach(function (fn) { fn(next); });
    }
    export function settingsFailure(response) {
      return response.json().catch(function () { return {}; }).then(function (body) {
        var failure = /** @type {any} */ (new Error((body && body.error) || ('settings HTTP ' + response.status)));
        failure.status = response.status;
        failure.code = (body && body.code) || 'settings-error';
        failure.field = (body && body.field) || null;
        throw failure;
      });
    }
    export function clearReadRetry(current) {
      if (current && current.retryTimer) { clearTimeout(current.retryTimer); current.retryTimer = null; }
    }
    export function scheduleReadRetry(current) {
      if (!current || current.retryTimer || current.retryCount >= 2 || current.listeners.length === 0) return;
      current.retryCount += 1;
      var generation = settingsGeneration.value;
      current.retryTimer = setTimeout(function () {
        current.retryTimer = null;
        if (generation === settingsGeneration.value && current.listeners.length > 0) loadSettings(current.workspace);
      }, 250 * current.retryCount);
      if (current.retryTimer && typeof current.retryTimer.unref === 'function') current.retryTimer.unref();
    }
    export function loadSettings(workspace) {
      var current = settingsEntry(workspace);
      if (!current) return Promise.resolve();
      if (typeof fetch !== 'function') {
        current.loading = false;
        current.error = 'fetch unavailable';
        notifySettings(current);
        return Promise.resolve();
      }
      var seq = (current.loadSeq += 1);
      var writeSeq = current.writeSeq;
      var generation = settingsGeneration.value;
      clearReadRetry(current);
      current.loading = true;
      current.error = null;
      notifySettings(current);
      return fetch('/bizsim/run-settings?workspace=' + encodeURIComponent(current.workspace), { cache: 'no-store' })
        .then(function (response) {
          if (!response.ok) return settingsFailure(response);
          return response.json();
        })
        .then(function (data) {
          if (seq !== current.loadSeq || writeSeq !== current.writeSeq || generation !== settingsGeneration.value) return;
          current.settings = data && data.settings ? data.settings : null;
          current.persisted = current.settings;
          current.loading = false;
          current.error = null;
          current.unavailable = data && !data.settings && data.code === 'dsh-default-workspace' ? data.code : null;
          current.saved = false;
          current.saveError = null;
          current.failedDraft = null;
          current.failedPatch = null;
          current.retryCount = 0;
          clearReadRetry(current);
          notifySettings(current);
        })
        .catch(function (error) {
          // A read that a save already superseded must not surface its failure.
          if (seq !== current.loadSeq || writeSeq !== current.writeSeq || generation !== settingsGeneration.value) return;
          current.loading = false;
          current.error = error.message;
          notifySettings(current);
          scheduleReadRetry(current);
        });
    }
    var CROSS_TAB_KEY_PREFIX = 'bizsim:run-settings:';
    function notifyCrossTabSettings(workspace) {
      try {
        if (typeof window !== 'undefined' && window.localStorage && typeof window.localStorage.setItem === 'function') {
          window.localStorage.setItem(CROSS_TAB_KEY_PREFIX + workspace, String(Date.now()));
        }
      } catch (e) { /* ignore storage access errors in restricted environments */ }
    }
    function hasPendingCustomDraft(current) {
      var s = current && current.settings;
      if (!s) return false;
      for (var i = 0; i < SETTINGS_FIELDS.length; i += 1) {
        var f = SETTINGS_FIELDS[i];
        if (s[f] === 'custom' && String(s[f + '_text'] || '').trim() === '') return true;
      }
      return false;
    }
    function attachCrossTabSync(current) {
      if (current.unsubscribeSync || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
      var win = window;
      var doc = typeof document !== 'undefined' ? document : null;
      var generation = settingsGeneration.value;
      var refresh = function () {
        if (generation !== settingsGeneration.value || current.listeners.length === 0) return;
        if (current.saving || current.loading || hasPendingCustomDraft(current)) return;
        loadSettings(current.workspace);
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
    export function saveSettings(workspace, next, patch) {
      var current = settingsEntry(workspace);
      if (!current) return Promise.resolve(null);
      if (typeof fetch !== 'function') {
        current.saveError = 'fetch unavailable';
        notifySettings(current);
        return Promise.resolve(null);
      }
      var seq = (current.writeSeq += 1);
      var generation = settingsGeneration.value;
      current.settings = next;
      current.saving = true;
      current.saved = false;
      current.saveError = null;
      current.failedDraft = null;
      current.failedPatch = null;
      notifySettings(current);
      var request = function () {
        if (generation !== settingsGeneration.value) return null;
        var handleSaveError = function (error) {
          if (seq !== current.writeSeq || generation !== settingsGeneration.value) return null;
          current.saving = false;
          current.settings = current.persisted;
          current.failedDraft = next;
          current.failedPatch = patch || null;
          current.saveError = error.message;
          notifySettings(current);
          // A failed user save must not starve a pending locale handoff: the
          // interface language still has to reach the file.
          if (current.localeWanted && (!next || next.locale !== current.localeWanted)) {
            scheduleLocaleRetry(current, current.localeWanted);
          }
          return null;
        };
        var postSettings = function (payload) {
          if (generation !== settingsGeneration.value) return null;
          return fetch('/bizsim/run-settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ workspace: current.workspace, settings: payload }),
            cache: 'no-store',
          })
            .then(function (response) {
              if (!response.ok) return settingsFailure(response);
              return response.json();
            })
            .then(function (data) {
              if (generation !== settingsGeneration.value) return current.settings;
              var resolved = data && data.settings ? data.settings : null;
              if (resolved) current.persisted = resolved;
              if (seq !== current.writeSeq) return current.settings;
              current.settings = resolved || current.settings;
              current.saving = false;
              current.saved = true;
              current.saveError = null;
              current.failedDraft = null;
              current.failedPatch = null;
              notifySettings(current);
              notifyCrossTabSettings(current.workspace);
              return current.settings;
            })
            .catch(handleSaveError);
        };
        if (!patch) return postSettings(next);
        return fetch('/bizsim/run-settings?workspace=' + encodeURIComponent(current.workspace), { cache: 'no-store' })
          .then(function (response) {
            if (!response.ok) return settingsFailure(response);
            return response.json();
          })
          .then(function (data) {
            var remote = data && data.settings ? data.settings : null;
            var base = remote ? settingsForSave(remote, remote) : next;
            return postSettings(settingsForSave(Object.assign({}, base || {}, patch), remote || current.persisted));
          })
          .catch(handleSaveError);
      };
      // One writer per workspace: a locale sync and a user save must reach the
      // host in call order, and an older response must never replace a newer
      // value on screen or in `persisted`.
      var pending = current.writeChain.then(request, request);
      current.writeChain = pending;
      return pending;
    }
    export var SETTINGS_FIELDS = ['pace', 'evidence', 'output'];
    export function persistedFieldValue(persisted, field) {
      var previous = persisted ? persisted[field] : null;
      var previousText = persisted ? String(persisted[field + '_text'] || '').trim() : '';
      if (previous && !(previous === 'custom' && previousText === '')) {
        return { value: previous, text: previous === 'custom' ? previousText : '' };
      }
      return { value: 'auto', text: '' };
    }
    /**
     * The payload a save can send: an empty custom is not a requirement, so it
     * falls back to the last persisted value (or `auto`) instead of blocking the
     * other groups. The draft on screen is untouched.
     */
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
    export function revertSettingsField(workspace, field) {
      var current = settingsEntry(workspace);
      if (!current || !current.settings) return;
      var restored = persistedFieldValue(current.persisted, field);
      var next = Object.assign({}, current.settings, {});
      next[field] = restored.value;
      next[field + '_text'] = restored.text;
      updateSettings(workspace, next);
    }
    export function saveSettingsDraft(workspace, draft, patch) {
      var current = settingsEntry(workspace);
      if (!current) return Promise.resolve(null);
      return saveSettings(workspace, settingsForSave(draft, current.persisted), patch || null);
    }
    export function updateSettings(workspace, next) {
      var current = settingsEntry(workspace);
      if (!current) return;
      current.settings = next;
      current.saved = false;
      current.saveError = null;
      current.failedDraft = null;
      current.failedPatch = null;
      notifySettings(current);
    }
    export function subscribeSettings(workspace, listener) {
      var current = settingsEntry(workspace);
      if (!current) return function () {};
      var active = true;
      var generation = settingsGeneration.value;
      current.listeners.push(listener);
      attachCrossTabSync(current);
      if (!current.started || (current.error && !current.loading)) {
        current.started = true;
        loadSettings(workspace).then(function () {
          if (!active || generation !== settingsGeneration.value || current.listeners.indexOf(listener) < 0) return;
          listener(settingsSnapshot(current));
        });
      } else {
        listener(settingsSnapshot(current));
      }
      return function () {
        active = false;
        current.listeners = current.listeners.filter(function (item) { return item !== listener; });
        if (current.listeners.length === 0) {
          current.started = false;
          clearReadRetry(current);
          clearLocaleRetry(current);
          if (current.unsubscribeSync) current.unsubscribeSync();
          current.localeRetryCount = 0;
          current.localeWanted = null;
        }
      };
    }
    function useSettingsBlankView(loading, err) {
      return { loading: loading, settings: null, error: err, unavailable: null, saving: false, saved: false, saveError: null, failedDraft: null, failedPatch: null, localeError: null };
    }
    export function useSettings(workspace) {
      var state = React.useState(useSettingsBlankView(Boolean(workspace), null));
      var view = state[0];
      var setView = state[1];
      React.useEffect(function () {
        if (!workspace) { setView(useSettingsBlankView(false, 'no-workspace')); return undefined; }
        setView(useSettingsBlankView(true, null));
        return subscribeSettings(workspace, function (next) { setView(next); });
      }, [workspace]);
      return view;
    }
    // The delivery language has two values; an interface locale outside `en`
    // reads as `zh`, matching D118 rather than inventing a third language.
    export function settingsLocalePatch(settings, locale) {
      if (!settings) return null;
      var want = locale === 'en' ? 'en' : 'zh';
      if (settings.locale === want) return null;
      var next = {};
      for (var key in settings) {
        if (Object.prototype.hasOwnProperty.call(settings, key)) next[key] = settings[key];
      }
      next.locale = want;
      return next;
    }
    export function clearLocaleRetry(current) {
      if (current && current.localeRetryTimer) { clearTimeout(current.localeRetryTimer); current.localeRetryTimer = null; }
    }
    export function scheduleLocaleRetry(current, locale) {
      if (!current || current.localeRetryTimer || current.localeRetryCount >= 2 || current.listeners.length === 0) return;
      current.localeRetryCount += 1;
      var generation = settingsGeneration.value;
      current.localeRetryTimer = setTimeout(function () {
        current.localeRetryTimer = null;
        if (generation === settingsGeneration.value && current.localeWanted === locale && current.listeners.length > 0) {
          syncSettingsLocale(current.workspace, locale);
        }
      }, 500 * current.localeRetryCount);
      if (current.localeRetryTimer && typeof current.localeRetryTimer.unref === 'function') current.localeRetryTimer.unref();
    }
    export function syncSettingsLocale(workspace, locale) {
      var current = settingsEntry(workspace);
      if (!current || current.listeners.length === 0) return;
      if (current.localeWanted !== locale) {
        current.localeWanted = locale;
        current.localeRetryCount = 0;
        if (current.localeError) {
          current.localeError = null;
          notifySettings(current);
        }
        clearLocaleRetry(current);
      }
      if (current.localeSyncing || current.saving || !current.persisted) return;
      // The locale handoff is a metadata patch over the *persisted* snapshot,
      // never over an unsaved draft and never over a newer user save.
      var next = settingsLocalePatch(settingsForSave(current.persisted, current.persisted), locale);
      if (!next) {
        current.localeRetryCount = 0;
        if (current.localeError) {
          current.localeError = null;
          notifySettings(current);
        }
        clearLocaleRetry(current);
        return;
      }
      current.localeSyncing = true;
      var syncGeneration = settingsGeneration.value;
      // On initial/fresh sync, fetch latest server state via patch-merge so changing
      // UI locale never clobbers another tab's persisted fields; on retry keep direct POST.
      var localePatch = current.localeRetryCount === 0 ? { locale: next.locale } : null;
      saveSettings(workspace, next, localePatch).then(function (saved) {
        if (syncGeneration !== settingsGeneration.value) return;
        current.localeSyncing = false;
        if (current.listeners.length === 0 || !current.localeWanted) return;
        if (current.localeWanted !== locale) {
          // The human changed the interface language while this write was in
          // flight; the newer locale wins, not the completed older one.
          syncSettingsLocale(current.workspace, current.localeWanted);
          return;
        }
        if (saved) {
          current.localeRetryCount = 0;
          if (current.localeError) {
            current.localeError = null;
            // saveSettings already notified its own success; clear the named
            // locale failure explicitly so the entry returns to the pace.
            notifySettings(current);
          }
          clearLocaleRetry(current);
        } else {
          // The generic saveError is not enough here: H0 will fall back to zh
          // when this file has no locale, so the UI carries a named state.
          current.localeError = locale;
          notifySettings(current);
          scheduleLocaleRetry(current, locale);
        }
      });
    }
    export function useRunSettings(workspace, locale) {
      var view = useSettings(workspace);
      React.useEffect(function () {
        if (workspace && locale) syncSettingsLocale(workspace, locale);
      }, [workspace, locale, view.settings, view.loading]);
      return view;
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
        fetch('/bizsim/workspace', { cache: 'no-store' })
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

    /** Drop every cached settings entry and its retry timer; a fresh client starts empty. */
    export function resetSettings() {
      bump(settingsGeneration);
      Object.keys(settingsCache).forEach(function (key) {
        var cur = settingsCache[key];
        if (cur) {
          clearReadRetry(cur);
          clearLocaleRetry(cur);
          if (cur.unsubscribeSync) cur.unsubscribeSync();
        }
      });
      settingsCache = {};
      resetDefaultWorkspaceName();
    }
