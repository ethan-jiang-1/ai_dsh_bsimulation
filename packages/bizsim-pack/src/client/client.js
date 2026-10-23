window.__ModuleLoader__.load({
  id: 'dsh-bizsim-pack',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    var React = require('react');
    var ID = 'dsh-bizsim-pack';
    var KIND = 'bizsim-cockpit';

    function text(value, fallback) {
      return value === null || value === undefined || value === '' ? fallback : String(value);
    }

    function Row(props) {
      return React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '3px 0' } },
        React.createElement('span', { style: { opacity: 0.65 } }, props.label),
        React.createElement('strong', { style: { textAlign: 'right' } }, text(props.value, '—')),
      );
    }

    function Cockpit(props) {
      var sessionId = props.sessionId;
      var useSessions = props.useSessions;
      var cwd = useSessions(function (state) {
        var session = state && state.byId ? state.byId[sessionId] : undefined;
        return session ? session.cwd : undefined;
      });
      var state = React.useState({ loading: true, data: null, error: null });
      var view = state[0];
      var setView = state[1];

      React.useEffect(function () {
        if (!cwd) {
          setView({ loading: false, data: null, error: 'No session workspace.' });
          return undefined;
        }
        var live = true;
        setView({ loading: true, data: null, error: null });
        fetch('/bizsim/projection?run=' + encodeURIComponent(cwd), { cache: 'no-store' })
          .then(function (response) {
            if (!response.ok) throw new Error('projection HTTP ' + response.status);
            return response.json();
          })
          .then(function (data) { if (live) setView({ loading: false, data: data, error: null }); })
          .catch(function (error) { if (live) setView({ loading: false, data: null, error: error.message }); });
        return function () { live = false; };
      }, [cwd]);

      if (view.loading) return React.createElement('div', { style: { padding: 16 } }, 'Loading BizSim run…');
      if (view.error) return React.createElement('div', { style: { padding: 16, color: '#b42318' } }, view.error);
      var data = view.data;
      var gaps = data.basis ? data.basis.gaps : 0;
      var scenarios = (data.scenarios || []).join(', ');
      var hitl = data.pending_hitl;
      var finalUrl = '/bizsim/final?run=' + encodeURIComponent(data.run_path);
      return React.createElement(
        'div',
        { style: { padding: 16, fontSize: 13, lineHeight: 1.5 } },
        React.createElement('h3', { style: { margin: '0 0 4px' } }, 'BizSim Cockpit'),
        React.createElement('div', { style: { opacity: 0.65, marginBottom: 12, fontFamily: 'monospace', fontSize: 11 } }, data.run_path),
        React.createElement(Row, { label: 'Phase', value: data.phase }),
        React.createElement(Row, { label: 'Status', value: data.status }),
        React.createElement(Row, { label: 'Iteration', value: data.iteration }),
        React.createElement(Row, { label: 'Schema', value: data.schema_version }),
        React.createElement(Row, { label: 'Basis rows', value: data.basis ? data.basis.total : 0 }),
        React.createElement(Row, { label: 'Basis gaps', value: gaps + ' (' + (data.basis ? data.basis.decision_critical : 0) + ' critical)' }),
        React.createElement(Row, { label: 'Scenarios', value: scenarios }),
        React.createElement(Row, { label: 'Panel', value: data.panel ? data.panel.status : 'missing' }),
        React.createElement(Row, { label: 'Consensus', value: data.panel ? data.panel.consensus : null }),
        React.createElement(Row, { label: 'Dissent', value: data.panel ? data.panel.dissent : null }),
        React.createElement(Row, { label: 'Pending HITL', value: hitl ? hitl.type + ' · ' + hitl.options : 'none' }),
        React.createElement(Row, { label: 'Block request', value: data.blocked && data.blocked.requested ? data.blocked.text : 'none' }),
        React.createElement(
          'div',
          { style: { marginTop: 12 } },
          React.createElement(
            'a',
            { href: finalUrl, target: '_blank', rel: 'noreferrer', style: { color: '#2563eb' } },
            data.final && data.final.exists ? 'Open FINAL.md' : 'FINAL.md not written yet',
          ),
        ),
        React.createElement(
          'p',
          { style: { marginTop: 16, opacity: 0.55, fontSize: 11 } },
          'Read-only. The cockpit reads the host projection; it never writes run files and never answers HITL.',
        ),
      );
    }

    var inject = ['slots', 'sidebarRightTabs'];

    function apply(ctx) {
      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: ID,
          kind: KIND,
          title: function () { return 'BizSim'; },
          guide: [{
            id: ID,
            order: 40,
            title: function () { return 'BizSim Cockpit'; },
            description: function () { return 'Read-only run state, Basis gaps, panel, HITL, and FINAL'; },
          }],
        });
      }, 'bizsim-cockpit: tab type');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID }, Cockpit);
        });
      }, 'bizsim-cockpit: tab body');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab.title', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: ID }, function () { return 'BizSim'; });
        });
      }, 'bizsim-cockpit: tab title');
    }

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});
