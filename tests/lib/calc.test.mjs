import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMetric, FORMULAS } from '../../packages/bizsim-pack/src/lib/calc.mjs';

test('the four formulas compute their declared values', () => {
  assert.equal(computeMetric('calc.revenue.v1', { customers: 2, arpu: 10 }).value, 20);
  assert.equal(computeMetric('calc.cac.v1', { spend: 100, customers: 4 }).value, 25);
  assert.equal(computeMetric('calc.ltv.v1', { arpu: 10, margin: 0.5, lifetime_months: 24 }).value, 120);
  assert.equal(computeMetric('calc.runway.v1', { cash: 120, monthly_burn: 10 }).value, 12);
});

test('the registry declares params, units, and decimals', () => {
  for (const [ref, formula] of Object.entries(FORMULAS)) {
    assert.ok(/^calc\.[a-z]+\.v1$/.test(ref), ref);
    assert.ok(Array.isArray(formula.params) && formula.params.length > 0, ref);
    assert.ok(formula.unit, ref);
    assert.ok(Number.isInteger(formula.decimals), ref);
  }
});

test('an unknown ref, missing/extra parameter, or non-finite value throws', () => {
  assert.throws(() => computeMetric('calc.nope.v1', {}), /unknown formula_ref/);
  assert.throws(() => computeMetric('calc.runway.v1', { cash: 1 }), /missing parameter/);
  assert.throws(() => computeMetric('calc.runway.v1', { cash: 1, monthly_burn: 1, extra: 1 }), /unknown parameter/);
  assert.throws(() => computeMetric('calc.runway.v1', { cash: 'n/a', monthly_burn: 1 }), /not numeric/);
  assert.throws(() => computeMetric('calc.runway.v1', { cash: 1, monthly_burn: 0 }), /finite value/);
});
