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
export function computeMetric(formulaRef, values) {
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
  const raw = formula.compute(args);
  if (!Number.isFinite(raw)) throw new Error(`${formulaRef} did not produce a finite value`);
  return { value: roundMetric(raw, formula.decimals), raw, unit: formula.unit, decimals: formula.decimals };
}
