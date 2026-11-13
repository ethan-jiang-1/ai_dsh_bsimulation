// Client module: primitives.js.

import { React } from './react.mjs';
import { ASK_LIMIT, BizSimMark, askOptions, localeOf, relativeTime } from './helpers.mjs';
import { SHELL } from './shell.mjs';
import { text, tr } from './style.mjs';

export function Tag(props) {
      return React.createElement('span', { className: 'bsim-tag bsim-tag--' + (props.tone || 'neutral') }, props.children);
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
      return React.createElement('section', { className: 'bsim-section' },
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
      return React.createElement('a', {
        className: 'bsim-link',
        href: props.sessionId
          ? '/bizsim/final?session=' + encodeURIComponent(props.sessionId)
          : '/bizsim/final?run=' + encodeURIComponent(props.cwd),
        target: '_blank',
        rel: 'noreferrer',
      }, props.label);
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
          props.level ? React.createElement('span', { className: 'bsim-header-level' }, props.level) : null,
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
      var state = React.useState(!!props.expanded);
      var expanded = state[0];
      var setExpanded = state[1];
      var view = askOptions(props.ask, expanded);
      var nodes = [];
      if (view.total === 0) {
        nodes.push(React.createElement('p', { key: 'none', className: 'bsim-note' }, tr(t, 'view.none')));
      } else {
        nodes.push(React.createElement('ol', { key: 'list', className: 'bsim-options' },
          view.items.map(function (item) {
            var tags = [];
            if (item.recommended) tags.push(React.createElement(Tag, { key: 'rec', tone: 'success' }, tr(t, 'view.recommended')));
            if (item.recorded) tags.push(React.createElement(Tag, { key: 'done', tone: 'neutral' }, '✓ ' + tr(t, 'view.recorded')));
            return React.createElement('li', { key: item.index, className: 'bsim-option' },
              React.createElement('span', { className: 'bsim-option-index' }, item.index),
              React.createElement('div', null,
                React.createElement('div', { className: 'bsim-option-label' }, item.label),
                item.consequence ? React.createElement('div', { className: 'bsim-option-consequence' }, item.consequence) : null,
                tags.length ? React.createElement('div', { className: 'bsim-option-tags' }, tags) : null));
          })));
        var recommendedShown = view.items.some(function (item) { return item.recommended; });
        if (!recommendedShown) {
          nodes.push(React.createElement('p', { key: 'rec', className: 'bsim-note' },
            view.recommended ? tr(t, 'view.recommended') + ': ' + view.recommended : tr(t, 'ask.noRecommendation')));
        }
        if (view.hidden > 0) {
          nodes.push(React.createElement('button', {
            key: 'more',
            type: 'button',
            className: 'bsim-button',
            onClick: function () { setExpanded(true); },
          }, tr(t, 'ask.showAll') + ' (' + view.total + ')'));
        } else if (expanded && view.total > ASK_LIMIT) {
          nodes.push(React.createElement('button', {
            key: 'less',
            type: 'button',
            className: 'bsim-button',
            onClick: function () { setExpanded(false); },
          }, tr(t, 'ask.showLess')));
        }
      }
      if (props.footnote) {
        nodes.push(React.createElement('p', { key: 'note', className: 'bsim-note bsim-note--muted' }, props.footnote));
      }
      return React.createElement('div', null, nodes);
    }

    // The sidebar hands a tab body `.tabBody` (flex column, height 100%,
    // overflow hidden). The body must own its scroll: a plain block child is
    // clipped, not scrollable. One shell serves Brief and Cases; the visual
    // system on top of it is a separate change.
