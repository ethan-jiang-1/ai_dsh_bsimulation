import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMetric, FORMULAS, numericBasisValues } from '../../../packages/bizsim-pack/src/lib/calc.mjs';

test('the registered formulas compute their declared values', () => {
  assert.equal(computeMetric('calc.revenue.v1', { customers: 2, arpu: 10 }).value, 20);
  assert.equal(computeMetric('calc.cac.v1', { spend: 100, customers: 4 }).value, 25);
  assert.equal(computeMetric('calc.ltv.v1', { arpu: 10, margin: 0.5, lifetime_months: 24 }).value, 120);
  assert.equal(computeMetric('calc.runway.v1', { cash: 120, monthly_burn: 10 }).value, 12);
  assert.equal(computeMetric('calc.human_efficiency.v1', { revenue: 200000000, headcount: 800 }).value, 250000);
  assert.equal(computeMetric('calc.human_efficiency.v1', { revenue: 250000000, headcount: 700 }).value, 357143);
});

test('the human-efficiency formula is registered and computes CNY per person', () => {
  const result = computeMetric('calc.human_efficiency.v1', { revenue: 250000000, headcount: 700 });
  assert.equal(result.value, 357143);
  assert.equal(result.unit, 'CNY/person');
  assert.equal(result.decimals, 0);
});

test('the registry declares params, units, and decimals', () => {
  for (const [ref, formula] of Object.entries(FORMULAS)) {
    assert.ok(/^calc\.[a-z_]+\.v1$/.test(ref), ref);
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
  assert.throws(() => computeMetric('calc.human_efficiency.v1', { revenue: 200000000 }), /missing parameter/);
  assert.throws(() => computeMetric('calc.human_efficiency.v1', { revenue: 'n/a', headcount: 800 }), /not numeric/);
  assert.throws(() => computeMetric('calc.human_efficiency.v1', { revenue: 200000000, headcount: 0 }), /finite value/);
});

test('numericBasisValues skips rules, statements, and gaps', () => {
  const values = numericBasisValues([
    { basis_id: 'B-1', value: '200000000' },
    { basis_id: 'B-2', value: 'a rule or statement' },
    { basis_id: 'B-3', value: '800' },
    { basis_id: 'B-4', value: '' },
  ]);
  assert.equal(values.get('B-1'), 200000000);
  assert.equal(values.get('B-3'), 800);
  assert.equal(values.has('B-2'), false);
  assert.equal(values.has('B-4'), false);
});

test('computeMetric rejects null, empty string, boolean, and array parameters as not numeric', () => {
  for (const bad of [null, '', '   ', true, false, [], {}]) {
    assert.throws(
      () => computeMetric('calc.revenue.v1', { customers: bad, arpu: 10 }),
      /not numeric/,
      `expected rejection for ${JSON.stringify(bad)}`,
    );
  }
  assert.equal(computeMetric('calc.revenue.v1', { customers: 0, arpu: '10' }).value, 0);
});
