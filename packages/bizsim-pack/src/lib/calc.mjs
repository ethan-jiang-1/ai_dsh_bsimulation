/**
 * The closed deterministic calculator. A formula is a pure function with named
 * parameters, a unit, and a decimal precision; the model never evaluates an
 * arbitrary expression.
 */
export const FORMULAS = {
  'calc.revenue.v1': {
    params: ['customers', 'arpu'],
    unit: 'EUR',
    decimals: 2,
    compute: ({ customers, arpu }) => customers * arpu,
  },
  'calc.cac.v1': {
    params: ['spend', 'customers'],
    unit: 'EUR',
    decimals: 2,
    compute: ({ spend, customers }) => spend / customers,
  },
  'calc.ltv.v1': {
    params: ['arpu', 'margin', 'lifetime_months'],
    unit: 'EUR',
    decimals: 2,
    compute: ({ arpu, margin, lifetime_months }) => arpu * margin * lifetime_months,
  },
  'calc.runway.v1': {
    params: ['cash', 'monthly_burn'],
    unit: 'months',
    decimals: 2,
    compute: ({ cash, monthly_burn }) => cash / monthly_burn,
  },
  'calc.human_efficiency.v1': {
    params: ['revenue', 'headcount'],
    unit: 'CNY/person',
    decimals: 0,
    compute: ({ revenue, headcount }) => revenue / headcount,
  },
};

const DOMAIN_CHECKS = {
  'calc.revenue.v1': (args) => {
    if (args.customers < 0) return 'parameter customers must be >= 0';
    if (args.arpu < 0) return 'parameter arpu must be >= 0';
    return null;
  },
  'calc.cac.v1': (args) => {
    if (args.spend < 0) return 'parameter spend must be >= 0';
    if (args.customers <= 0) return 'parameter customers must be > 0';
    return null;
  },
  'calc.ltv.v1': (args) => {
    if (args.arpu < 0) return 'parameter arpu must be >= 0';
    if (args.margin < 0 || args.margin > 1) return 'parameter margin must be within 0..1';
    if (args.lifetime_months < 0) return 'parameter lifetime_months must be >= 0';
    return null;
  },
  'calc.runway.v1': (args) => {
    if (args.cash < 0) return 'parameter cash must be >= 0';
    if (args.monthly_burn <= 0) return 'parameter monthly_burn must be > 0';
    return null;
  },
  'calc.human_efficiency.v1': (args) => {
    if (args.revenue < 0) return 'parameter revenue must be >= 0';
    if (args.headcount <= 0) return 'parameter headcount must be > 0';
    return null;
  },
};

/** @type {readonly [string, RegExp][]} */
const CURRENCY_PATTERNS = [
  ['EUR', /\bEUR\b|€|欧元/i],
  ['JPY', /\bJPY\b|日元/i],
  ['USD', /\bUSD\b|\$|美元/i],
  ['GBP', /\bGBP\b|£|英镑/i],
  ['HKD', /\bHKD\b|港币|港元/i],
  ['SGD', /\bSGD\b|新元/i],
  ['CHF', /\bCHF\b/i],
  ['CNY', /\b(?:CNY|RMB)\b|人民币|(?<![美欧日港英加澳新韩台])元/i],
];

/** @type {readonly [string, RegExp][]} */
const SCALE_PATTERNS = [
  ['yi', /亿/],
  ['wan', /万/],
  ['B', /(?:^|[\s0-9$€£¥])B(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[bB][nN]|[bB]illion)\b|十亿/],
  ['M', /(?:^|[\s0-9$€£¥])(?:M|m(?=\s*(?:EUR|USD|CNY|RMB|JPY|GBP|HKD|\$|€|¥)))(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[mM][nN]|[mM]illion)\b|百万/],
  ['K', /(?:^|[\s0-9$€£¥])[kK](?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[tT]housand)\b|千/],
];

const MONETARY_BASE_PIN = {
  'calc.human_efficiency.v1': ['revenue', 'CNY'],
  'calc.revenue.v1': ['arpu', 'EUR'],
  'calc.cac.v1': ['spend', 'EUR'],
  'calc.ltv.v1': ['arpu', 'EUR'],
};

const COUNT_BASE_PIN = {
  'calc.human_efficiency.v1': 'headcount',
  'calc.revenue.v1': 'customers',
  'calc.cac.v1': 'customers',
};

function parseUnitSpec(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return { raw: '', currency: null, scale: 'base', period: null };
  const currency = CURRENCY_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null;
  const scale = SCALE_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? 'base';
  let period = null;
  if (/\/\s*(?:year|yr)\b|\b(?:year|annual)\b|(?:\/|每)\s*年/i.test(text)) period = 'year';
  else if (/\/\s*(?:quarter|qtr)\b|(?:\/|每)\s*季/i.test(text)) period = 'quarter';
  else if (/\/\s*(?:week|wk)\b|\bweek\b|(?:\/|每)\s*周/i.test(text)) period = 'week';
  else if (/\/\s*(?:day|d)\b|\b(?:day|daily)\b|(?:\/|每)\s*[日天]/i.test(text)) period = 'day';
  else if (/\/\s*(?:month|mo)\b|\bmonth\b|(?:\/|每)\s*月/i.test(text)) period = 'month';
  return { raw: text, currency, scale, period };
}

