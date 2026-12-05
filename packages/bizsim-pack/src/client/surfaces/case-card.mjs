// Client module: surfaces/case-card.js.

import { React } from '../react.mjs';
import { DshButton } from '../dsh-primitives.mjs';
import { caseQuestion, caseReadiness, rowNeedsHuman } from '../cases.mjs';
import { BizSimMark, localeOf, relativeTime, toneForRecommendation } from '../helpers.mjs';
import { Tag } from '../primitives.mjs';
import { text, tr } from '../style.mjs';

export function CasesNavIcon(props) {
  return React.createElement(BizSimMark, { size: (props && props.size) || 16 });
}

export function CaseCard(props) {
  var t = props.t;
  var row = props.row;
  var workspace = props.workspace;
  var busy = props.busy;
  var phase = row.phase ? tr(t, 'phase.' + row.phase, row.phase) : '—';
  var updated = relativeTime(row.updatedAt, localeOf(props)) || text(row.updatedAt, '—');
  var cls = 'bsim-case' + (props.selected ? ' bsim-case--selected' : '');
  var select = typeof props.onSelect === 'function' ? function () { props.onSelect(row.path); } : undefined;
  var handleKeyDown = select ? function (event) {
    if (!event) return;
    if (event.target !== undefined && event.currentTarget !== undefined && event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      if (select) select();
    }
  } : undefined;
  var cardProps = select
    ? { className: cls, role: 'button', tabIndex: 0, 'aria-pressed': Boolean(props.selected), onClick: select, onKeyDown: handleKeyDown }
    : { className: cls };
  if (row.error) {
    var errorHint = /^decisions\/DECISIONS\.md:/i.test(String(row.error))
      ? tr(t, 'cases.unreadableDecisionsHint')
      : tr(t, 'cases.unreadableHint');
    return React.createElement('div', cardProps,
      React.createElement('p', { className: 'bsim-case-question-title', title: String(row.error) }, errorHint),
      React.createElement('div', { className: 'bsim-case-head' },
        React.createElement('span', { className: 'bsim-case-ws-pill' }, text(workspace.title, workspace.workspaceId)),
        React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
      React.createElement('div', { className: 'bsim-case-meta' },
        React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.unreadable')),
        React.createElement(DshButton, {
          type: 'button', disabled: true, variant: 'ghost', size: 'sm', className: 'bsim-ml-auto',
        }, tr(t, 'cases.open'))));
  }
  var recLabel = row.recommendation ? tr(t, 'recommendation.' + row.recommendation, row.recommendation) : null;
  var liveness = props.sessionLiveness || (row.session === 'linked' ? 'live' : 'unlinked');
  var tagTone = liveness === 'live' ? 'success' : 'warn';
  var tagKey = liveness === 'live' ? 'cases.linked' : (liveness === 'stale' ? 'cases.sessionStale' : 'cases.unlinked');
  return React.createElement('div', cardProps,
    React.createElement('div', { className: 'bsim-case-row' },
      React.createElement('div', { className: 'bsim-case-main' },
        React.createElement('p', { className: 'bsim-case-question-title' }, caseQuestion(t, row.question)),
        React.createElement('div', { className: 'bsim-case-meta' },
          recLabel ? React.createElement(Tag, { tone: toneForRecommendation(row.recommendation) }, recLabel) : null,
          row.pending === 'blocked'
            ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.blocked'))
            : row.pending === 'human_review' || (!row.pending && rowNeedsHuman(row))
              ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.humanReview'))
              : row.pending ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.pending')) : null,
          props.current ? React.createElement(Tag, { tone: 'success' }, tr(t, 'cases.current')) : null,
          React.createElement('span', { className: 'bsim-case-ws-pill' }, text(workspace.title, workspace.workspaceId)),
          React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—')),
          React.createElement('span', null, phase),
          React.createElement('time', { className: 'bsim-time', dateTime: text(row.updatedAt, ''), title: text(row.updatedAt, '') }, updated),
          React.createElement(Tag, { tone: 'neutral' }, caseReadiness(t, row.ready)),
          React.createElement(Tag, { tone: tagTone }, tr(t, tagKey)))),
      React.createElement(DshButton, {
        type: 'button',
        disabled: Boolean(busy || props.disableOpen),
        variant: 'primary',
        size: 'sm',
        className: 'bsim-ml-auto',
        onClick: function (event) {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
          props.open();
        },
      }, busy ? tr(t, 'cases.opening') : tr(t, 'cases.open'))));
}
