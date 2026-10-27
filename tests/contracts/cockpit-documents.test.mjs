import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const BUNDLE = path.resolve('packages/bizsim-pack/src/client/client.js');
const t = (key) => key === 'brief.final' ? 'FINAL' : key;

function textOf(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  const children = [node.props?.children, node.props?.label, node.props?.value]
    .filter((child) => typeof child === 'string' || typeof child === 'number');
  return [...(node.kids ?? []), ...children].map(textOf).join(' ');
}

function loadBundle() {
  const source = fs.readFileSync(BUNDLE, 'utf8');
  let exported;
  const fakeWindow = {
    __ModuleLoader__: {
      load: ({ factory }) => {
        exported = factory(() => ({ createElement: (type, props, ...kids) => ({ type, props: props ?? {}, kids }) }));
      },
    },
  };
  // eslint-disable-next-line no-new-func -- evaluate the browser loader wrapper with a fake global
  new Function('window', source)(fakeWindow);
  return exported;
}

const projection = {
  run: { id: 'case-a', as_of: '2026-10-27T00:00:00.000Z' },
  brief: {
    call: { recommendation: 'go', confidence: 'high', confidence_reason: 'the pilot clears the bar', owner: 'CEO', clock: 'Q1' },
    crux: [{ claim: 'pricing holds', why: 'two paid pilots', refs: ['B-001'] }],
    change: [{ variable: 'price', current: '10', threshold: '12', effect: '+1', unit: 'EUR', period: 'month', source: 'B-001' }],
    against: {
      dissent: [{ lens: 'finance', claim: 'too rich', what_would_resolve: 'one more pilot' }],
      red_team: [{ failure_mode: 'churn', kill_criterion: '>5%' }],
    },
    gaps: [{ gap: 'churn sample', critical: true, owner: 'lead', route: 'research', due: 'Q2' }],
    ask: {
      question: 'Which route?',
      options: [{ label: 'Go', protocol_option: 'go', consequence: 'close the case' }],
      recommended: 'go',
      recorded: null,
    },
    instrument: { not_done: 'no sample' },
  },
  process: { steps: [{ id: 'intake', state: 'done' }] },
  provenance: { sources: ['SRC-1'] },
  audit: { dids: 2, decisions: 3 },
  errors: [],
  legacy: false,
};

const process = {
  scope: { kind: 'simulated', counts: {} },
  phases: [{ id: 'intake', state: 'current', artifacts: [{ id: 'GOAL.md', present: true }], gates: [{ gate: 'frame', last: 'PASS', attempts: 1 }] }],
  verdicts: [{ lens: 'finance', verdict: 'conditional', confidence: 3, dissent: 'pricing' }],
  pev: { iteration: 1, verdict: 'pass', findings: { total: 2, minor: 1, major: 1, critical: 0 }, items: [{ id: 'F-1', severity: 'major', summary: 'fix the unit' }] },
  hitl: [{ id: 'DEC-1', type: 'review_route', option: 'finalize', owner: 'user', status: 'confirmed' }],
  checks: { total: 5, shown: 5 },
  truncated: false,
};

test('the brief document renders a projection without a fetch or a model', () => {
  const b = loadBundle();
  const tree = b.briefDocument({ t, p: projection, cwd: '/tmp/case' });
  const text = textOf(tree);
  assert.match(text, /the pilot clears the bar/);
  assert.match(text, /pricing holds/);
  assert.match(text, /Which route\?/);
  assert.match(text, /FINAL/);
  assert.match(text, /\bgo\b/);
});

test('the Decision view document renders call, dissent, gaps, and evidence', () => {
  const b = loadBundle();
  const tree = b.decisionDocument({ t, p: projection, cwd: '/tmp/case' });
  const text = textOf(tree);
  assert.match(text, /case-a/);
  assert.match(text, /pricing holds/);
  assert.match(text, /dissent finance: too rich/);
  assert.match(text, /churn sample \(critical\)/);
  assert.match(text, /FINAL/);
  assert.match(text, /SRC-1/);
});

test('the process document renders phases, verdicts, PEV, HITL, and checks', () => {
  const b = loadBundle();
  const tree = b.processDocument({ t, p: projection, d: process });
  const text = textOf(tree);
  assert.match(text, /intake/);
  assert.match(text, /finance/);
  assert.match(text, /F-1 major — fix the unit/);
  assert.match(text, /DEC-1/);
  assert.match(text, /5 → 5/);
});
