import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMULAS, computeMetric } from '../../packages/bizsim-pack/src/lib/calc.mjs';
import { WHAT_IF_FORMULAS, computeWhatIfMetric, evaluateWhatIf, extractWhatIfDrivers } from '../../packages/bizsim-pack/src/client/what-if-calc.mjs';
import { STUDIO_CSS } from '../../packages/bizsim-pack/src/client/studio-styles.mjs';
import { EvidenceCoverageBar, PanelSpectrumMatrix, SensitivityTornado, parseEffect } from '../../packages/bizsim-pack/src/client/surfaces/charts.mjs';
import { setReact } from '../../packages/bizsim-pack/src/client/react.mjs';
import { elementReact, textOf } from '../helpers/client-bundle.mjs';

const t = (key, fallback) => fallback ?? key;

function findAll(node, predicate, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, out);
    return out;
  }
  if (predicate(node)) out.push(node);
  for (const child of node.kids ?? []) findAll(child, predicate, out);
  return out;
}

test('parseEffect parses legitimate scalar numbers and strictly rejects multi-number prose instead of concatenating digits', () => {
  // Legitimate scalar inputs
  assert.equal(parseEffect(119264), 119264);
  assert.equal(parseEffect(-148000), -148000);
  assert.equal(parseEffect('+1'), 1);
  assert.equal(parseEffect('-148,000'), -148000);
  assert.equal(parseEffect('+18.5%'), 18.5);
  assert.equal(parseEffect('€45,000'), 45000);
  assert.equal(parseEffect('-3.2 months'), -3.2);
  assert.equal(parseEffect('+12.5pp'), 12.5);

  // Adversarial multi-number prose that previously fabricated concatenated numbers (e.g. 3080, 52027, 1025)
  assert.equal(parseEffect('30% → 80万'), null);
  assert.equal(parseEffect('+5% in 2027'), null);
  assert.equal(parseEffect('10% to 25%'), null);
  assert.equal(parseEffect('30% → 0–10% 使单台垫资峰值从 0 升到 80 万元（P0=150 万）'), null);
  assert.equal(parseEffect('bound the irreversible action'), null);
  assert.equal(parseEffect(''), null);
  assert.equal(parseEffect('   '), null);
  assert.equal(parseEffect(null), null);
  assert.equal(parseEffect(undefined), null);
  assert.equal(parseEffect(NaN), null);
  assert.equal(parseEffect(Infinity), null);
});

test('SensitivityTornado renders uncomputed fallback for prose effects and never draws fabricated SVG bars', () => {
  setReact(elementReact);
  const tree = SensitivityTornado({
    t,
    change: [
      { variable: 'Deposit ratio', current: '—', threshold: '<20%', effect: '30% → 80万', unit: '%', period: '2027', source: 'B-3' },
      { variable: 'Monthly burn', current: '45k', threshold: '<50k', effect: '-148,000', unit: 'EUR', period: '12m', source: 'B-2' },
      { variable: 'ARPU', current: '232', threshold: '>200', effect: '+42,000', unit: 'EUR', period: '12m', source: 'B-4' },
    ],
  });
  const svgs = findAll(tree, (n) => n.type === 'svg');
  const uncomputed = findAll(tree, (n) => n.props?.className === 'bsim-sens-uncomputed');
  assert.equal(svgs.length, 2, 'only the 2 genuine scalar rows may draw SVG tornado bars');
  assert.equal(uncomputed.length, 1, 'prose row must render as uncomputed, not fabricated 3080');
  // Sort order: |-148000| > |+42000| > null (prose row must sort last, never ahead of -148000).
  const names = findAll(tree, (n) => n.props?.className === 'bsim-sens-name').map((n) => textOf(n));
  assert.ok(names[0].includes('Monthly burn'));
  assert.ok(names[1].includes('ARPU'));
  assert.ok(names[2].includes('Deposit ratio'));
});

test('STUDIO_CSS prevents horizontal blowout on long sensitivity prose in narrow split panes', () => {
  assert.equal(
    /\.bsim-sens-val\s*\{[^}]*white-space\s*:\s*nowrap/.test(STUDIO_CSS),
    false,
    '.bsim-sens-val must wrap instead of white-space: nowrap blowing out narrow panes',
  );
  assert.match(STUDIO_CSS, /\.bsim-sens-row\s*>\s*\*\s*\{[^}]*min-width\s*:\s*0/);
  assert.match(STUDIO_CSS, /\.bsim-sens-val\s*\{[^}]*overflow-wrap\s*:\s*anywhere/);
  assert.match(STUDIO_CSS, /@container\s*\(max-width:\s*560px\)\s*\{[^}]*\.bsim-sens-row/);
});

