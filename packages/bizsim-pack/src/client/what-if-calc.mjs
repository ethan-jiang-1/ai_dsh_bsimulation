// Client module: what-if-calc.js.

import { tr, trParams } from './style.mjs';

// Isomorphic closed calculator mirroring packages/bizsim-pack/src/lib/calc.mjs.
export var WHAT_IF_FORMULAS = {
  'calc.revenue.v1': {
    params: ['customers', 'arpu'],
    unit: 'EUR',
    decimals: 2,
    compute: function (a) { return a.customers * a.arpu; },
  },
  'calc.cac.v1': {
    params: ['spend', 'customers'],
    unit: 'EUR',
    decimals: 2,
    compute: function (a) { return a.spend / a.customers; },
  },
  'calc.ltv.v1': {
    params: ['arpu', 'margin', 'lifetime_months'],
    unit: 'EUR',
    decimals: 2,
    compute: function (a) { return a.arpu * a.margin * a.lifetime_months; },
  },
  'calc.runway.v1': {
    params: ['cash', 'monthly_burn'],
    unit: 'months',
    decimals: 2,
    compute: function (a) { return a.cash / a.monthly_burn; },
  },
  'calc.human_efficiency.v1': {
    params: ['revenue', 'headcount'],
    unit: 'CNY/person',
    decimals: 0,
    compute: function (a) { return a.revenue / a.headcount; },
  },
};

var WHAT_IF_DOMAIN_CHECKS = {
  'calc.revenue.v1': function (a) { return a.customers >= 0 && a.arpu >= 0; },
  'calc.cac.v1': function (a) { return a.spend >= 0 && a.customers > 0; },
  'calc.ltv.v1': function (a) { return a.arpu >= 0 && a.margin >= 0 && a.margin <= 1 && a.lifetime_months >= 0; },
  'calc.runway.v1': function (a) { return a.cash >= 0 && a.monthly_burn > 0; },
  'calc.human_efficiency.v1': function (a) { return a.revenue >= 0 && a.headcount > 0; },
};

export function computeWhatIfMetric(formulaRef, values) {
  var formula = WHAT_IF_FORMULAS[formulaRef];
  if (!formula || !values || typeof values !== 'object' || Array.isArray(values)) return null;
  var args = {};
  for (var i = 0; i < formula.params.length; i += 1) {
    var param = formula.params[i];
    if (!(param in values)) return null;
    var rawVal = values[param];
    if (typeof rawVal !== 'number' && typeof rawVal !== 'string') return null;
    if (typeof rawVal === 'string' && rawVal.trim() === '') return null;
    var num = Number(rawVal);
    if (!Number.isFinite(num)) return null;
    args[param] = num;
  }
  var check = WHAT_IF_DOMAIN_CHECKS[formulaRef];
  if (check && !check(args)) return null;
  var raw = formula.compute(args);
  if (!Number.isFinite(raw)) return null;
  return {
    value: Number(raw.toFixed(formula.decimals)),
    raw: raw,
    unit: formula.unit,
    decimals: formula.decimals,
  };
}

function niceStep(base) {
  var abs = Math.abs(base);
  if (abs === 0) return 1;
  if (abs <= 2) return 0.1;
  if (abs <= 20) return 0.5;
  if (abs <= 200) return 5;
  if (abs <= 2000) return 25;
  if (abs <= 20000) return 250;
  if (abs <= 200000) return 1000;
  return 10000;
}

function driverBounds(base) {
  var abs = Math.abs(base);
  var span = abs > 0 ? abs * 0.5 : 10;
  var min = base >= 0 ? Math.max(0, base - span) : base - span;
  var max = base + span;
  var step = niceStep(abs);
  min = Number(min.toFixed(2));
  max = Number(max.toFixed(2));
  if (base > 0 && min === 0) min = step < base ? step : Number((base * 0.1).toFixed(2));
  if (max <= min) max = min + step * 4;
  return { min: min, max: max, step: step };
}

export function extractWhatIfDrivers(studio) {
  if (!studio || !studio.model || !Array.isArray(studio.model.derived) || !studio.model.numericBasis) return [];
  var numeric = studio.model.numericBasis;
  var items = studio.basis && Array.isArray(studio.basis.items) ? studio.basis.items : [];
  var byId = {};
  items.forEach(function (item) {
    if (item && item.id) byId[item.id] = item;
  });
  var seen = {};
  var drivers = [];
  studio.model.derived.forEach(function (entry) {
    if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
    var formula = WHAT_IF_FORMULAS[entry.formula_ref];
    var allNumeric = formula.params.every(function (p) {
      var id = entry.inputs[p];
      return id && Number.isFinite(Number(numeric[id]));
    });
    if (!allNumeric) return;
    formula.params.forEach(function (p) {
      var id = entry.inputs[p];
      if (!id || seen[id]) return;
      seen[id] = true;
      var base = Number(numeric[id]);
      var meta = byId[id] || {};
      var bounds = driverBounds(base);
      drivers.push({
        id: id,
        param: p,
        label: meta.label || p,
        unit: meta.unit || '',
        base: base,
        min: bounds.min,
        max: bounds.max,
        step: bounds.step,
      });
    });
  });
  return drivers;
}

export function evaluateWhatIf(studio, overrides) {
  if (!studio || !studio.model || !Array.isArray(studio.model.derived) || !studio.model.numericBasis) return [];
  var baseValues = studio.model.numericBasis;
  var nextValues = Object.assign({}, baseValues, overrides || {});
  var out = [];
  studio.model.derived.forEach(function (entry) {
    if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
    var formula = WHAT_IF_FORMULAS[entry.formula_ref];
    var baseArgs = {};
    var curArgs = {};
    for (var i = 0; i < formula.params.length; i += 1) {
      var p = formula.params[i];
      var id = entry.inputs[p];
      if (!id || !(id in baseValues)) return;
      baseArgs[p] = baseValues[id];
      curArgs[p] = nextValues[id];
    }
    var baseRes = computeWhatIfMetric(entry.formula_ref, baseArgs);
    var curRes = computeWhatIfMetric(entry.formula_ref, curArgs);
    if (!baseRes || !curRes) return;
    out.push({
      metric_id: entry.metric_id || entry.formula_ref,
      formula_ref: entry.formula_ref,
      unit: entry.unit || curRes.unit,
      time_scope: entry.time_scope || '',
      baseValue: baseRes.value,
      currentValue: curRes.value,
      delta: Number((curRes.value - baseRes.value).toFixed(curRes.decimals)),
    });
  });
  return out;
}

export function buildWhatIfDraft(t, drivers, overrides, results) {
  var parts = (drivers || []).map(function (d) {
    var val = overrides && d.id in overrides ? overrides[d.id] : d.base;
    return d.id + ' (' + d.label + '): ' + val + (d.unit ? ' ' + d.unit : '');
  });
  var metrics = (results || []).map(function (r) {
    return r.metric_id + ' = ' + r.currentValue + (r.unit ? ' ' + r.unit : '');
  });
  return trParams(t, 'studio.whatIfDraft', {
    inputs: parts.join(', '),
    metrics: metrics.join(', '),
  }) || tr(t, 'studio.whatIfAsk');
}
