// Client module: primitives.js.

import { React } from './react.mjs';
import { DshButton, DshDisclosureRow, DshTag } from './dsh-primitives.mjs';
import { ASK_LIMIT, BizSimMark, askOptions, localeOf, relativeTime } from './helpers.mjs';
import { SHELL } from './shell.mjs';
import { text, tr } from './style.mjs';

var EVIDENCE_DOCS = [
  { step: 'basis', key: 'doc.basis', rel: 'basis/BASIS.md' },
  { step: 'scenario', key: 'doc.scenarios', rel: 'scenarios/SCENARIOS.md' },
  { step: 'assessment', key: 'doc.assessment', rel: 'assessment/ASSESSMENT.md' },
  { step: 'panel', key: 'doc.panel', rel: 'panel/PANEL.md' },
];

export function Tag(props) {
      return React.createElement(DshTag, { tone: props.tone, className: props.className }, props.children);
    }
    export function Meter(props) {
      var level = props.level === 'high' ? 3 : (props.level === 'medium' ? 2 : (props.level === 'low' ? 1 : 0));
      var dots = [];
      for (var index = 1; index <= 3; index += 1) {
        dots.push(React.createElement('span', { key: index, className: 'bsim-meter-dot' + (index <= level ? ' bsim-meter-dot--on' : '') }));
      }
      return React.createElement('span', { className: 'bsim-meter', title: props.label || '', 'aria-label': props.label || '' }, dots);
    }
    export function Section(props) {
      return React.createElement('section', { className: 'bsim-section' + (props.className ? ' ' + props.className : '') },
        props.title ? React.createElement('div', { className: 'bsim-section-title' }, props.title) : null,
        props.children);
    }
    export function Row(props) {
      return React.createElement('div', { className: 'bsim-row' },
        React.createElement('span', { className: 'bsim-row-label' }, props.label),
        React.createElement('strong', { className: 'bsim-row-value' }, text(props.value, '—')));
    }
    export function Paragraph(props) {
      return React.createElement('p', { className: 'bsim-note' + (props.muted ? ' bsim-note--muted' : '') }, props.children);
    }
    export function FinalLink(props) {
      if (!props || props.finalExists !== true) return null;
      var handleClick = props.openDocument && props.sessionId && props.runPath
        ? function (event) {
          if (props.openDocument(props.sessionId, props.runPath, props.docPath || 'deliverables/FINAL.md')) {
            if (event && typeof event.preventDefault === 'function') event.preventDefault();
          }
        }
        : undefined;
      return React.createElement('a', {
        className: 'bsim-link',
        title: props.docPath || 'deliverables/FINAL.md',
        href: props.sessionId && !props.preferRunHref
          ? '/bizsim/final?session=' + encodeURIComponent(props.sessionId)
          : '/bizsim/final?run=' + encodeURIComponent(props.cwd),
        target: '_blank',
        rel: 'noreferrer',
        onClick: handleClick,
      }, props.label);
    }
    export function EvidenceFooter(props) {
      var steps = Array.isArray(props.steps) ? props.steps : [];
      var canOpen = Boolean(props.openDocument && props.sessionId && props.runPath);
      var docs = canOpen
        ? EVIDENCE_DOCS.filter(function (doc) {
          return steps.some(function (s) { return s && s.id === doc.step && s.state === 'ran'; });
        })
        : [];
      var finalExists = props.finalExists === true;
      if (!finalExists && !docs.length) return null;
      return React.createElement('div', { className: 'bsim-footer' },
        React.createElement('div', { className: 'bsim-footer-row' },
          React.createElement(FinalLink, {
            cwd: props.cwd,
            sessionId: props.sessionId,
            preferRunHref: props.preferRunHref,
            runPath: props.runPath,
            finalExists: finalExists,
            openDocument: props.openDocument,
            label: props.finalLabel,
          }),
          docs.length
            ? React.createElement('div', { className: 'bsim-doc-actions' }, docs.map(function (doc) {
              return React.createElement(DshButton, {
                key: doc.step,
                type: 'button',
                variant: 'ghost',
                size: 'sm',
                title: doc.rel,
                onClick: function () { props.openDocument(props.sessionId, props.runPath, doc.rel); },
              }, props.t ? tr(props.t, doc.key) : doc.key);
            }))
            : null));
    }
    export function StateBox(props) {
      return React.createElement('div', { className: 'bsim-state' + (props.error ? ' bsim-state--error' : '') }, props.children);
    }
    export function Skeleton() {
      return React.createElement('div', { className: 'bsim-skeleton', 'aria-hidden': 'true' },
        React.createElement('div', { className: 'bsim-skeleton-line', style: { width: '72%' } }),
        React.createElement('div', { className: 'bsim-skeleton-line', style: { width: '94%' } }),
        React.createElement('div', { className: 'bsim-skeleton-line', style: { width: '58%' } }));
    }
    export function SurfaceHeader(props) {
      var asOf = props.asOf ? relativeTime(props.asOf, localeOf(props)) : null;
      return React.createElement('div', { style: SHELL.headerRow },
        React.createElement('div', { className: 'bsim-header-id' },
          React.createElement(BizSimMark, { size: 16 }),
          React.createElement('strong', { className: 'bsim-header-title', style: SHELL.headerTitle }, props.title),
          props.level ? React.createElement('span', { className: 'bsim-header-level', title: props.levelTitle || undefined }, props.level) : null,
          props.readiness ? React.createElement(Tag, { tone: props.readiness.tone }, props.readiness.label) : null),
        React.createElement('div', { className: 'bsim-header-meta' },
          asOf ? React.createElement('time', { className: 'bsim-time', dateTime: props.asOf, title: props.asOf }, asOf) : null,
          props.actions || null));
    }
    export function chipNode(label) {
      return React.createElement('span', { className: 'bsim-chip' },
        React.createElement(BizSimMark, { size: 16 }),
        React.createElement('span', { className: 'bsim-chip-label' }, label));
    }
    export function AskOptions(props) {
      var t = props.t;
      var state = typeof React.useState === 'function' ? React.useState(!!props.expanded) : [!!props.expanded, function () {}];
      var expanded = state[0];
      var setExpanded = state[1];
      var toggleRef = typeof React.useRef === 'function' ? React.useRef(null) : { current: null };
      var view = askOptions(props.ask, expanded);
      var focusToggle = function () {
        if (toggleRef.current && typeof toggleRef.current.focus === 'function') {
          toggleRef.current.focus();
        }
      };
      var nodes = [];
      if (view.total === 0) {
        nodes.push(React.createElement('p', { key: 'none', className: 'bsim-note' }, tr(t, 'view.none')));
      } else {
        nodes.push(React.createElement('ol', { key: 'list', className: 'bsim-options' },
          view.items.map(function (item) {
            var tags = [];
            if (item.recommended) tags.push(React.createElement(Tag, { key: 'rec', tone: 'success' }, tr(t, 'view.recommended')));
            if (item.recorded) tags.push(React.createElement(Tag, { key: 'done', tone: 'neutral' }, '✓ ' + tr(t, 'view.recorded')));
            var labelText = item.labelKey ? tr(t, item.labelKey, item.label) : item.label;
            var rawConsequence = item.consequenceKey ? tr(t, item.consequenceKey, item.consequence || '') : item.consequence;
            var consequenceText = rawConsequence === item.consequenceKey ? '' : rawConsequence;
            return React.createElement('li', { key: item.index, className: 'bsim-option' },
              React.createElement('span', { className: 'bsim-option-index' }, item.index),
              React.createElement('div', null,
                React.createElement('div', { className: 'bsim-option-label' }, labelText),
                consequenceText ? React.createElement('div', { className: 'bsim-option-consequence' }, consequenceText) : null,
                tags.length ? React.createElement('div', { className: 'bsim-option-tags' }, tags) : null));
          })));
        if (view.unmatchedRecorded && view.recordedEntry) {
          var recOpt = tr(t, 'hitl.option.' + view.recordedEntry.option, String(view.recordedEntry.option));
          var recOwner = view.recordedEntry.owner ? tr(t, 'hitl.owner.' + view.recordedEntry.owner, String(view.recordedEntry.owner)) : '';
          var recSummary = [recOpt, recOwner].filter(Boolean).join(' · ') + (view.recordedEntry.note ? ' — ' + String(view.recordedEntry.note) : '');
          nodes.push(React.createElement('div', { key: 'recorded-summary', className: 'bsim-option-tags', style: { marginBottom: 6 } },
            React.createElement(Tag, { tone: 'success' }, '✓ ' + tr(t, 'view.recorded')),
            React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, recSummary)));
        }
        var recommendedShown = view.items.some(function (item) { return item.recommended; });
        if (!recommendedShown) {
          nodes.push(React.createElement('p', { key: 'rec', className: 'bsim-note' },
            view.recommended ? tr(t, 'view.recommended') + ': ' + view.recommended : tr(t, 'ask.noRecommendation')));
        }
        var canFold = view.total > ASK_LIMIT;
        if (canFold) {
          nodes.push(React.createElement(DshButton, {
            key: 'ask-fold',
            buttonRef: toggleRef,
            variant: 'ghost',
            size: 'sm',
            'aria-expanded': Boolean(expanded),
            onClick: function () {
              setExpanded(!expanded);
              focusToggle();
            },
          }, expanded ? tr(t, 'ask.showLess') : (tr(t, 'ask.showAll') + ' (' + view.total + ')')));
        }
      }
      if (props.footnote) {
        nodes.push(React.createElement('p', { key: 'note', className: 'bsim-note bsim-note--muted' }, props.footnote));
      }
      var handleKeyDown = expanded && view.total > ASK_LIMIT
        ? function (event) {
          if (!event || event.key !== 'Escape') return;
          if (typeof event.preventDefault === 'function') event.preventDefault();
          if (typeof event.stopPropagation === 'function') event.stopPropagation();
          setExpanded(false);
          focusToggle();
        }
        : undefined;
      return React.createElement('div', handleKeyDown ? { onKeyDown: handleKeyDown } : null, nodes);
    }

