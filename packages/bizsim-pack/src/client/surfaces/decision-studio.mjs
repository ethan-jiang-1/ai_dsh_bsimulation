// Client module: surfaces/decision-studio.js.

import { React } from '../react.mjs';
import { DshButton, DshHoverCardGroup, DshMarkdown, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
import { caseQuestion } from '../cases.mjs';
import { RunSetState, localeOf, nextStepLabel, relativeTime, toneForRecommendation } from '../helpers.mjs';
import { deriveCaseViewModel } from '../view-model.mjs';
import { AskOptions, EvidenceFooter, FinalLink, Meter, Paragraph, Section, Skeleton, StateBox, Tag } from '../primitives.mjs';
import { cwdKey, retainDecisionView, useProjection } from '../store.mjs';
import { useStudio } from '../studio-store.mjs';
import { buildWhatIfDraft, evaluateWhatIf, extractWhatIfDrivers, formatWhatIfMetricLabel } from '../what-if-calc.mjs';
import { reliabilityText, reversibilityLabel, text, tr } from '../style.mjs';
import { briefNotReady } from './brief.mjs';
import { BasisRefChip, EvidenceCoverageBar, PanelSpectrumMatrix, SensitivityTornado } from './charts.mjs';

function objectRows(value) {
  return Array.isArray(value) ? value.filter(function (item) { return item && typeof item === 'object'; }) : [];
}

function indexById(items) {
  var map = {};
  (items || []).forEach(function (item) {
    if (item && item.id) map[item.id] = item;
  });
  return map;
}

export function WhatIfLab(props) {
  var t = props.t;
  var studio = props.studio;
  var drivers = extractWhatIfDrivers(studio);
  var hasState = typeof React.useState === 'function';
  var state = hasState ? React.useState({}) : [{}, function () {}];
  var overrides = state[0];
  var setOverrides = state[1];
  var runPathRef = typeof React.useRef === 'function' ? React.useRef(props.runPath) : { current: props.runPath };
  if (typeof React.useEffect === 'function') {
    React.useEffect(function () {
      if (runPathRef.current !== props.runPath) {
        runPathRef.current = props.runPath;
        setOverrides({});
      }
    }, [props.runPath]);
  }
  if (drivers.length === 0) return null;
  var results = evaluateWhatIf(studio, overrides);
  var canDraft = Boolean(props.inputActions && typeof props.inputActions.setDraft === 'function');
  return React.createElement('section', { className: 'bsim-card bsim-whatif-lab' },
    React.createElement('div', { className: 'bsim-card-head' },
      React.createElement('div', { className: 'bsim-card-title' },
        tr(t, 'studio.whatIfTitle'),
        React.createElement(Tag, { tone: 'info' }, tr(t, 'studio.whatIfReadOnly'))),
      React.createElement('div', { className: 'bsim-studio-actions' },
        React.createElement(DshButton, {
          type: 'button',
          variant: 'ghost',
          size: 'sm',
          onClick: function () { setOverrides({}); },
        }, tr(t, 'studio.whatIfReset')),
        canDraft ? React.createElement(DshButton, {
          type: 'button',
          variant: 'primary',
          size: 'sm',
          onClick: function () {
            props.inputActions.setDraft(buildWhatIfDraft(t, drivers, overrides, results));
            if (typeof props.openView === 'function') props.openView('chat', '');
          },
        }, tr(t, 'studio.whatIfAsk')) : null)),
    React.createElement('div', { className: 'bsim-whatif-kpis' }, results.map(function (r) {
      var deltaStr = r.delta === 0 ? '±0' : (r.delta > 0 ? '+' + r.delta : String(r.delta));
      var auditTip = r.metric_id + ' (' + r.formula_ref + ')';
      return React.createElement('div', { key: r.metric_id, className: 'bsim-kpi-box' },
        React.createElement('div', { className: 'bsim-kpi-label', title: auditTip }, formatWhatIfMetricLabel(t, r)),
        React.createElement('div', { className: 'bsim-kpi-num' }, String(r.currentValue) + (r.unit ? ' ' + r.unit : '')),
        React.createElement('div', { className: 'bsim-kpi-delta' }, deltaStr + ' ' + tr(t, 'studio.vsBase')));
    })),
    React.createElement('div', { className: 'bsim-slider-grid' }, drivers.map(function (d) {
      var current = d.id in overrides ? overrides[d.id] : d.base;
      var sliderId = 'bsim-whatif-' + String(d.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      return React.createElement('div', { key: d.id, className: 'bsim-slider-item' },
        React.createElement('div', { className: 'bsim-slider-head' },
          React.createElement('span', { className: 'bsim-slider-label-wrap' },
            React.createElement('label', { htmlFor: sliderId }, d.label),
            ' ',
            React.createElement(BasisRefChip, {
              t: t, refId: d.id, basisMap: props.basisMap, sourceMap: props.sourceMap,
              sessionId: props.sessionId, runPath: props.runPath, openDocument: props.openDocument,
            })),
          React.createElement('strong', null, String(current) + (d.unit ? ' ' + d.unit : ''))),
        React.createElement('input', {
          id: sliderId,
          'aria-label': d.label,
          type: 'range',
          'data-driver': d.id,
          min: String(d.min),
          max: String(d.max),
          step: String(d.step),
          value: String(current),
          onChange: function (event) {
            var nextVal = Number(event && event.target ? event.target.value : current);
            if (!Number.isFinite(nextVal)) return;
            setOverrides(function (prev) {
              var next = Object.assign({}, prev);
              next[d.id] = nextVal;
              return next;
            });
          },
        }));
    })));
}

function ScenariosCard(props) {
  var t = props.t;
  var scenarios = Array.isArray(props.scenarios) ? props.scenarios : [];
  if (scenarios.length === 0) return null;
  var openScenarios = typeof props.openDocument === 'function' && props.runPath
    ? function () { props.openDocument(props.sessionId, props.runPath, 'scenarios/SCENARIOS.md'); }
    : undefined;
  return React.createElement('section', { className: 'bsim-card bsim-card--plain' },
    React.createElement('div', { className: 'bsim-card-head' },
      React.createElement('div', { className: 'bsim-card-title' }, tr(t, 'studio.scenariosTitle')),
      openScenarios ? React.createElement(DshButton, { type: 'button', variant: 'ghost', size: 'sm', title: 'scenarios/SCENARIOS.md', onClick: openScenarios }, tr(t, 'doc.scenarios')) : null),
    React.createElement('div', { className: 'bsim-table-wrap' },
      React.createElement('table', { className: 'bsim-table' },
        React.createElement('thead', null, React.createElement('tr', null,
          React.createElement('th', null, tr(t, 'studio.scenarioCol')),
          React.createElement('th', null, tr(t, 'studio.outputCol')),
          React.createElement('th', null, tr(t, 'view.trigger')),
          React.createElement('th', null, tr(t, 'view.owner')))),
        React.createElement('tbody', null, scenarios.map(function (row, idx) {
          return React.createElement('tr', { key: 'sc-' + idx },
            React.createElement('td', null, React.createElement('strong', null, text(row.scenario, ''))),
            React.createElement('td', null, text(row.outputs, text(row.delta, '—'))),
            React.createElement('td', null, text(row.trigger, '—')),
            React.createElement('td', null, text(row.human_owner, '—')));
        })))));
}

export function decisionDocument(props) {
  var t = props.t;
  var p = props.p || {};
  var studio = props.studio || {};
  var cwd = props.cwd;
  var b = p.brief || {};
  var call = b.call || {};
  var vm = deriveCaseViewModel({
    projection: p,
    allowImplicitReadiness: true,
    studioDetail: studio,
    studioError: props.studioError,
    readonly: props.readonly,
    onResumePendingCase: props.onResumePendingCase,
  });
  var ask = vm.ask;
  var recommendation = vm.recommendation ? tr(t, 'recommendation.' + vm.recommendation, vm.recommendation) : null;
  var confidence = vm.confidence ? tr(t, 'confidence.' + vm.confidence, vm.confidence) : null;
  var runPath = vm.runPath;
  var asOf = p.run ? p.run.as_of : null;
  var asOfText = relativeTime(asOf, props.locale || 'zh') || text(asOf, '—');
  var basisMap = indexById(studio.basis && studio.basis.items);
  var sourceMap = indexById(studio.sources);
  var drivers = extractWhatIfDrivers(studio);
  var hasWhatIf = drivers.length > 0;
  var covData = (studio.basis && studio.basis.counts && studio.basis.counts.total > 0)
    ? studio.basis.counts
    : (p.reliability && p.reliability.evidence);
  var heroTone = call.recommendation ? ' bsim-studio-hero--' + String(call.recommendation).replace(/[^a-z_]/gi, '') : '';
  var criteriaText = Array.isArray(studio.criteria) && studio.criteria.length
    ? studio.criteria.slice(0, 2).map(function (c) { return c.label || c.id; }).filter(Boolean).join(' · ')
    : tr(t, 'view.none');
  var dissentItems = objectRows(b.against && b.against.dissent).map(function (item) {
    return tr(t, 'brief.againstDissent') + ' ' + text(item.lens, '') + ': ' + text(item.claim, '') + ' — ' + tr(t, 'view.resolve', 'resolve') + ': ' + text(item.what_would_resolve, text(item.resolved_by, tr(t, 'view.none')));
  });
  var redTeamItems = objectRows(b.against && b.against.red_team).map(function (item) {
    return tr(t, 'brief.againstRedTeam') + ': ' + text(item.failure_mode, '') + ' — ' + tr(t, 'view.kill', 'kill') + ': ' + text(item.kill_criterion, '');
  });
  var againstItems = dissentItems.concat(redTeamItems);
  var canChat = !props.readonly && typeof props.openView === 'function';
  var resumeHitl = vm.pendingHitl
    ? { type: vm.pendingHitl.type, question: vm.pendingHitl.question || (ask && ask.question) || '' }
    : null;

  return React.createElement(DshHoverCardGroup, { className: 'bsim-studio' },
    vm.degraded ? React.createElement('div', { className: 'bsim-state bsim-state--error' }, tr(t, 'brief.degraded')) : null,
    vm.errors.studioLoad ? React.createElement('div', { className: 'bsim-state bsim-state--error' }, tr(t, 'studio.loadError')) : null,
    vm.errors.studio.length ? React.createElement('div', { className: 'bsim-state bsim-state--error' }, tr(t, 'studio.partialError') + vm.errors.studio.join('; ')) : null,
    React.createElement('div', { className: 'bsim-studio-topbar' },
      React.createElement('div', { className: 'bsim-studio-titlewrap' },
        React.createElement('strong', { title: text(p.run && p.run.id, '') || undefined },
          tr(t, 'view.decision') + ' · ' + (p.run ? caseQuestion(t, p.run.question) : '')),
        React.createElement('time', { className: 'bsim-note', dateTime: asOf || undefined, title: asOf || undefined, style: { margin: 0 } }, tr(t, 'brief.updated') + ' ' + asOfText)),
      React.createElement('div', { className: 'bsim-studio-actions' },
        React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: vm.finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }),
        canChat ? React.createElement(DshButton, {
          type: 'button',
          variant: 'primary',
          size: 'sm',
          onClick: function () { props.openView('chat', ''); },
        }, tr(t, 'studio.backToChat')) : null,
        vm.canResumeInChat
          ? React.createElement(DshButton, {
            type: 'button',
            variant: 'primary',
            size: 'sm',
            onClick: function () { props.onResumePendingCase(runPath, resumeHitl); },
          }, tr(t, 'viewer.resumePendingInChat'))
          : null)),
    React.createElement('section', { className: 'bsim-studio-hero' + heroTone },
      React.createElement('div', null,
        React.createElement('div', { className: 'bsim-hero-meta' },
          recommendation ? React.createElement(Tag, { tone: toneForRecommendation(call.recommendation) }, recommendation) : null,
          confidence ? React.createElement('span', { className: 'bsim-hero-confidence' }, confidence, React.createElement(Meter, { level: call.confidence, label: confidence })) : null),
        hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText)
          ? React.createElement(DshMarkdown, { className: 'bsim-studio-headline', text: text(call.confidence_reason, ''), t: t })
          : React.createElement('p', { className: 'bsim-studio-headline' }, text(call.confidence_reason, '')),
        call.trigger ? React.createElement('p', { className: 'bsim-note', style: { marginTop: 6 } }, React.createElement('strong', null, tr(t, 'view.trigger') + ': '), call.trigger) : null),
      React.createElement('div', { className: 'bsim-studio-meta-grid' },
        React.createElement('div', { className: 'bsim-meta-tile' },
          React.createElement('div', { className: 'bsim-meta-k' }, tr(t, 'view.owner')),
          React.createElement('div', { className: 'bsim-meta-v' }, text(call.owner, '—'))),
        React.createElement('div', { className: 'bsim-meta-tile' },
          React.createElement('div', { className: 'bsim-meta-k' }, tr(t, 'view.clock')),
          React.createElement('div', { className: 'bsim-meta-v' }, text(call.clock, '—'))),
        React.createElement('div', { className: 'bsim-meta-tile' },
          React.createElement('div', { className: 'bsim-meta-k' }, tr(t, 'view.reversibility') + ' · ' + tr(t, 'view.review')),
          React.createElement('div', { className: 'bsim-meta-v' }, [call.reversibility ? reversibilityLabel(t, call.reversibility) : null, call.review_date].filter(Boolean).join(' · ') || '—')),
        React.createElement('div', { className: 'bsim-meta-tile' },
          React.createElement('div', { className: 'bsim-meta-k' }, tr(t, 'studio.criteriaTitle')),
          React.createElement('div', { className: 'bsim-meta-v' }, criteriaText)),
        React.createElement('div', { className: 'bsim-meta-tile bsim-meta-tile--full' },
          React.createElement('div', { className: 'bsim-meta-k' }, tr(t, 'process.reliability') + ': ' + reliabilityText(t, p.reliability)),
          React.createElement(EvidenceCoverageBar, { t: t, evidence: covData })))),
    React.createElement('div', { className: hasWhatIf ? 'bsim-studio-grid-2' : undefined },
      React.createElement('section', { className: 'bsim-card' },
        React.createElement('div', { className: 'bsim-card-head' },
          React.createElement('div', { className: 'bsim-card-title' }, tr(t, 'view.change'))),
        React.createElement(SensitivityTornado, {
          t: t, change: b.change, basisMap: basisMap, sourceMap: sourceMap,
          sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument,
        })),
      hasWhatIf ? React.createElement(WhatIfLab, {
        key: runPath || 'whatif',
        t: t, studio: studio, basisMap: basisMap, sourceMap: sourceMap,
        sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument,
        inputActions: props.inputActions, openView: props.openView,
      }) : null),
    React.createElement(PanelSpectrumMatrix, { t: t, verdicts: studio.verdicts }),
    React.createElement('div', { className: studio.scenarios && studio.scenarios.length ? 'bsim-studio-grid-2' : undefined },
      React.createElement(ScenariosCard, { t: t, scenarios: studio.scenarios, sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument }),
      React.createElement('section', { className: 'bsim-card bsim-card--plain' },
        React.createElement(Section, { title: tr(t, 'view.gaps') },
          (b.gaps || []).length
            ? (b.gaps || []).map(function (item, idx) {
              return React.createElement(Paragraph, { key: 'gap-' + idx },
                text(item.gap, '') + (item.critical ? ' (' + tr(t, 'process.critical', 'critical') + ')' : '') + ' — ' + text(item.owner, '') + ' / ' + text(item.route, '') + ' / ' + text(item.due, ''));
            })
            : React.createElement(Paragraph, { muted: true }, tr(t, 'view.none'))),
        React.createElement(Section, { title: tr(t, 'view.instrument') },
          React.createElement(Paragraph, { muted: true }, text(b.instrument && b.instrument.not_done, tr(t, 'view.none')))))),
    React.createElement('div', { className: 'bsim-studio-grid-2' },
      React.createElement('section', { className: 'bsim-card bsim-card--plain' },
        React.createElement('div', { className: 'bsim-card-title', style: { marginBottom: 8 } }, tr(t, 'view.crux')),
        (b.crux || []).length
          ? (b.crux || []).map(function (item, idx) {
            return React.createElement('div', { key: 'crux-' + idx, className: 'bsim-crux' },
              React.createElement('span', { className: 'bsim-crux-claim' }, text(item.claim, '') + ' — ' + text(item.why, '') + ' '),
              (item.refs || []).map(function (refId) {
                return React.createElement(BasisRefChip, {
                  key: refId, t: t, refId: refId, basisMap: basisMap, sourceMap: sourceMap,
                  sessionId: props.sessionId, runPath: runPath, openDocument: props.openDocument,
                });
              }));
          })
          : React.createElement(Paragraph, { muted: true }, tr(t, 'view.none'))),
      React.createElement('section', { className: 'bsim-card bsim-card--plain' },
        React.createElement('div', { className: 'bsim-card-title', style: { marginBottom: 8 } }, tr(t, 'view.against')),
        againstItems.length
          ? againstItems.map(function (line, idx) { return React.createElement(Paragraph, { key: 'ag-' + idx }, line); })
          : React.createElement(Paragraph, { muted: true }, tr(t, 'view.none')))),
    React.createElement('section', { className: 'bsim-card bsim-ask' },
      p.ask && p.ask.hitl && p.ask.hitl.type
        ? React.createElement('div', { className: 'bsim-hitl-cue' },
          React.createElement(Tag, { tone: 'warn' }, p.ask.hitl.type === 'blocked' ? tr(t, 'hitl.blocked') : tr(t, 'hitl.' + p.ask.hitl.type, p.ask.hitl.type)),
          p.ask.hitl.type !== 'blocked'
            ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'brief.hitlFocus'))
            : null)
        : null,
      React.createElement('div', { className: 'bsim-ask-banner' },
        React.createElement('div', { style: { flex: '1 1 320px' } },
          React.createElement('p', { className: 'bsim-ask-question' }, text(ask.question, '')),
          React.createElement(AskOptions, { t: t, ask: ask, expanded: true, footnote: props.readonly || ask.recorded ? null : tr(t, 'view.answerInComposer') }),
          React.createElement('p', { className: 'bsim-next' },
            React.createElement('strong', null, tr(t, 'brief.next') + ': '), nextStepLabel(t, p))),
        canChat ? React.createElement(DshButton, {
          type: 'button',
          variant: 'primary',
          size: 'sm',
          onClick: function () { props.openView('chat', ''); },
        }, tr(t, 'studio.backToChat')) : null,
        vm.canResumeInChat
          ? React.createElement(DshButton, {
            type: 'button',
            variant: 'primary',
            size: 'sm',
            onClick: function () { props.onResumePendingCase(runPath, resumeHitl); },
          }, tr(t, 'viewer.resumePendingInChat'))
          : null)),
    React.createElement('section', { className: 'bsim-card bsim-card--plain' },
      React.createElement(Section, { title: tr(t, 'view.evidence') },
        React.createElement('div', null,
          React.createElement('span', { className: 'bsim-note' }, tr(t, 'view.source') + ': ' + ((p.provenance && p.provenance.sources) || []).join(', ')),
          React.createElement('span', { className: 'bsim-note', style: { marginLeft: 12 }, title: 'D-ID' }, tr(t, 'view.settledJudgments') + ': ' + String(p.audit ? p.audit.dids : 0)),
          React.createElement('span', { className: 'bsim-note', style: { marginLeft: 12 }, title: 'DEC' }, tr(t, 'view.recordedDecisions') + ': ' + String(p.audit ? p.audit.decisions : 0)),
          EvidenceFooter({
            t: t, cwd: cwd, sessionId: props.sessionId, runPath: runPath,
            finalExists: false,
            openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
            steps: p.process && p.process.steps,
          })))));
}

