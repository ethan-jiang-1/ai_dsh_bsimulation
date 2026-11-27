import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkLedgerRouting, parseDecisionLedger } from '../../../checks/gates/ledger-routing.mjs';
import { checkDocsLinks } from '../../../checks/gates/docs-links.mjs';

function root() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-routing-'));
}

function write(base, rel, text) {
  const file = path.join(base, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
}

function anchor(id) {
  return `<a id="d${id}"></a>D${id}`;
}

function row(id, decision, home) {
  return `| ${anchor(id)} | ${decision} | ${home} |`;
}

function ledger({ active = [], retired = [], intro = 'One line per decision.', tail = '- [intent](owner.md)' } = {}) {
  return [
    '# Decision ledger (D-*)',
    '',
    '> Read when: you need a decision.',
    '',
    intro,
    '',
    '## Active decisions',
    '',
    '| ID | One-line decision | Home |',
    '|---|---|---|',
    ...active,
    '',
    '## Superseded / Void',
    '',
    '| ID | Retired decision | Superseded by / Home |',
    '|---|---|---|',
    ...retired,
    '',
    '## See also',
    '',
    tail,
    '',
  ].join('\n');
}

function fixture(base, text) {
  write(base, 'docs/reference/decisions.md', text);
  write(base, 'docs/reference/owner.md', '# Owner\n');
  return base;
}

function minimal(base, overrides = {}) {
  return fixture(base, ledger({
    active: [
      row(1, 'First decision.', '[owner](owner.md)'),
      row(2, 'Second decision.', '[owner](owner.md)'),
    ],
    retired: [
      row(3, 'A retired decision.', 'superseded by [#d1](#d1); [owner](owner.md)'),
    ],
    ...overrides,
  }));
}

test('a valid two-table ledger passes', (t) => {
  const base = minimal(root());
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const result = checkLedgerRouting(base);
  assert.deepEqual(result.errors, []);
  const parsed = parseDecisionLedger(fs.readFileSync(path.join(base, 'docs/reference/decisions.md'), 'utf8'));
  assert.deepEqual(parsed.active.map((item) => item.id), ['D1', 'D2']);
  assert.deepEqual(parsed.retired.map((item) => item.id), ['D3']);
  assert.deepEqual(parsed.all.map((item) => item.id), ['D1', 'D2', 'D3']);
});

test('a decision cell over 160 characters goes red', (t) => {
  const base = minimal(root(), { active: [row(1, 'x'.repeat(161), '[owner](owner.md)'), row(2, 'Second.', '[owner](owner.md)')] });
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const errors = checkLedgerRouting(base).errors;
  assert.ok(errors.some((error) => error.includes('160')), errors.join('\n'));
});

test('a fourth cell or an unescaped pipe goes red', (t) => {
  const base = minimal(root(), {
    active: [
      `| ${anchor(1)} | First | [owner](owner.md) | extra |`,
      row(2, 'Second decision.', '[owner](owner.md)'),
    ],
  });
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const errors = checkLedgerRouting(base).errors;
  assert.ok(errors.some((error) => error.includes('has 4 cells')), errors.join('\n'));
});

test('a row without a resolvable home goes red', (t) => {
  const base = minimal(root(), {
    active: [
      row(1, 'First decision.', 'owner.md'),
      row(2, 'Second decision.', '[owner](missing.md)'),
    ],
  });
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const errors = checkLedgerRouting(base).errors;
  assert.ok(errors.some((error) => error.includes('relative link')), errors.join('\n'));
});

test('a missing, duplicate, gapped, or out-of-order id goes red', (t) => {
  const cases = [
    ledger({ active: [row(2, 'Second.', '[owner](owner.md)')] }),
    ledger({ active: [row(1, 'First.', '[owner](owner.md)'), row(1, 'Again.', '[owner](owner.md)')] }),
    ledger({ active: [row(1, 'First.', '[owner](owner.md)'), row(3, 'Third.', '[owner](owner.md)')] }),
    ledger({ active: [row(2, 'Second.', '[owner](owner.md)'), row(1, 'First.', '[owner](owner.md)')] }),
    ledger({ active: [`| D1 | First. | [owner](owner.md) |`] }),
  ];
  for (const text of cases) {
    const base = fixture(root(), text);
    const errors = checkLedgerRouting(base).errors;
    assert.ok(errors.some((error) => /id|anchor|ascend|contiguous/i.test(error)), `no id error for:\n${text}\n${errors.join('\n')}`);
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test('an unanchored row and a blank-line table split go red', (t) => {
  const unanchored = fixture(root(), ledger({
    active: [row(1, 'First decision.', '[owner](owner.md)'), '| D2 | Second decision. | [owner](owner.md) |'],
  }));
  t.after(() => fs.rmSync(unanchored, { recursive: true, force: true }));
  const rowErrors = checkLedgerRouting(unanchored).errors;
  assert.ok(rowErrors.some((error) => error.includes('first cell is not')), rowErrors.join('\n'));

  const mismatch = fixture(root(), ledger({
    active: ['| <a id="d2"></a>D1 | First decision. | [owner](owner.md) |'],
  }));
  t.after(() => fs.rmSync(mismatch, { recursive: true, force: true }));
  const mismatchErrors = checkLedgerRouting(mismatch).errors;
  assert.ok(mismatchErrors.some((error) => error.includes('first cell is not')), mismatchErrors.join('\n'));

  const split = fixture(root(), ledger({
    active: [row(1, 'First decision.', '[owner](owner.md)')],
  }).replace('| <a id="d1"></a>D1 | First decision. | [owner](owner.md) |', '| <a id="d1"></a>D1 | First decision. | [owner](owner.md) |\n\n| <a id="d2"></a>D2 | Second decision. | [owner](owner.md) |'));
  t.after(() => fs.rmSync(split, { recursive: true, force: true }));
  const splitErrors = checkLedgerRouting(split).errors;
  assert.ok(splitErrors.some((error) => error.includes('second table row block')), splitErrors.join('\n'));
});

test('an Active row with a retirement patch goes red', (t) => {
  for (const marker of ['superseded by [#d2](#d2)', 'is void', 'void:', '~~gone~~']) {
    const base = minimal(root(), {
      active: [
        row(1, `First decision ${marker}.`, '[owner](owner.md)'),
        row(2, 'Second decision.', '[owner](owner.md)'),
      ],
    });
    t.after(() => fs.rmSync(base, { recursive: true, force: true }));
    const errors = checkLedgerRouting(base).errors;
    assert.ok(errors.some((error) => error.includes('retirement marker')), `${marker}: ${errors.join('\n')}`);
  }
});

test('an Active home cell with a void marker goes red', (t) => {
  const base = minimal(root(), {
    active: [
      row(1, 'First decision.', '[owner](owner.md) void:'),
      row(2, 'Second decision.', '[owner](owner.md)'),
    ],
  });
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const errors = checkLedgerRouting(base).errors;
  assert.ok(errors.some((error) => error.includes('retirement marker')), errors.join('\n'));
});

test('a third decision table or a row after See also goes red', (t) => {
  const third = minimal(root());
  t.after(() => fs.rmSync(third, { recursive: true, force: true }));
  fs.appendFileSync(path.join(third, 'docs/reference/decisions.md'), '\n## Notes\n\n| ID | One-line decision | Home |\n|---|---|---|\n| <a id="d9"></a>D9 | Extra. | [owner](owner.md) |\n');
  const thirdErrors = checkLedgerRouting(third).errors;
  assert.ok(thirdErrors.some((error) => error.includes('exactly 2') || error.includes('outside')), thirdErrors.join('\n'));

  const after = minimal(root());
  t.after(() => fs.rmSync(after, { recursive: true, force: true }));
  fs.appendFileSync(path.join(after, 'docs/reference/decisions.md'), '\n| <a id="d9"></a>D9 | Extra. | [owner](owner.md) |\n');
  const afterErrors = checkLedgerRouting(after).errors;
  assert.ok(afterErrors.some((error) => error.includes('after') || error.includes('outside')), afterErrors.join('\n'));

  const between = minimal(root());
  t.after(() => fs.rmSync(between, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(between, 'docs/reference/decisions.md'),
    fs.readFileSync(path.join(between, 'docs/reference/decisions.md'), 'utf8')
      .replace('## Superseded / Void', '## Notes\n\n| D9 | Extra. | [owner](owner.md) |\n\n## Superseded / Void'),
  );
  const betweenErrors = checkLedgerRouting(between).errors;
  assert.ok(betweenErrors.some((error) => error.includes('without')), betweenErrors.join('\n'));
});

test('a retired row without a successor anchor or void goes red', (t) => {
  const base = minimal(root(), {
    retired: [row(3, 'A retired decision.', '[owner](owner.md)')],
  });
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const errors = checkLedgerRouting(base).errors;
  assert.ok(errors.some((error) => error.includes('#d')), errors.join('\n'));
});

test('a stale successor anchor goes red', (t) => {
  const base = minimal(root(), {
    retired: [row(3, 'A retired decision.', 'superseded by [#d99](#d99); [owner](owner.md)')],
  });
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const errors = checkLedgerRouting(base).errors;
  assert.ok(errors.some((error) => error.includes('D99')), errors.join('\n'));
});

test('prose over budget or a stray patch goes red', (t) => {
  const base = minimal(root(), { intro: Array.from({ length: 14 }, (_, index) => `prose ${index + 1}`).join('\n') });
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const errors = checkLedgerRouting(base).errors;
  assert.ok(errors.some((error) => error.includes('prose')), errors.join('\n'));

  const patch = minimal(root(), { tail: '- **D99** a tail patch' });
  t.after(() => fs.rmSync(patch, { recursive: true, force: true }));
  const patchErrors = checkLedgerRouting(patch).errors;
  assert.ok(patchErrors.some((error) => error.includes('D99')), patchErrors.join('\n'));
});

test('a file over the byte cap goes red', (t) => {
  const base = minimal(root());
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  fs.appendFileSync(path.join(base, 'docs/reference/decisions.md'), `${'x'.repeat(20_000)}\n`);
  const errors = checkLedgerRouting(base).errors;
  assert.ok(errors.some((error) => error.includes('bytes')), errors.join('\n'));
});

test('docs-links resolves #d anchors and rejects a stale one', (t) => {
  const base = fixture(root(), ledger({
    active: [row(1, 'First decision.', '[owner](owner.md)')],
  }));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  write(base, 'docs/reference/anchors.md', '# Anchors\n\n- [good](decisions.md#d1)\n');
  assert.deepEqual(checkDocsLinks(base).errors, []);
  write(base, 'docs/reference/anchors.md', '# Anchors\n\n- [bad](decisions.md#d999)\n');
  const errors = checkDocsLinks(base).errors;
  assert.ok(errors.some((error) => error.includes('#d999')), errors.join('\n'));
});
