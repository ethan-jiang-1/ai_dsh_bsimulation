// Client module: surfaces/charts.js.

import { React } from '../react.mjs';
import { DshHoverCard } from '../dsh-primitives.mjs';
import { confidenceDisplay } from '../helpers.mjs';
import { text, tr } from '../style.mjs';
import { Meter, Paragraph, Tag } from '../primitives.mjs';

function statusTone(status) {
  if (status === 'usable') return 'success';
  if (status === 'conditional') return 'warn';
  if (status === 'missing' || status === 'conflicting') return 'danger';
  return 'neutral';
}

function verdictTone(bucket) {
  if (bucket === 'support') return 'success';
  if (bucket === 'oppose') return 'danger';
  if (bucket === 'conditional') return 'warn';
  return 'neutral';
}

export function EvidenceCoverageBar(props) {
  var t = props.t;
  var ev = props.evidence || {};
  var total = Number(ev.total) || 0;
  if (total <= 0) return null;
  var usable = Number(ev.usable) || 0;
  var conditional = Number(ev.conditional) || 0;
  var missing = Number(ev.missing) || 0;
  var conflicting = ev.conflicting !== undefined && ev.conflicting !== null
    ? Math.max(0, Number(ev.conflicting) || 0)
    : Math.max(0, total - usable - conditional - missing);
  var segs = [
    ['usable', usable, tr(t, 'studio.covUsable')],
    ['conditional', conditional, tr(t, 'studio.covConditional')],
    ['missing', missing, tr(t, 'studio.covMissing')],
    ['conflicting', conflicting, tr(t, 'studio.covConflicting')],
  ].filter(function (row) { return row[1] > 0; });
  return React.createElement('div', { className: 'bsim-cov-wrap' },
    React.createElement('div', { className: 'bsim-cov-bar', role: 'img', 'aria-label': tr(t, 'studio.covLabel') },
      segs.map(function (row) {
        var pct = Math.max(4, Math.round((row[1] / total) * 100));
        return React.createElement('div', {
          key: row[0],
          className: 'bsim-cov-seg bsim-cov-seg--' + row[0],
          style: { width: pct + '%' },
          title: row[2] + ' ' + row[1],
        });
      })),
    !props.compact ? React.createElement('div', { className: 'bsim-cov-legend' },
      segs.map(function (row) {
        return React.createElement('span', { key: row[0], className: 'bsim-cov-key' },
          React.createElement('span', { className: 'bsim-dot bsim-dot--' + (row[0] === 'usable' ? 'done' : row[0] === 'conditional' ? 'rework' : row[0] === 'missing' ? 'blocked' : 'pending') }),
          row[2] + ' ' + row[1]);
      })) : null);
}

export function BasisRefChip(props) {
  var t = props.t;
  var refId = String(props.refId || '').trim();
  if (!refId) return null;
  var item = props.basisMap && props.basisMap[refId];
  var src = item && item.source_ref && props.sourceMap ? props.sourceMap[item.source_ref] : (props.sourceMap ? props.sourceMap[refId] : null);
  var openBasis = typeof props.openDocument === 'function' && props.runPath
    ? function () { props.openDocument(props.sessionId, props.runPath, 'basis/BASIS.md'); }
    : undefined;
  var chip = React.createElement('button', {
    type: 'button',
    className: 'bsim-ref-chip',
    onClick: openBasis,
    title: item ? (refId + (item.label ? ': ' + item.label : '')) : refId,
  }, refId);
  if (!item && !src) return chip;
  var statusLabel = item && item.status ? tr(t, 'studio.status.' + item.status, item.status) : null;
  var card = React.createElement('div', { className: 'bsim-hc' },
    React.createElement('div', { className: 'bsim-hc-head' },
      React.createElement('strong', null, refId + (item && item.label ? ' · ' + item.label : '')),
      statusLabel ? React.createElement(Tag, { tone: statusTone(item.status) }, statusLabel) : null),
    item && (item.value || item.unit)
      ? React.createElement('div', { className: 'bsim-hc-val' },
        text(item.value, '') + (item.unit ? ' ' + item.unit : '') + (item.scope ? ' · ' + item.scope : ''))
      : null,
    React.createElement('div', { className: 'bsim-hc-meta' },
      src ? React.createElement('div', null, tr(t, 'view.source') + ': ' + src.id + (src.locator ? ' (' + src.locator + ')' : '')) : null,
      item && item.materiality ? React.createElement('div', null, tr(t, 'studio.materiality') + ': ' + tr(t, 'studio.materiality.' + item.materiality, item.materiality)) : null));
  return React.createElement(DshHoverCard, {
    anchor: chip,
    content: card,
    fallbackTitle: item ? (refId + ' · ' + text(item.label, '') + ' ' + text(item.value, '')) : refId,
  });
}