test('WHAT_IF_FORMULAS stays isomorphic with src/lib/calc.mjs and safely refuses zero-divisors and non-finite inputs', () => {
  // Exact key & parameter parity with canonical host calculator.
  assert.deepEqual(Object.keys(WHAT_IF_FORMULAS).sort(), Object.keys(FORMULAS).sort());
  const samples = {
    'calc.revenue.v1': { customers: 120, arpu: 232.5 },
    'calc.cac.v1': { spend: 48000, customers: 60 },
    'calc.ltv.v1': { arpu: 232, margin: 0.65, lifetime_months: 18 },
    'calc.runway.v1': { cash: 600000, monthly_burn: 45000 },
    'calc.human_efficiency.v1': { revenue: 1250000, headcount: 14 },
  };
  for (const [ref, args] of Object.entries(samples)) {
    assert.deepEqual(WHAT_IF_FORMULAS[ref].params, FORMULAS[ref].params);
    assert.equal(WHAT_IF_FORMULAS[ref].unit, FORMULAS[ref].unit);
    assert.equal(WHAT_IF_FORMULAS[ref].decimals, FORMULAS[ref].decimals);
    const hostVal = computeMetric(ref, args);
    const clientVal = computeWhatIfMetric(ref, args);
    assert.equal(clientVal.value, hostVal.value, `parity drift on ${ref}`);
  }

  // Zero-division & malformed inputs must return null, never Infinity or NaN.
  assert.equal(computeWhatIfMetric('calc.runway.v1', { cash: 600000, monthly_burn: 0 }), null);
  assert.equal(computeWhatIfMetric('calc.cac.v1', { spend: 1000, customers: 0 }), null);
  assert.equal(computeWhatIfMetric('calc.human_efficiency.v1', { revenue: 1000, headcount: 0 }), null);
  assert.equal(computeWhatIfMetric('calc.revenue.v1', { customers: '', arpu: 100 }), null);
  assert.equal(computeWhatIfMetric('calc.revenue.v1', { customers: Infinity, arpu: 100 }), null);
  assert.equal(computeWhatIfMetric('calc.revenue.v1', { customers: NaN, arpu: 100 }), null);
  assert.equal(computeWhatIfMetric('calc.runway.v1', { cash: -100000, monthly_burn: -5000 }), null);
  assert.equal(computeWhatIfMetric('calc.human_efficiency.v1', { revenue: -10, headcount: 5 }), null);
  assert.equal(computeWhatIfMetric('calc.unknown.v1', { a: 1 }), null);
});

test('extractWhatIfDrivers produces valid slider bounds across zero, fractional, negative, and large bases', () => {
  const studio = {
    basis: {
      items: [
        { id: 'B-ZERO', label: 'Zero', unit: 'EUR' },
        { id: 'B-FRAC', label: 'Margin', unit: '' },
        { id: 'B-NEG', label: 'Burn delta', unit: 'EUR' },
        { id: 'B-BIG', label: 'Cash', unit: 'EUR' },
        { id: 'B-LIFE', label: 'Life', unit: 'mo' },
      ],
    },
    model: {
      numericBasis: { 'B-ZERO': 0, 'B-FRAC': 0.05, 'B-NEG': -500, 'B-BIG': 10000000, 'B-LIFE': 24 },
      derived: [
        { metric_id: 'M1', formula_ref: 'calc.ltv.v1', inputs: { arpu: 'B-ZERO', margin: 'B-FRAC', lifetime_months: 'B-LIFE' } },
        { metric_id: 'M2', formula_ref: 'calc.revenue.v1', inputs: { customers: 'B-NEG', arpu: 'B-BIG' } },
      ],
    },
  };
  const drivers = extractWhatIfDrivers(studio);
  assert.equal(drivers.length, 5);
  for (const d of drivers) {
    assert.ok(Number.isFinite(d.min) && Number.isFinite(d.max) && Number.isFinite(d.step), `non-finite bounds for ${d.id}`);
    assert.ok(d.step > 0, `step must be > 0 for ${d.id}`);
    assert.ok(d.min < d.max, `min < max violated for ${d.id}: ${d.min}..${d.max}`);
    assert.ok(d.min <= d.base && d.base <= d.max, `base outside [min, max] for ${d.id}`);
  }
  // Zero-divisor override drops the affected metric cleanly without throwing.
  const evaluated = evaluateWhatIf({
    model: {
      numericBasis: { 'B-1': 600000, 'B-2': 45000 },
      derived: [{ metric_id: 'M-RUNWAY', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' } }],
    },
  }, { 'B-2': 0 });
  assert.deepEqual(evaluated, []);
});

test('EvidenceCoverageBar and PanelSpectrumMatrix degrade cleanly on empty, partial, and extreme inputs', () => {
  setReact(elementReact);
  assert.equal(EvidenceCoverageBar({ t, evidence: { total: 0 } }), null);
  const cov = EvidenceCoverageBar({ t, evidence: { total: 10, usable: 4, conditional: 3, missing: 2 } });
  const segs = findAll(cov, (n) => typeof n.props?.className === 'string' && n.props.className.includes('bsim-cov-seg--'));
  assert.equal(segs.length, 4, 'remaining 1 item must derive as conflicting');

  assert.equal(PanelSpectrumMatrix({ t, verdicts: [] }), null);
  const matrix = PanelSpectrumMatrix({
    t,
    verdicts: [
      { lens: 'finance', verdict: 'conditional', bucket: 'conditional', confidence: 2, top_risks: ['r1'], kill_criteria: ['k1'] },
      { lens: 'risk', verdict: 'oppose', bucket: 'oppose', confidence: 5, dissent_note: 'missing data' },
    ],
  });
  const cards = findAll(matrix, (n) => n.props?.className === 'bsim-seat-card');
  assert.equal(cards.length, 2);
});
