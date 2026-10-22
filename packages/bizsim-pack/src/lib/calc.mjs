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
};

/** Round to the formula's declared precision; the gate and CLI share this. */
export function roundMetric(value, decimals) {
  return Number(Number(value).toFixed(decimals));
}

/**
 * Compute one registered formula from numeric parameter values.
 * Unknown refs, missing/extra parameters, and non-finite results are errors.
 */
export function computeMetric(formulaRef, values) {
  const formula = FORMULAS[formulaRef];
  if (!formula) throw new Error(`unknown formula_ref: ${formulaRef}`);
  const given = Object.keys(values ?? {});
  for (const param of formula.params) {
    if (!(param in (values ?? {}))) throw new Error(`${formulaRef} missing parameter: ${param}`);
  }
  for (const param of given) {
    if (!formula.params.includes(param)) throw new Error(`${formulaRef} unknown parameter: ${param}`);
  }
  const args = {};
  for (const param of formula.params) {
    const value = Number(values[param]);
    if (!Number.isFinite(value)) throw new Error(`${formulaRef} parameter ${param} is not numeric`);
    args[param] = value;
  }
  const raw = formula.compute(args);
  if (!Number.isFinite(raw)) throw new Error(`${formulaRef} did not produce a finite value`);
  return { value: roundMetric(raw, formula.decimals), raw, unit: formula.unit, decimals: formula.decimals };
}