var EFFECT_MULTIPLIERS = {
  k: 1e3,
  m: 1e6,
  b: 1e9,
  '\u4e07': 1e4,
  '\u4ebf': 1e8,
};

export function parseEffect(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  var trimmed = raw.trim();
  if (!trimmed) return null;
  var normalized = trimmed.replace(/(\d),(?=\d{3}(?:\b|[^\d]))/g, '$1');
  var match = normalized.match(/^([+\-\u00b1]?)\s*(?:[$€£¥]|EUR|USD|CNY|RMB)?\s*(\d+(?:\.\d+)?)\s*(?:(k|m|b|\u4e07|\u4ebf)(?=$|[\s/$€£¥%\u5143\u4eba])(?:\u5143|\u4eba\u6c11\u5e01)?\s*)?(?:(?:%|pp|bp|x|×|EUR|USD|CNY|RMB|\u4eba\u6c11\u5e01|\u5143)\s*)?(?:(?:\/|\u6bcf)?\s*(?:months?|mo|days?|yrs?|years?|\u4e2a?\u6708|\u5e74|\u5929|\u65e5))?$/i);
  if (!match) return null;
  var sign = match[1] === '-' ? '-' : '';
  var mult = match[3] ? (EFFECT_MULTIPLIERS[match[3].toLowerCase()] || 1) : 1;
  var num = Number(sign + match[2]) * mult;
  return Number.isFinite(num) ? num : null;
}

function sensitivityUnitGroup(raw) {
  var u = typeof raw === 'string' ? raw.trim() : '';
  if (!u) return 'raw';
  if (/^(?:%|pct|percent|pp|\u767e\u5206\u70b9)$/i.test(u)) return 'pct';
  if (/^(?:eur|€|\u6b27\u5143)$/i.test(u)) return 'eur';
  if (/^(?:cny|rmb|\u5143|\u4eba\u6c11\u5e01)$/i.test(u)) return 'cny';
  if (/^(?:usd|\$|\u7f8e\u5143)$/i.test(u)) return 'usd';
  return u.toLowerCase();
}

function formatSensitivityEffect(effectText, rawUnit, rawPeriod) {
  var out = text(effectText, '');
  var unit = typeof rawUnit === 'string' ? rawUnit.trim() : '';
  if (unit && out) {
    var escaped = unit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    var tailRe = new RegExp('(?:^|\\s|\\d)' + escaped + '$', 'i');
    if (!tailRe.test(out)) out += ' ' + unit;
  } else if (unit) {
    out += unit;
  }
  if (rawPeriod) out += ' / ' + rawPeriod;
  return out;
}

export function SensitivityTornado(props) {
  var t = props.t;
  var rows = Array.isArray(props.change) ? props.change.slice() : [];
  if (rows.length === 0) {
    return React.createElement(Paragraph, { muted: true }, tr(t, 'view.none'));
  }
  rows.sort(function (a, b) {
    var ea = parseEffect(a && a.effect);
    var eb = parseEffect(b && b.effect);
    if (ea === null && eb === null) return 0;
    if (ea === null) return 1;
    if (eb === null) return -1;
    return Math.abs(eb) - Math.abs(ea);
  });
  var maxAbsByGroup = {};
  rows.forEach(function (item) {
    if (item && item.not_computed) return;
    var val = parseEffect(item && item.effect);
    if (val === null) return;
    var grp = sensitivityUnitGroup(item && item.unit);
    var absVal = Math.abs(val);
    if (!maxAbsByGroup[grp] || absVal > maxAbsByGroup[grp]) maxAbsByGroup[grp] = absVal;
  });
  return React.createElement('div', { className: 'bsim-sens-list' }, rows.slice(0, 8).map(function (item, idx) {
    var isUncomputed = Boolean(item && item.not_computed);
    var val = !isUncomputed ? parseEffect(item && item.effect) : null;
    var neg = val !== null ? val < 0 : /^-\s*/.test(String(item && item.effect || ''));
    var groupMax = maxAbsByGroup[sensitivityUnitGroup(item && item.unit)] || 1;
    var ratio = val !== null ? Math.max(0.08, Math.min(1, Math.abs(val) / groupMax)) : 0;
    var barWidth = Math.round(ratio * 220);
    var fillToken = neg ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-state-success-primary)';
    var refMatch = item && item.source ? String(item.source).trim().match(/^B-\d+/) : null;
    var refId = refMatch ? refMatch[0] : null;
    var uncomputedLabel = isUncomputed
      ? (typeof item.not_computed === 'string' && item.not_computed.trim() ? item.not_computed : text(item && item.reason, tr(t, 'studio.notComputed')))
      : text(item && item.reason, text(item && item.effect, tr(t, 'studio.notComputed')));
    return React.createElement('div', { key: 'sens-' + idx, className: 'bsim-sens-row' },
      React.createElement('div', null,
        React.createElement('div', { className: 'bsim-sens-name' },
          text(item && item.variable, ''),
          refId ? React.createElement(BasisRefChip, { t: t, refId: refId, basisMap: props.basisMap, sourceMap: props.sourceMap, sessionId: props.sessionId, runPath: props.runPath, openDocument: props.openDocument }) : null),
        React.createElement('div', { className: 'bsim-sens-sub' },
          tr(t, 'view.currentValue', 'current') + ' ' + text(item && item.current, '—') + ' · ' + tr(t, 'view.threshold', 'threshold') + ' ' + text(item && item.threshold, tr(t, 'view.none')))),
      isUncomputed || val === null
        ? React.createElement('div', { className: 'bsim-sens-uncomputed' }, uncomputedLabel)
        : React.createElement('svg', {
          width: '100%',
          height: 22,
          viewBox: '0 0 240 22',
          preserveAspectRatio: 'none',
          role: 'img',
          'aria-label': text(item && item.variable, 'sensitivity'),
        },
        React.createElement('rect', { x: 0, y: 7, width: 240, height: 8, rx: 4, fill: 'var(--dsw-alias-border-l1)' }),
        React.createElement('rect', { x: 0, y: 7, width: barWidth, height: 8, rx: 4, fill: fillToken, opacity: 0.84 })),
      React.createElement('div', {
        className: 'bsim-sens-val ' + (neg ? 'bsim-sens-val--neg' : 'bsim-sens-val--pos'),
      }, isUncomputed ? '—' : formatSensitivityEffect(item && item.effect, item && item.unit, item && item.period)));
  }));
}