export function DecisionView(props) {
  var t = props.t || function (key) { return key; };
  var cwd = props.cwd;
  var key = cwdKey(props, cwd);
  var view = useProjection(key);
  var studioView = useStudio(key);
  var sessionObj = props.useSessions
    ? props.useSessions(function (state) {
      return state && state.byId ? state.byId[props.sessionId] : undefined;
    })
    : undefined;
  React.useEffect(function () { return props.embedded ? undefined : retainDecisionView(props.sessionId); }, [props.embedded, props.sessionId]);
  var p = view.data;
  var vm = deriveCaseViewModel({
    view: view,
    session: props.session || sessionObj,
    cwd: cwd,
    missingWorkspace: !cwd && !props.sessionId,
    inputActions: props.inputActions,
    onResumePendingCase: props.onResumePendingCase,
  });
  var isBlankViewer = vm.capabilities.readonly;
  var body = null;
  var runPath = vm.runPath;
  if (vm.status === 'no-workspace') {
    body = React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
  } else if (vm.status === 'loading') {
    body = React.createElement(Skeleton, null);
  } else if (vm.status === 'run-set') {
    body = React.createElement(RunSetState, { t: t, workspace: vm.workspace, runSet: cwd });
  } else if (vm.status === 'no-case') {
    body = React.createElement(StateBox, null,
      React.createElement('div', null, tr(t, 'brief.noCase')),
      React.createElement('div', null, tr(t, 'brief.noCaseHint')));
  } else if (vm.status === 'error') {
    body = React.createElement(StateBox, { error: true }, tr(t, 'brief.error'));
  } else if (vm.status === 'legacy') {
    body = React.createElement(StateBox, null,
      React.createElement('div', null, tr(t, 'brief.legacy')),
      React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: vm.finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
  } else if (vm.status === 'not_ready') {
    body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, readonly: isBlankViewer, inputActions: isBlankViewer ? null : props.inputActions, openView: props.openView, onResumePendingCase: props.onResumePendingCase });
  } else {
    body = decisionDocument({
      t: t, p: p, studio: studioView.data, studioError: studioView.error, cwd: cwd, sessionId: props.sessionId,
      locale: localeOf(props), openDocument: props.openDocument, openResource: props.openResource,
      inputActions: isBlankViewer ? null : props.inputActions, openView: props.openView, readonly: isBlankViewer, onResumePendingCase: props.onResumePendingCase,
    });
  }
  return React.createElement('div', { className: 'bsim-view bsim-view--wide' }, body);
}
