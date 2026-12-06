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

var DRIVER_DOMAIN_RULES = {
  'calc.revenue.v1:customers': { min: 0 },
  'calc.revenue.v1:arpu': { min: 0 },
  'calc.cac.v1:spend': { min: 0 },
  'calc.cac.v1:customers': { min: 0, strictPositive: true },
  'calc.ltv.v1:arpu': { min: 0 },
  'calc.ltv.v1:margin': { min: 0, max: 1 },
  'calc.ltv.v1:lifetime_months': { min: 0 },
  'calc.runway.v1:cash': { min: 0 },
  'calc.runway.v1:monthly_burn': { min: 0, strictPositive: true },
  'calc.human_efficiency.v1:revenue': { min: 0 },
  'calc.human_efficiency.v1:headcount': { min: 0, strictPositive: true },
};

/** @type {Array<[string, RegExp]>} */
var UNIT_CURRENCY = [
  ['EUR', /\bEUR\b|€|\u6b27\u5143/i],
  ['JPY', /\bJPY\b|\u65e5\u5143/i],
  ['USD', /\bUSD\b|\$|\u7f8e\u5143/i],
  ['GBP', /\bGBP\b|£|\u82f1\u9551/i],
  ['HKD', /\bHKD\b|\u6e2f\u5e01|\u6e2f\u5143/i],
  ['SGD', /\bSGD\b|\u65b0\u5143/i],
  ['CHF', /\bCHF\b/i],
  ['CNY', /\b(?:CNY|RMB)\b|\u4eba\u6c11\u5e01|(?<![\u7f8e\u6b27\u65e5\u6e2f\u82f1\u52a0\u6fb3\u65b0\u97e9\u53f0])\u5143/i],
];

/** @type {Array<[string, RegExp]>} */
var UNIT_SCALE = [
  ['yi', /\u4ebf/],
  ['wan', /\u4e07/],
  ['B', /(?:^|[\s0-9$€£¥])B(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[bB][nN]|[bB]illion)\b|\u5341\u4ebf/],
  ['M', /(?:^|[\s0-9$€£¥])(?:M|m(?=\s*(?:EUR|USD|CNY|RMB|JPY|GBP|HKD|\$|€|¥)))(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[mM][nN]|[mM]illion)\b|\u767e\u4e07/],
  ['K', /(?:^|[\s0-9$€£¥])[kK](?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[tT]housand)\b|\u5343/],
];

var UNIT_MONEY_PIN = {
  'calc.human_efficiency.v1': ['revenue', 'CNY'],
  'calc.revenue.v1': ['arpu', 'EUR'],
  'calc.cac.v1': ['spend', 'EUR'],
  'calc.ltv.v1': ['arpu', 'EUR'],
};

var UNIT_COUNT_PIN = {
  'calc.human_efficiency.v1': 'headcount',
  'calc.revenue.v1': 'customers',
  'calc.cac.v1': 'customers',
};

function parseUnitSpecClient(raw) {
  var text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return { raw: '', currency: null, scale: 'base', period: null };
  var curMatch = UNIT_CURRENCY.find(function (pair) { return pair[1].test(text); });
  var scaleMatch = UNIT_SCALE.find(function (pair) { return pair[1].test(text); });
  var period = null;
  if (/\/\s*(?:year|yr)\b|\b(?:year|annual)\b|(?:\/|\u6bcf)\s*\u5e74/i.test(text)) period = 'year';
  else if (/\/\s*(?:quarter|qtr)\b|(?:\/|\u6bcf)\s*\u5b63/i.test(text)) period = 'quarter';
  else if (/\/\s*(?:week|wk)\b|\bweek\b|(?:\/|\u6bcf)\s*\u5468/i.test(text)) period = 'week';
  else if (/\/\s*(?:day|d)\b|\b(?:day|daily)\b|(?:\/|\u6bcf)\s*[\u65e5\u5929]/i.test(text)) period = 'day';
  else if (/\/\s*(?:month|mo)\b|\bmonth\b|(?:\/|\u6bcf)\s*\u6708/i.test(text)) period = 'month';
  return { raw: text, currency: curMatch ? curMatch[0] : null, scale: scaleMatch ? scaleMatch[0] : 'base', period: period };
}