/** Extract trimmed `unit` strings keyed by `basis_id` from `basis.json` items. */
export function basisUnits(items) {
  const units = new Map();
  for (const item of items ?? []) {
    if (!item || typeof item.basis_id !== 'string') continue;
    if (typeof item.unit === 'string' && item.unit.trim() !== '') {
      units.set(item.basis_id, item.unit.trim());
    }
  }
  return units;
}

/** Validate declared input `unit` consistency (currency, scale, and period) for a closed formula. */
export function validateMetricUnits(formulaRef, inputUnits) {
  if (!inputUnits || typeof inputUnits !== 'object') return;
  if (formulaRef === 'calc.runway.v1') {
    const cash = parseUnitSpec(inputUnits.cash);
    const burn = parseUnitSpec(inputUnits.monthly_burn);
    if (cash.currency && burn.currency && cash.currency !== burn.currency) {
      throw new Error(`${formulaRef} mismatched input currencies: cash (${cash.currency}) vs monthly_burn (${burn.currency})`);
    }
    if (cash.raw && burn.raw && cash.scale !== burn.scale) {
      throw new Error(`${formulaRef} mismatched input unit scales: cash (${cash.scale}) vs monthly_burn (${burn.scale})`);
    }
    if (burn.period && burn.period !== 'month') {
      throw new Error(`${formulaRef} monthly_burn unit "${burn.raw}" is not monthly`);
    }
    return;
  }
  const pinned = MONETARY_BASE_PIN[formulaRef];
  if (pinned) {
    const [param, expectedCurrency] = pinned;
    const spec = parseUnitSpec(inputUnits[param]);
    if (spec.raw) {
      if ((spec.currency && spec.currency !== expectedCurrency) || spec.scale !== 'base') {
        throw new Error(`${formulaRef} requires ${param} in base ${expectedCurrency} (got "${spec.raw}")`);
      }
      if (formulaRef === 'calc.ltv.v1' && spec.period && spec.period !== 'month') {
        throw new Error(`${formulaRef} arpu unit "${spec.raw}" must be monthly to match lifetime_months`);
      }
    }
  }
  const countParam = COUNT_BASE_PIN[formulaRef];
  if (countParam) {
    const countSpec = parseUnitSpec(inputUnits[countParam]);
    if (countSpec.raw && countSpec.scale !== 'base') {
      throw new Error(`${formulaRef} requires ${countParam} in base units without magnitude scaling (got "${countSpec.raw}")`);
    }
  }
}

const STRICT_DECIMAL = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const EN_THOUSANDS_DECIMAL = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;

/**
 * Single-owner strict decimal parser (BUG-343, BUG-421).
 * Accepts finite JS numbers and canonical decimal or English thousands-grouped
 * strings (`1234.56`, `1,234.56`), failing closed (`null`) on booleans, arrays,
 * objects, non-decimal radix literals (`0x10`, `0o10`, `0b10`), and ambiguous
 * European comma-decimal strings (`1.234,56`, `12,34`).
 */
export function parseStrictNumeric(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  let normalized = null;
  if (STRICT_DECIMAL.test(trimmed)) normalized = trimmed;
  else if (EN_THOUSANDS_DECIMAL.test(trimmed)) normalized = trimmed.replaceAll(',', '');
  if (normalized === null) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** Numeric Basis values only; rules, statements, gaps, and invalid/ambiguous types are skipped. */
export function numericBasisValues(items) {
  const values = new Map();
  for (const item of items ?? []) {
    if (!item || typeof item.basis_id !== 'string') continue;
    const number = parseStrictNumeric(item.value);
    if (number !== null) values.set(item.basis_id, number);
  }
  return values;
}

/** Round to the formula's declared precision; the gate and CLI share this. */
function roundMetric(value, decimals) {
  return Number(Number(value).toFixed(decimals));
}

/**
 * Compute one registered formula from numeric parameter values.
 * Unknown refs, missing/extra parameters, and non-finite results are errors.
 */
export function computeMetric(formulaRef, values, options = {}) {
  const formula = FORMULAS[formulaRef];
  if (!formula) throw new Error(`unknown formula_ref: ${formulaRef}`);
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new Error(`${formulaRef} parameters must be an object`);
  }
  const given = Object.keys(values);
  for (const param of formula.params) {
    if (!(param in values)) throw new Error(`${formulaRef} missing parameter: ${param}`);
  }
  for (const param of given) {
    if (!formula.params.includes(param)) throw new Error(`${formulaRef} unknown parameter: ${param}`);
  }
  const args = {};
  for (const param of formula.params) {
    const value = parseStrictNumeric(values[param]);
    if (value === null) throw new Error(`${formulaRef} parameter ${param} is not numeric`);
    args[param] = value;
  }
  const domainError = DOMAIN_CHECKS[formulaRef]?.(args);
  if (domainError) throw new Error(`${formulaRef} ${domainError}`);
  if (options?.inputUnits) validateMetricUnits(formulaRef, options.inputUnits);
  const raw = formula.compute(args);
  if (!Number.isFinite(raw)) throw new Error(`${formulaRef} did not produce a finite value`);
  return { value: roundMetric(raw, formula.decimals), raw, unit: formula.unit, decimals: formula.decimals };
}
