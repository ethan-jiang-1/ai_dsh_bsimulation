    // --- Run settings surface: workspace defaults for pace, evidence, delivery ---
    function SettingsGroup(props) {
      var t = props.t;
      var field = props.field;
      var values = props.values;
      var current = props.settings[field] || 'auto';
      var text = props.settings[field + '_text'] || '';
      var rows = values.map(function (value) {
        var label = tr(t, 'settings.' + field + '.' + value);
        var hint = field === 'pace' ? tr(t, 'settings.pace.' + value + 'Hint') : '';
        return React.createElement('label', { className: 'bsim-choice', key: value },
          React.createElement('input', {
            type: 'radio',
            name: field,
            checked: current === value,
            onChange: function () { props.change(field, value); },
          }),
          React.createElement('span', null, label),
          hint ? React.createElement('span', { className: 'bsim-note' }, ' — ' + hint) : null);
      });
      var custom = current === 'custom'
        ? React.createElement('input', {
          type: 'text',
          className: 'bsim-input',
          value: text,
          placeholder: tr(t, 'settings.customPlaceholder'),
          onChange: function (event) { props.change(field + '_text', event.target.value, true); },
          onBlur: function () { props.save(); },
        })
        : null;
      return React.createElement('div', { className: 'bsim-field', key: field },
        React.createElement('span', null, tr(t, 'settings.' + field)),
        rows,
        custom);
    }

    function SettingsTab(props) {
      var t = props.t;
      var currentCwd = props.useSessions
        ? props.useSessions(function (state) {
          var session = state && state.byId ? state.byId[props.sessionId] : undefined;
          return session ? session.cwd : undefined;
        })
        : undefined;
      var workspaceState = React.useState(currentCwd || '');
      var workspace = workspaceState[0];
      var setWorkspace = workspaceState[1];
      var viewState = React.useState({ loading: true, error: null, settings: null, saving: false, saved: false, saveError: null });
      var view = viewState[0];
      var setView = viewState[1];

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

      React.useEffect(function () {
        if (!workspace || typeof fetch !== 'function') {
          setView(function (current) { return Object.assign({}, current, { loading: false }); });
          return undefined;
        }
        var alive = true;
        setView(function (current) { return Object.assign({}, current, { loading: true, error: null }); });
        fetch('/bizsim/run-settings?workspace=' + encodeURIComponent(workspace), { cache: 'no-store' })
          .then(function (response) {
            if (!response.ok) throw new Error('settings HTTP ' + response.status);
            return response.json();
          })
          .then(function (data) {
            if (!alive) return;
            setView({ loading: false, error: null, settings: data.settings, saving: false, saved: false, saveError: null });
          })
          .catch(function (error) {
            if (!alive) return;
            setView(function (current) { return Object.assign({}, current, { loading: false, error: error.message }); });
          });
        return function () { alive = false; };
      }, [workspace]);

      var save = function (next) {
        if (!workspace || typeof fetch !== 'function') return;
        setView(function (current) { return Object.assign({}, current, { settings: next, saving: true, saved: false, saveError: null }); });
        fetch('/bizsim/run-settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspace: workspace, settings: next }),
          cache: 'no-store',
        })
          .then(function (response) {
            if (!response.ok) throw new Error('settings HTTP ' + response.status);
            return response.json();
          })
          .then(function (data) {
            setView(function (current) { return Object.assign({}, current, { settings: data.settings, saving: false, saved: true }); });
          })
          .catch(function (error) {
            setView(function (current) { return Object.assign({}, current, { saving: false, saveError: error.message }); });
          });
      };

      var change = function (field, value, defer) {
        var next = Object.assign({}, view.settings || {}, {});
        next[field] = value;
        setView(function (current) { return Object.assign({}, current, { settings: next, saved: false }); });
        if (!defer) save(next);
      };

      var body = null;
      if (!workspace) {
        body = React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.noWorkspace'));
      } else if (view.loading && !view.settings) {
        body = React.createElement('p', { className: 'bsim-note' }, tr(t, 'common.loading'));
      } else if (view.error) {
        body = React.createElement('p', { className: 'bsim-state bsim-state--error' }, view.error);
      } else {
        body = React.createElement('div', { className: 'bsim-form' },
          React.createElement(SettingsGroup, {
            t: t, field: 'pace', values: ['auto', 'fast', 'medium', 'slow', 'custom'],
            settings: view.settings, change: change, save: function () { save(view.settings); },
          }),
          React.createElement(SettingsGroup, {
            t: t, field: 'evidence', values: ['auto', 'bp_only', 'public_research', 'internal_data', 'custom'],
            settings: view.settings, change: change, save: function () { save(view.settings); },
          }),
          React.createElement(SettingsGroup, {
            t: t, field: 'output', values: ['auto', 'brief', 'one_pager', 'board_memo', 'custom'],
            settings: view.settings, change: change, save: function () { save(view.settings); },
          }),
          React.createElement('p', { className: 'bsim-note' },
            view.saving ? tr(t, 'settings.saving') : view.saveError ? tr(t, 'settings.saveFailed') : view.saved ? tr(t, 'settings.saved') : ''),
          React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.note')));
      }

      return React.createElement(CockpitShell, {
        kind: 'cockpit',
        header: React.createElement(SurfaceHeader, { t: t, title: tr(t, 'settings.title'), locale: props.locale }),
        children: React.createElement('div', null,
          React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.subtitle')),
          body),
      });
    }

    function SettingsEntry(props) {
      return React.createElement('button', {
        type: 'button',
        className: 'bsim-button',
        title: props.title,
        onClick: props.open,
      }, props.label);
    }