export function missingCategoryKey(field) {
  var raw = String(field || '').toLowerCase();
  if (raw === 'brief') return 'brief.missingBrief';
  if (raw.indexOf('call') === 0) return 'brief.missingCall';
  if (raw.indexOf('criteria') === 0) return 'brief.missingCriteria';
  if (raw.indexOf('crux') === 0) return 'brief.missingCrux';
  if (raw.indexOf('change') === 0) return 'brief.missingChange';
  if (raw.indexOf('gaps') === 0) return 'brief.missingGaps';
  if (raw.indexOf('ask') === 0) return 'brief.missingAsk';
  if (raw.indexOf('provenance') === 0) return 'brief.missingProvenance';
  return 'brief.missingOther';
}

export function NotReadyTechDetails(props) {
  var missing = props.missing || [];
  if (missing.length === 0) return null;
  return React.createElement(DshDisclosureRow, { title: tr(props.t, 'brief.techMissing') },
    React.createElement('ul', { className: 'bsim-notready-list' }, missing.map(function (item, idx) {
      var detail = String(item && item.field ? item.field : '') + (item && item.why ? ' — ' + String(item.why) : '');
      return React.createElement('li', { key: idx }, detail);
    })));
}

export function ValidationConditions(props) {
  var list = Array.isArray(props && props.conditions) ? props.conditions.filter(Boolean) : [];
  if (list.length === 0) return null;
  var t = props.t;
  return React.createElement('div', { className: 'bsim-conditions', style: { marginTop: props.hideTitle ? 0 : 8, display: 'grid', gap: 4 } },
    props.hideTitle ? null : React.createElement('div', { className: 'bsim-note', style: { margin: 0, fontWeight: 600 } }, tr(t, 'process.conditions')),
    React.createElement('ul', { className: 'bsim-notready-list', style: { margin: 0 } }, list.map(function (item, index) {
      var id = item && item.id ? String(item.id) : '';
      var sev = item && item.severity ? String(item.severity).toLowerCase() : '';
      var status = item && item.status ? String(item.status).toLowerCase() : '';
      var condText = item && item.text ? String(item.text) : '';
      var isOpenStatus = status === 'open' || status === 'unsatisfied' || status === 'pending';
      var tone = sev === 'critical' ? 'danger' : (sev === 'major' || isOpenStatus ? 'warn' : 'neutral');
      var tags = [
        sev ? tr(t, 'process.' + sev, sev) : null,
        status ? tr(t, 'process.conditionStatus.' + status, status) : null,
      ].filter(Boolean).join(' · ');
      return React.createElement('li', { key: id || index, style: { display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' } },
        tags ? React.createElement(Tag, { tone: tone }, tags) : null,
        React.createElement('span', null, (id ? id + ' — ' : '') + condText));
    })));
}

    // The sidebar hands a tab body `.tabBody` (flex column, height 100%,
    // overflow hidden). The body must own its scroll: a plain block child is
    // clipped, not scrollable.
