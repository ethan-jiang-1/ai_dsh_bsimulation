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

/** Numeric Basis values only; rules, statements, and gaps are skipped. */
export function numericBasisValues(items) {
  const values = new Map();
  for (const item of items ?? []) {
    if (!item || typeof item.basis_id !== 'string') continue;
    const text = String(item.value ?? '').replaceAll(',', '').trim();
    if (text === '') continue;
    const number = Number(text);
    if (Number.isFinite(number)) values.set(item.basis_id, number);
  }
  return values;
}

/** Round to the formula's declared precision; the gate and CLI share this. */
function roundMetric(value, decimals) {
  return Number(Number(value).toFixed(decimals));
}

/** Reject JS implicit numeric coercion (`null`, blanks, booleans, arrays, objects). */
function parseStrictNumeric(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed === '') return null;
    const value = Number(trimmed);
    return Number.isFinite(value) ? value : null;
  }
  return null;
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