function isValidWhatIfUnits(formulaRef, entry, byId) {
  var formula = WHAT_IF_FORMULAS[formulaRef];
  if (!formula || !entry || !entry.inputs) return false;
  var inputUnits = {};
  formula.params.forEach(function (p) {
    var item = byId[entry.inputs[p]];
    inputUnits[p] = item && item.unit ? item.unit : '';
  });
  if (formulaRef === 'calc.runway.v1') {
    var cash = parseUnitSpecClient(inputUnits.cash);
    var burn = parseUnitSpecClient(inputUnits.monthly_burn);
    if (cash.currency && burn.currency && cash.currency !== burn.currency) return false;
    if (cash.raw && burn.raw && cash.scale !== burn.scale) return false;
    if (burn.period && burn.period !== 'month') return false;
    return true;
  }
  var pinned = UNIT_MONEY_PIN[formulaRef];
  if (pinned) {
    var spec = parseUnitSpecClient(inputUnits[pinned[0]]);
    if (spec.raw) {
      if ((spec.currency && spec.currency !== pinned[1]) || spec.scale !== 'base') return false;
      if (formulaRef === 'calc.ltv.v1' && spec.period && spec.period !== 'month') return false;
    }
  }
  var countParam = UNIT_COUNT_PIN[formulaRef];
  if (countParam) {
    var countSpec = parseUnitSpecClient(inputUnits[countParam]);
    if (countSpec.raw && countSpec.scale !== 'base') return false;
  }
  return true;
}

function indexBasisItems(studio) {
  var items = studio && studio.basis && Array.isArray(studio.basis.items) ? studio.basis.items : [];
  var byId = {};
  items.forEach(function (item) {
    if (item && item.id) byId[item.id] = item;
  });
  return byId;
}

function mergeDomainConstraint(existing, rule) {
  var next = existing ? { min: existing.min, max: existing.max, strictPositive: existing.strictPositive } : {};
  if (rule.min !== undefined) next.min = next.min !== undefined ? Math.max(next.min, rule.min) : rule.min;
  if (rule.max !== undefined) next.max = next.max !== undefined ? Math.min(next.max, rule.max) : rule.max;
  if (rule.strictPositive) next.strictPositive = true;
  return next;
}

function niceStep(base) {
  var abs = Math.abs(base);
  if (abs === 0) return 1;
  if (abs < 0.05) {
    var mag = Math.pow(10, Math.floor(Math.log10(abs)) - 1);
    return abs / mag >= 20 ? Number((mag * 5).toPrecision(1)) : Number(mag.toPrecision(1));
  }
  if (abs <= 0.2) return 0.01;
  if (abs <= 2) return 0.1;
  if (abs <= 20) return 0.5;
  if (abs <= 200) return 5;
  if (abs <= 2000) return 25;
  if (abs <= 20000) return 250;
  if (abs <= 200000) return 1000;
  return 10000;
}

function decimalPlaces(value) {
  var s = String(value);
  var expIdx = s.indexOf('e-');
  if (expIdx >= 0) {
    var frac = s.slice(0, expIdx).split('.')[1] || '';
    return Number(s.slice(expIdx + 2)) + frac.length;
  }
  var dot = s.indexOf('.');
  return dot >= 0 ? s.length - dot - 1 : 0;
}

function roundCoord(value, step, base) {
  var dp = Math.min(20, Math.max(2, decimalPlaces(step), decimalPlaces(base)));
  return Number(value.toFixed(dp));
}

function driverBounds(base, domain) {
  var abs = Math.abs(base);
  var unitInterval = abs === 0 && domain && domain.min !== undefined && domain.max !== undefined && domain.max - domain.min <= 1;
  var span = abs > 0 ? abs * 0.5 : (unitInterval ? domain.max - domain.min : 10);
  var step = unitInterval ? 0.05 : niceStep(abs);
  var domainMin = domain && domain.min !== undefined ? domain.min : 0;
  var lowLimit = base >= 0 ? domainMin : -Infinity;
  var highLimit = domain && domain.max !== undefined ? domain.max : Infinity;
  var maxDownSteps = Number.isFinite(lowLimit) ? Math.floor((base - lowLimit) / step + 1e-9) : Infinity;
  if (domain && domain.strictPositive && base > 0 && roundCoord(base - maxDownSteps * step, step, base) <= 0) {
    maxDownSteps = Math.max(0, maxDownSteps - 1);
  }
  var maxUpSteps = Number.isFinite(highLimit) ? Math.floor((highLimit - base) / step + 1e-9) : Infinity;
  var kDown = Math.min(Math.floor(span / step + 1e-9), Math.max(0, maxDownSteps));
  var kUp = Math.min(Math.ceil(span / step), Math.max(0, maxUpSteps));
  var min = roundCoord(base - kDown * step, step, base);
  var max = roundCoord(base + kUp * step, step, base);
  if (base > 0 && domain && domain.strictPositive && min <= 0) min = base;
  if (max <= min) {
    var fallbackUp = Number.isFinite(highLimit) ? Math.floor((highLimit - min) / step + 1e-9) : 4;
    max = roundCoord(min + step * Math.max(1, Math.min(4, fallbackUp)), step, base);
  }
  return { min: min, max: max, step: step };
}