export function PanelSpectrumMatrix(props) {
  var t = props.t;
  var verdicts = Array.isArray(props.verdicts) ? props.verdicts : [];
  if (verdicts.length === 0) return null;
  var counts = { support: 0, conditional: 0, oppose: 0 };
  verdicts.forEach(function (v) {
    var b = v && v.bucket;
    if (b === 'support' || b === 'conditional' || b === 'oppose') counts[b] += 1;
  });
  var total = Math.max(1, verdicts.length);
  return React.createElement('section', { className: 'bsim-card bsim-studio-panel' },
    React.createElement('div', { className: 'bsim-card-head' },
      React.createElement('div', { className: 'bsim-card-title' }, tr(t, 'studio.panelTitle') + ' (' + verdicts.length + ')'),
      React.createElement('div', { className: 'bsim-studio-actions' },
        React.createElement(Tag, { tone: 'success' }, tr(t, 'studio.panelSupport') + ' ' + counts.support),
        React.createElement(Tag, { tone: 'warn' }, tr(t, 'studio.panelConditional') + ' ' + counts.conditional),
        React.createElement(Tag, { tone: 'danger' }, tr(t, 'studio.panelOppose') + ' ' + counts.oppose))),
    React.createElement('div', { className: 'bsim-cov-bar', role: 'img', 'aria-label': tr(t, 'studio.panelTitle') },
      counts.support > 0 ? React.createElement('div', { className: 'bsim-cov-seg bsim-cov-seg--usable', style: { width: Math.round((counts.support / total) * 100) + '%' } }) : null,
      counts.conditional > 0 ? React.createElement('div', { className: 'bsim-cov-seg bsim-cov-seg--conditional', style: { width: Math.round((counts.conditional / total) * 100) + '%' } }) : null,
      counts.oppose > 0 ? React.createElement('div', { className: 'bsim-cov-seg bsim-cov-seg--missing', style: { width: Math.round((counts.oppose / total) * 100) + '%' } }) : null),
    React.createElement('div', { className: 'bsim-panel-grid' }, verdicts.map(function (seat, idx) {
      var label = seat.verdict ? tr(t, 'panel.' + seat.verdict, seat.verdict) : '—';
      var conf = confidenceDisplay(seat.confidence);
      return React.createElement('div', { key: seat.lens + '-' + idx, className: 'bsim-seat-card' },
        React.createElement('div', { className: 'bsim-seat-head' },
          React.createElement('strong', null, text(seat.lens, '')),
          React.createElement(Tag, { tone: verdictTone(seat.bucket) }, label + (conf ? ' · ' + conf.text : ''))),
        conf ? React.createElement(Meter, { level: conf.level, label: String(seat.confidence) }) : null,
        seat.top_risks && seat.top_risks.length ? React.createElement('ul', { className: 'bsim-seat-list' }, seat.top_risks.slice(0, 2).map(function (r, ri) {
          return React.createElement('li', { key: 'r-' + ri }, r);
        })) : null,
        seat.kill_criteria && seat.kill_criteria.length ? React.createElement('div', { className: 'bsim-seat-kill' },
          React.createElement('strong', null, tr(t, 'view.kill', 'kill') + ': '),
          seat.kill_criteria[0]) : null,
        seat.dissent_note ? React.createElement('div', { className: 'bsim-sens-sub' }, seat.dissent_note) : null);
    })));
}
