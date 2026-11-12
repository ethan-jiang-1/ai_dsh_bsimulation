    // Run settings store: one cached workspace read/write shared by the page and
    // the composer entry. It sits beside the projection store because both are
    // the host bridge. The interface locale handoff rides the same file, so a
    // save that does not mention `locale` must not be the only writer.
    var settingsCache = {};
    function settingsEntry(workspace) {
      var key = normalizePath(workspace);
      if (!key) return null;
      if (!settingsCache[key]) {
        settingsCache[key] = {
          workspace: key, loading: true, settings: null, persisted: null, error: null,
          saving: false, saved: false, saveError: null,
          listeners: [], started: false, localeSyncing: false,
        };
      }
      return settingsCache[key];
    }
    function settingsSnapshot(current) {
      return {
        loading: current.loading, settings: current.settings, error: current.error,
        saving: current.saving, saved: current.saved, saveError: current.saveError,
      };
    }
    function notifySettings(current) {
      var next = settingsSnapshot(current);
      for (var i = 0; i < current.listeners.length; i += 1) current.listeners[i](next);
    }
    function settingsFailure(response) {
      return response.json().catch(function () { return {}; }).then(function (body) {
        var failure = new Error((body && body.error) || ('settings HTTP ' + response.status));
        failure.status = response.status;
        failure.code = (body && body.code) || 'settings-error';
        failure.field = (body && body.field) || null;
        throw failure;
      });
    }
    function loadSettings(workspace) {
      var current = settingsEntry(workspace);
      if (!current) return Promise.resolve();
      if (typeof fetch !== 'function') {
        current.loading = false;
        current.error = 'fetch unavailable';
        notifySettings(current);
        return Promise.resolve();
      }
      current.loading = true;
      current.error = null;
      notifySettings(current);
      return fetch('/bizsim/run-settings?workspace=' + encodeURIComponent(current.workspace), { cache: 'no-store' })
        .then(function (response) {
          if (!response.ok) return settingsFailure(response);
          return response.json();
        })
        .then(function (data) {
          current.settings = data && data.settings ? data.settings : null;
          current.persisted = current.settings;
          current.loading = false;
          current.error = null;
          current.saved = false;
          current.saveError = null;
          notifySettings(current);
        })
        .catch(function (error) {
          current.loading = false;
          current.error = error.message;
          notifySettings(current);
        });
    }
    function saveSettings(workspace, next) {
      var current = settingsEntry(workspace);
      if (!current) return Promise.resolve(null);
      if (typeof fetch !== 'function') {
        current.saveError = 'fetch unavailable';
        notifySettings(current);
        return Promise.resolve(null);
      }
      current.settings = next;
      current.saving = true;
      current.saved = false;
      current.saveError = null;
      notifySettings(current);
      return fetch('/bizsim/run-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace: current.workspace, settings: next }),
        cache: 'no-store',
      })
        .then(function (response) {
          if (!response.ok) return settingsFailure(response);
          return response.json();
        })
        .then(function (data) {
          current.settings = data && data.settings ? data.settings : current.settings;
          current.persisted = current.settings;
          current.saving = false;
          current.saved = true;
          current.saveError = null;
          notifySettings(current);
          return current.settings;
        })
        .catch(function (error) {
          current.saving = false;
          current.saveError = error.message;
          notifySettings(current);
          return null;
        });
    }
    var SETTINGS_FIELDS = ['pace', 'evidence', 'output'];
    /**
     * The payload a save can send: an empty custom is not a requirement, so it
     * falls back to the last persisted value (or `auto`) instead of blocking the
     * other groups. The draft on screen is untouched.
     */
    function settingsForSave(draft, persisted) {
      if (!draft) return null;
      var next = {};
      for (var key in draft) {
        if (Object.prototype.hasOwnProperty.call(draft, key)) next[key] = draft[key];
      }
      for (var i = 0; i < SETTINGS_FIELDS.length; i += 1) {
        var field = SETTINGS_FIELDS[i];
        if (next[field] !== 'custom' || String(next[field + '_text'] || '').trim() !== '') continue;
        var previous = persisted ? persisted[field] : null;
        var previousText = persisted ? String(persisted[field + '_text'] || '').trim() : '';
        if (previous && !(previous === 'custom' && previousText === '')) {
          next[field] = previous;
          next[field + '_text'] = previous === 'custom' ? previousText : '';
        } else {
          next[field] = 'auto';
          next[field + '_text'] = '';
        }
      }
      return next;
    }
    function saveSettingsDraft(workspace, draft) {
      var current = settingsEntry(workspace);
      if (!current) return Promise.resolve(null);
      return saveSettings(workspace, settingsForSave(draft, current.persisted));
    }
    function updateSettings(workspace, next) {
      var current = settingsEntry(workspace);
      if (!current) return;
      current.settings = next;
      current.saved = false;
      notifySettings(current);
    }
    function subscribeSettings(workspace, listener) {
      var current = settingsEntry(workspace);
      if (!current) return function () {};
      current.listeners.push(listener);
      if (!current.started) {
        current.started = true;
        loadSettings(workspace).then(function () { listener(settingsSnapshot(current)); });
      } else {
        listener(settingsSnapshot(current));
      }
      return function () {
        current.listeners = current.listeners.filter(function (item) { return item !== listener; });
        if (current.listeners.length === 0) current.started = false;
      };
    }
    function useSettings(workspace) {
      var state = React.useState({ loading: Boolean(workspace), settings: null, error: null, saving: false, saved: false, saveError: null });
      var view = state[0];
      var setView = state[1];
      React.useEffect(function () {
        if (!workspace) {
          setView({ loading: false, settings: null, error: 'no-workspace', saving: false, saved: false, saveError: null });
          return undefined;
        }
        // A session switch is a new workspace: never keep the previous file's
        // values on screen while the new one loads.
        setView({ loading: true, settings: null, error: null, saving: false, saved: false, saveError: null });
        return subscribeSettings(workspace, function (next) { setView(next); });
      }, [workspace]);
      return view;
    }
    // The delivery language has two values; an interface locale outside `en`
    // reads as `zh`, matching D118 rather than inventing a third language.
    function settingsLocalePatch(settings, locale) {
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
    function syncSettingsLocale(workspace, locale) {
      var current = settingsEntry(workspace);
      if (!current || current.localeSyncing || !current.settings) return;
      var next = settingsLocalePatch(settingsForSave(current.settings, current.persisted), locale);
      if (!next) return;
      current.localeSyncing = true;
      saveSettings(workspace, next).then(function () { current.localeSyncing = false; });
    }
    function useRunSettings(workspace, locale) {
      var view = useSettings(workspace);
      React.useEffect(function () {
        if (workspace && locale) syncSettingsLocale(workspace, locale);
      }, [workspace, locale, view.settings, view.loading]);
      return view;
    }
    // A tab and the composer entry are session-scoped; the session cwd is the
    // workspace. Without a session, the startup workspace is the only source.
    function useSessionWorkspace(props) {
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
        if (currentCwd) setWorkspace(currentCwd);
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
    function useLocaleValue(getter, subscribe) {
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