export function extractWhatIfDrivers(studio) {
  if (!studio || !studio.model || !Array.isArray(studio.model.derived) || !studio.model.numericBasis) return [];
  var numeric = studio.model.numericBasis;
  var byId = indexBasisItems(studio);
  var domainById = {};
  studio.model.derived.forEach(function (entry) {
    if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
    if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) return;
    WHAT_IF_FORMULAS[entry.formula_ref].params.forEach(function (p) {
      var id = entry.inputs[p];
      var rule = DRIVER_DOMAIN_RULES[entry.formula_ref + ':' + p];
      if (id && rule) domainById[id] = mergeDomainConstraint(domainById[id], rule);
    });
  });
  var seen = {};
  var drivers = [];
  studio.model.derived.forEach(function (entry) {
    if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
    if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) return;
    var formula = WHAT_IF_FORMULAS[entry.formula_ref];
    var args = {};
    var allNumeric = formula.params.every(function (p) {
      var id = entry.inputs[p];
      if (!id || !Number.isFinite(Number(numeric[id]))) return false;
      args[p] = Number(numeric[id]);
      return true;
    });
    if (!allNumeric) return;
    var domainCheck = WHAT_IF_DOMAIN_CHECKS[entry.formula_ref];
    if (domainCheck && !domainCheck(args)) {
      var impossible = formula.params.some(function (p) {
        var id = entry.inputs[p];
        var rule = domainById[id];
        if (!rule) return false;
        return (rule.min !== undefined && args[p] < rule.min)
          || (rule.max !== undefined && args[p] > rule.max)
          || (rule.strictPositive && args[p] <= 0);
      });
      if (impossible) return;
    }
    formula.params.forEach(function (p) {
      var id = entry.inputs[p];
      if (!id || seen[id]) return;
      seen[id] = true;
      var base = Number(numeric[id]);
      var meta = byId[id] || {};
      var bounds = driverBounds(base, domainById[id]);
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

var DEFAULT_METRIC_LABELS = {
  'calc.revenue.v1': 'Revenue',
  'calc.cac.v1': 'Customer acquisition cost',
  'calc.ltv.v1': 'Customer lifetime value',
  'calc.runway.v1': 'Cash runway',
  'calc.human_efficiency.v1': 'Revenue per employee',
};

export function formatWhatIfMetricLabel(t, r) {
  var raw = r && typeof r.label === 'string' ? r.label.trim() : '';
  var ref = r && r.formula_ref ? r.formula_ref : '';
  var fallback = DEFAULT_METRIC_LABELS[ref] || '';
  if (raw && raw !== fallback && raw !== r.metric_id && raw !== ref) return raw;
  var key = ref ? 'studio.metric.' + ref : '';
  var localized = key ? tr(t, key, '') : '';
  if (localized && localized !== key) return localized;
  return raw || (r && (r.metric_id || ref)) || '';
}

export function evaluateWhatIf(studio, overrides) {
  if (!studio || !studio.model || !Array.isArray(studio.model.derived) || !studio.model.numericBasis) return [];
  var baseValues = studio.model.numericBasis;
  var nextValues = Object.assign({}, baseValues, overrides || {});
  var byId = indexBasisItems(studio);
  var out = [];
  studio.model.derived.forEach(function (entry) {
    if (!entry || !WHAT_IF_FORMULAS[entry.formula_ref] || !entry.inputs) return;
    if (!isValidWhatIfUnits(entry.formula_ref, entry, byId)) return;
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
      label: typeof entry.label === 'string' ? entry.label : '',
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
    return formatWhatIfMetricLabel(t, r) + ' = ' + r.currentValue + (r.unit ? ' ' + r.unit : '');
  });
  return trParams(t, 'studio.whatIfDraft', {
    inputs: parts.join(', '),
    metrics: metrics.join(', '),
  }) || tr(t, 'studio.whatIfAsk');
}
