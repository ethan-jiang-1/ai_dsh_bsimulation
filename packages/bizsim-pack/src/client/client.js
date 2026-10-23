window.__ModuleLoader__.load({
  id: 'dsh-bizsim-pack',
  factory: function (require) {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    var React = require('react');
    var ID = 'dsh-bizsim-pack';
    var KIND = 'bizsim-cockpit';
    var VIEW_ID = 'bizsim-decision';
    var NS = 'bizsim';
    var POLL_MS = 2000;

    var ZH = {
      'tab.title': 'BizSim',
      'tab.guide': 'BizSim Cockpit',
      'brief.title': '决策简报',
      'brief.noWorkspace': '没有工作区',
      'brief.loading': '正在读取案件…',
      'brief.error': '暂时读不到这个案件',
      'brief.degraded': '部分文件读取失败，显示的是降级视图',
      'brief.legacy': '这个案件早于决策简报；可以打开 FINAL',
      'brief.notReady': '简报还没准备好',
      'brief.missing': '还缺',
      'brief.call': '我的判断',
      'brief.crux': '关键点',
      'brief.ask': '你的决定',
      'brief.final': 'FINAL',
      'brief.updated': '截至',
      'brief.recommended': '推荐',
      'brief.answer': '在对话里回答；这里只读',
      'level.quick': '快速评审',
      'level.stress': '压力测试',
      'level.decision': '决策评审',
      'readiness.ready': '完整',
      'readiness.ready_with_gaps': '有已记录的缺口',
      'readiness.not_ready': '未就绪',
      'readiness.legacy': '旧版',
      'recommendation.go': '进入',
      'recommendation.conditional_go': '有条件进入',
      'recommendation.no_go': '不进入',
      'recommendation.insufficient_evidence': '证据不足',
      'confidence.low': '低',
      'confidence.medium': '中',
      'confidence.high': '高',
      'view.decision': '决策',
      'view.call': '判断',
      'view.crux': '关键点',
      'view.change': '最可能改变判断的',
      'view.against': '反方',
      'view.gaps': '还不知道的',
      'view.instrument': '这个 run 是怎么做出来的',
      'view.ask': '你的决定',
      'view.evidence': '证据',
      'view.answerInComposer': '在对话里回答；这里不回答问题',
      'view.recorded': '已记录',
      'view.none': '无',
      'view.recommended': '推荐',
      'view.owner': '负责人',
      'view.clock': '时点',
      'view.reversibility': '可逆性',
      'view.review': '复查',
      'view.trigger': '重开条件',
      'view.condition': '条件',
      'view.source': '来源',
    };

    var EN = {
      'tab.title': 'BizSim',
      'tab.guide': 'BizSim Cockpit',
      'brief.title': 'Decision brief',
      'brief.noWorkspace': 'No workspace',
      'brief.loading': 'Reading the case…',
      'brief.error': 'The case is not available yet',
      'brief.degraded': 'Some files failed to read; this is a degraded view',
      'brief.legacy': 'This case predates the decision brief; FINAL is available',
      'brief.notReady': 'The brief is not ready',
      'brief.missing': 'Missing',
      'brief.call': 'The call',
      'brief.crux': 'The crux',
      'brief.ask': 'Your decision',
      'brief.final': 'FINAL',
      'brief.updated': 'As of',
      'brief.recommended': 'Recommended',
      'brief.answer': 'Answer in the composer; this surface is read-only',
      'level.quick': 'Quick review',
      'level.stress': 'Stress test',
      'level.decision': 'Decision review',
      'readiness.ready': 'Complete',
      'readiness.ready_with_gaps': 'Owned gaps',
      'readiness.not_ready': 'Not ready',
      'readiness.legacy': 'Legacy',
      'recommendation.go': 'Go',
      'recommendation.conditional_go': 'Conditional go',
      'recommendation.no_go': 'No-go',
      'recommendation.insufficient_evidence': 'Insufficient evidence',
      'confidence.low': 'Low',
      'confidence.medium': 'Medium',
      'confidence.high': 'High',
      'view.decision': 'Decision',
      'view.call': 'The call',
      'view.crux': 'The crux',
      'view.change': 'What would change the answer',
      'view.against': 'The case against',
      'view.gaps': "What we don't know",
      'view.instrument': 'How this run was made',
      'view.ask': 'Your call',
      'view.evidence': 'Evidence',
      'view.answerInComposer': 'Answer in the composer; this surface does not answer',
      'view.recorded': 'Recorded',
      'view.none': 'none',
      'view.recommended': 'Recommended',
      'view.owner': 'Owner',
      'view.clock': 'Clock',
      'view.reversibility': 'Reversibility',
      'view.review': 'Review',
      'view.trigger': 'Reopen trigger',
      'view.condition': 'Condition',
      'view.source': 'Source',
    };

    var TOKENS = {
      text: { color: 'var(--dsw-alias-fg)' },
      muted: { opacity: 0.65 },
      border: { border: '1px solid var(--dsw-alias-border-l2)' },
      accent: { color: 'var(--dsw-alias-brand-primary)' },
      error: { color: 'var(--dsw-alias-label-error)' },
      card: {
        border: '1px solid var(--dsw-alias-border-l2)',
        borderRadius: 10,
        padding: '10px 12px',
        marginBottom: 10,
        background: 'var(--dsw-alias-bg-layer-1)',
      },
    };

    function text(value, fallback) {
      return value === null || value === undefined || value === '' ? fallback : String(value);
    }

    function tr(t, key, fallback) {
      var value = t ? t(key) : null;
      return value && value !== key ? value : text(fallback, key);
    }

    // One store per run path. Both surfaces subscribe; one fetch feeds both.
    var store = {};
    function entry(key) {
      if (!store[key]) {
        store[key] = { data: null, error: null, loading: true, listeners: [], timer: null, started: false };
      }
      return store[key];
    }
    function snapshot(current) {
      return { loading: current.loading, data: current.data, error: current.error };
    }
    function notify(current) {
      var next = snapshot(current);
      for (var i = 0; i < current.listeners.length; i += 1) current.listeners[i](next);
    }
    function schedule(key) {
      var current = entry(key);
      if (current.timer) clearTimeout(current.timer);
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      current.timer = setTimeout(function () { load(key); }, POLL_MS);
    }
    function pause(key) {
      var current = entry(key);
      if (current.timer) clearTimeout(current.timer);
      current.timer = null;
    }
    function load(key) {
      var current = entry(key);
      if (current.loading && !current.data) notify(current);
      if (typeof fetch !== 'function') {
        current.loading = false;
        current.error = 'fetch unavailable';
        notify(current);
        return;
      }
      fetch('/bizsim/projection?run=' + encodeURIComponent(key), { cache: 'no-store' })
        .then(function (response) {
          if (!response.ok) throw new Error('projection HTTP ' + response.status);
          return response.json();
        })
        .then(function (data) {
          current.data = data;
          current.error = null;
          current.loading = false;
          notify(current);
          schedule(key);
        })
        .catch(function (error) {
          current.error = error.message;
          current.loading = false;
          notify(current);
          schedule(key);
        });
    }
    function subscribe(key, listener) {
      var current = entry(key);
      current.listeners.push(listener);
      if (!current.started) {
        current.started = true;
        load(key);
      } else {
        listener(snapshot(current));
      }
      return function () {
        current.listeners = current.listeners.filter(function (item) { return item !== listener; });
        if (current.listeners.length === 0) {
          current.started = false;
          pause(key);
        }
      };
    }
    function useProjection(cwd) {
      var state = React.useState({ loading: Boolean(cwd), data: null, error: null });
      var view = state[0];
      var setView = state[1];
      React.useEffect(function () {
        if (!cwd) {
          setView({ loading: false, data: null, error: 'no-workspace' });
          return undefined;
        }
        var unsubscribe = subscribe(cwd, function (next) { setView(next); });
        var focus = function () { load(cwd); };
        var visibility = function () {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') pause(cwd);
          else load(cwd);
        };
        if (typeof window !== 'undefined') window.addEventListener('focus', focus);
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visibility);
        return function () {
          unsubscribe();
          if (typeof window !== 'undefined') window.removeEventListener('focus', focus);
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibility);
        };
      }, [cwd]);
      return view;
    }

    function Card(props) {
      return React.createElement('div', { style: TOKENS.card }, props.children);
    }
    function Row(props) {
      return React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', gap: 12, padding: '2px 0', fontSize: 12 } },
        React.createElement('span', { style: TOKENS.muted }, props.label),
        React.createElement('strong', { style: { textAlign: 'right' } }, text(props.value, '—')),
      );
    }
    function Paragraph(props) {
      return React.createElement('p', { style: { margin: '4px 0 0', fontSize: 12, lineHeight: 1.5 } }, props.children);
    }
    function FinalLink(props) {
      return React.createElement(
        'a',
        { href: '/bizsim/final?run=' + encodeURIComponent(props.cwd), target: '_blank', rel: 'noreferrer', style: Object.assign({}, TOKENS.accent, { fontSize: 12 }) },
        props.label,
      );
    }
    function StateBox(props) {
      return React.createElement(
        'div',
        { style: Object.assign({}, TOKENS.card, props.error ? TOKENS.error : TOKENS.muted, { fontSize: 12, lineHeight: 1.5 }) },
        props.children,
      );
    }

    function BizSimMark(props) {
      var size = props && props.size ? props.size : 24;
      return React.createElement(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          xmlns: 'http://www.w3.org/2000/svg',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        React.createElement('circle', { cx: 12, cy: 12, r: 8.5, stroke: 'currentColor', strokeWidth: 1.6, opacity: 0.9 }),
        React.createElement('path', { d: 'M15.6 8.4 13.2 13.2 8.4 15.6 10.8 10.8Z', fill: 'currentColor' }),
        React.createElement('circle', { cx: 12, cy: 12, r: 1.1, fill: 'currentColor' }),
      );
    }
    function BizSimName() {
      return React.createElement('span', { style: { fontWeight: 600, letterSpacing: '0.01em' } }, 'BizSim');
    }

    function Brief(props) {
      var t = props.t;
      var cwd = props.useSessions
        ? props.useSessions(function (state) {
          var session = state && state.byId ? state.byId[props.sessionId] : undefined;
          return session ? session.cwd : undefined;
        })
        : undefined;
      var view = useProjection(cwd);
      if (!cwd) return React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
      if (view.loading && !view.data) return React.createElement(StateBox, null, tr(t, 'brief.loading'));
      if (!view.data) return React.createElement(StateBox, { error: true }, tr(t, 'brief.error') + (view.error ? ': ' + view.error : ''));
      var p = view.data;
      var degraded = p.errors && p.errors.length > 0;
      if (p.legacy) {
        return React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.legacy')),
          React.createElement(FinalLink, { cwd: cwd, label: tr(t, 'brief.final') }));
      }
      if (p.readiness.state === 'not_ready') {
        var missing = (p.missing || []).map(function (item) { return item.field; }).join(', ');
        return React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.notReady') + (missing ? ': ' + tr(t, 'brief.missing') + ' ' + missing : '')),
          React.createElement(FinalLink, { cwd: cwd, label: tr(t, 'brief.final') }));
      }
      var call = p.brief && p.brief.call ? p.brief.call : {};
      var crux = p.brief && p.brief.crux && p.brief.crux[0] ? p.brief.crux[0] : null;
      var ask = p.brief && p.brief.ask ? p.brief.ask : {};
      return React.createElement('div', { style: { fontSize: 13, lineHeight: 1.45 } },
        React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' } },
          React.createElement('strong', null, tr(t, 'brief.title')),
          React.createElement('span', { style: TOKENS.muted }, tr(t, 'level.' + p.process.level, p.process.level))),
        React.createElement('div', { style: Object.assign({}, TOKENS.muted, { fontSize: 11, marginBottom: 8 }) },
          tr(t, 'brief.updated') + ' ' + text(p.run.as_of, '—')),
        degraded ? React.createElement('div', { style: Object.assign({}, TOKENS.error, { fontSize: 11, marginBottom: 6 }) }, tr(t, 'brief.degraded')) : null,
        React.createElement(Card, null,
          React.createElement('div', { style: TOKENS.muted }, tr(t, 'brief.call')),
          React.createElement('div', { style: { fontSize: 15, fontWeight: 600, margin: '2px 0 4px' } },
            tr(t, 'recommendation.' + call.recommendation, call.recommendation) + ' · ' + tr(t, 'confidence.' + call.confidence, call.confidence)),
          React.createElement(Paragraph, null, text(call.confidence_reason, '')),
          React.createElement(Paragraph, { style: TOKENS.muted }, tr(t, 'view.owner') + ': ' + text(call.owner, '—') + ' · ' + tr(t, 'view.clock') + ': ' + text(call.clock, '—'))),
        crux ? React.createElement(Card, null,
          React.createElement('div', { style: TOKENS.muted }, tr(t, 'brief.crux')),
          React.createElement(Paragraph, null, text(crux.claim, '')),
          React.createElement(Paragraph, { style: TOKENS.muted }, text(crux.why, ''))) : null,
        React.createElement(Card, null,
          React.createElement('div', { style: TOKENS.muted }, tr(t, 'brief.ask')),
          React.createElement(Paragraph, null, text(ask.question, '')),
          React.createElement(Paragraph, { style: TOKENS.muted },
            (ask.options || []).length + ' · ' + tr(t, 'brief.recommended') + ': ' + text(ask.recommended, tr(t, 'view.none'))),
          React.createElement('div', { style: Object.assign({}, TOKENS.muted, { fontSize: 11 }) }, tr(t, 'brief.answer'))),
        React.createElement(FinalLink, { cwd: cwd, label: tr(t, 'brief.final') }),
      );
    }

    function DecisionView(props) {
      var t = props.t || function (key) { return key; };
      var cwd = props.cwd;
      var view = useProjection(cwd);
      if (!cwd) return React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
      if (view.loading && !view.data) return React.createElement(StateBox, null, tr(t, 'brief.loading'));
      if (!view.data) return React.createElement(StateBox, { error: true }, tr(t, 'brief.error') + (view.error ? ': ' + view.error : ''));
      var p = view.data;
      if (p.legacy) {
        return React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.legacy')),
          React.createElement(FinalLink, { cwd: cwd, label: tr(t, 'brief.final') }));
      }
      if (p.readiness.state === 'not_ready') {
        var missing = (p.missing || []).map(function (item) { return item.field; }).join(', ');
        return React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.notReady') + (missing ? ': ' + tr(t, 'brief.missing') + ' ' + missing : '')),
          React.createElement(FinalLink, { cwd: cwd, label: tr(t, 'brief.final') }));
      }
      var b = p.brief || {};
      var call = b.call || {};
      var section = function (title, children, key) {
        return React.createElement(Card, { key: key },
          React.createElement('div', { style: Object.assign({}, TOKENS.muted, { marginBottom: 4 }) }, title),
          children);
      };
      var rows = function (items, key) {
        if (!items || items.length === 0) return React.createElement(Paragraph, { style: TOKENS.muted }, tr(t, 'view.none'));
        return React.createElement('div', null, items.map(function (item, index) {
          return React.createElement(Paragraph, { key: key + '-' + index }, item);
        }));
      };
      var changeRows = (b.change || []).map(function (item, index) {
        return React.createElement('tr', { key: 'change-' + index },
          React.createElement('td', null, text(item.variable, '')),
          React.createElement('td', null, text(item.current, '')),
          React.createElement('td', null, text(item.threshold, tr(t, 'view.none'))),
          React.createElement('td', null, text(item.effect, '') + ' ' + text(item.unit, '') + ' / ' + text(item.period, '')),
          React.createElement('td', null, text(item.source, text(item.reason, ''))));
      });
      return React.createElement('div', { style: { fontSize: 13, lineHeight: 1.45, padding: '4px 2px' } },
        React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 8 } },
          React.createElement('strong', null, tr(t, 'view.decision') + ' · ' + text(p.run.id, '')),
          React.createElement('span', { style: TOKENS.muted }, tr(t, 'brief.updated') + ' ' + text(p.run.as_of, '—'))),
        p.errors && p.errors.length ? React.createElement('div', { style: Object.assign({}, TOKENS.error, { fontSize: 11, margin: '4px 0' }) }, tr(t, 'brief.degraded')) : null,
        section(tr(t, 'view.call'),
          React.createElement('div', null,
            React.createElement('div', { style: { fontSize: 15, fontWeight: 600 } },
              tr(t, 'recommendation.' + call.recommendation, call.recommendation) + ' · ' + tr(t, 'confidence.' + call.confidence, call.confidence)),
            React.createElement(Paragraph, null, text(call.confidence_reason, '')),
            React.createElement(Row, { label: tr(t, 'view.owner'), value: call.owner }),
            React.createElement(Row, { label: tr(t, 'view.clock'), value: call.clock }),
            React.createElement(Row, { label: tr(t, 'view.reversibility'), value: call.reversibility }),
            React.createElement(Row, { label: tr(t, 'view.review'), value: call.review_date }),
            call.trigger ? React.createElement(Row, { label: tr(t, 'view.trigger'), value: call.trigger }) : null), 'call'),
        section(tr(t, 'view.crux'), rows((b.crux || []).map(function (item) {
          return text(item.claim, '') + ' — ' + text(item.why, '') + ' (' + (item.refs || []).join(', ') + ')';
        }), 'crux'), 'crux'),
        section(tr(t, 'view.change'),
          React.createElement('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 12 } },
            React.createElement('thead', null, React.createElement('tr', null,
              React.createElement('th', { style: { textAlign: 'left' } }, 'variable'),
              React.createElement('th', { style: { textAlign: 'left' } }, 'current'),
              React.createElement('th', { style: { textAlign: 'left' } }, 'threshold'),
              React.createElement('th', { style: { textAlign: 'left' } }, 'effect'),
              React.createElement('th', { style: { textAlign: 'left' } }, tr(t, 'view.source')))),
            React.createElement('tbody', null, changeRows)), 'change'),
        section(tr(t, 'view.against'), rows([]
          .concat((b.against && b.against.dissent ? b.against.dissent : []).map(function (item) {
            return 'dissent ' + text(item.lens, '') + ': ' + text(item.claim, '') + ' — resolve: ' + text(item.what_would_resolve, text(item.resolved_by, tr(t, 'view.none')));
          }))
          .concat((b.against && b.against.red_team ? b.against.red_team : []).map(function (item) {
            return 'red team: ' + text(item.failure_mode, '') + ' — kill: ' + text(item.kill_criterion, '');
          })), 'against'), 'against'),
        section(tr(t, 'view.gaps'), rows((b.gaps || []).map(function (item) {
          return text(item.gap, '') + (item.critical ? ' (critical)' : '') + ' — ' + text(item.owner, '') + ' / ' + text(item.route, '') + ' / ' + text(item.due, '');
        }), 'gaps'), 'gaps'),
        section(tr(t, 'view.instrument'),
          React.createElement('div', null,
            rows((p.process.steps || []).map(function (step) { return step.id + ': ' + step.state; }), 'step'),
            React.createElement(Paragraph, { style: TOKENS.muted }, text(b.instrument && b.instrument.not_done, ''))), 'instrument'),
        section(tr(t, 'view.ask'),
          React.createElement('div', null,
            React.createElement(Paragraph, null, text(b.ask && b.ask.question, '')),
            rows((b.ask && b.ask.options ? b.ask.options : []).map(function (item) {
              return text(item.label, '') + ' — ' + text(item.consequence, '') + ' (' + text(item.protocol_option, '') + ')';
            }), 'option'),
            React.createElement(Row, { label: tr(t, 'view.recommended'), value: b.ask && b.ask.recommended }),
            React.createElement(Row, { label: tr(t, 'view.recorded'), value: p.ask.recorded ? p.ask.recorded.option : tr(t, 'view.none') }),
            React.createElement(Paragraph, { style: TOKENS.muted }, tr(t, 'view.answerInComposer'))), 'ask'),
        section(tr(t, 'view.evidence'),
          React.createElement('div', null,
            React.createElement(Row, { label: tr(t, 'view.source'), value: (p.provenance.sources || []).join(', ') }),
            React.createElement(Row, { label: 'D-ID', value: p.audit.dids }),
            React.createElement(Row, { label: 'DEC', value: p.audit.decisions }),
            React.createElement(FinalLink, { cwd: cwd, label: tr(t, 'brief.final') })), 'evidence'),
      );
    }

    function apply(ctx) {
      var t = ctx.locale.bind(NS);
      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: ZH, en: EN });
      }, 'bizsim: locale');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.brand.mark', function () {
          return ctx.slots.register({ name: 'sidebar.brand.mark' }, BizSimMark);
        });
      }, 'bizsim: brand mark');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.brand.name', function () {
          return ctx.slots.register({ name: 'sidebar.brand.name' }, BizSimName);
        });
      }, 'bizsim: brand name');
      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: ID,
          kind: KIND,
          title: function () { return 'BizSim'; },
          guide: [{
            id: ID,
            order: 40,
            title: function () { return 'BizSim Cockpit'; },
            description: function () { return t('brief.title'); },
          }],
        });
      }, 'bizsim-cockpit: tab type');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID }, function (props) {
            return React.createElement(Brief, Object.assign({}, props, { t: t }));
          });
        });
      }, 'bizsim-cockpit: tab body');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab.title', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: ID }, function () { return 'BizSim'; });
        });
      }, 'bizsim-cockpit: tab title');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.view', function () {
          return ctx.slots.register({
            name: 'conversation.view',
            id: VIEW_ID,
            order: 20,
            locale: NS,
            label: function () { return t('view.decision'); },
            inject: function (sessionId) {
              var list = ctx.sessions && ctx.sessions.list && ctx.sessions.list.getSnapshot
                ? ctx.sessions.list.getSnapshot()
                : null;
              var summary = list && list.byId ? list.byId[sessionId] : null;
              return { cwd: summary ? summary.cwd : undefined, t: t };
            },
          }, DecisionView);
        });
      }, 'bizsim: decision view');
    }

    exports.apply = apply;
    exports.inject = ['slots', 'sessions', 'sidebarRightTabs', 'locale'];
    return module.exports;
  },
});
