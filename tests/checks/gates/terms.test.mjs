import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from '../../helpers/run.mjs';
import { REGISTERED_TERMS, RETIRED_TERMS, checkTerms, retiredHits } from '../../../checks/terms.mjs';

function fixture({ bad = '', policy = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-terms-'));
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs', 'CONTEXT.md'),
    `# Glossary\n\n${REGISTERED_TERMS.map((term) => `| ${term} | x |`).join('\n')}\n`);
  fs.writeFileSync(path.join(root, 'docs', 'page.md'),
    `${bad}${policy ? ' <!-- term-policy: register -->' : ''}\n`);
  return root;
}

test('a retired word in a live carrier fails the scan', () => {
  const root = fixture({ bad: 'A DSH-native plugin product ships here.\n' });
  const result = checkTerms(root);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), /retired term "plugin product"/);
});

test('the retirement register line is the one allowed spelling', () => {
  const root = fixture({ bad: 'Retired: plugin product.', policy: true });
  assert.deepEqual(checkTerms(root).errors, []);
});

test('a missing registered term fails the ledger check', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-terms-'));
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs', 'CONTEXT.md'), '# Glossary\n');
  const result = checkTerms(root);
  assert.ok(result.errors.some((error) => error.includes('is missing from the ledger')));
});

test('retiredHits ignores the marker and reports the line', () => {
  assert.deepEqual(retiredHits('plugin product'), [{ term: 'plugin product', line: 1, text: 'plugin product' }]);
  assert.deepEqual(retiredHits('plugin product <!-- term-policy -->'), []);
});

test('every word the gate retires is spelled out in the register', () => {
  const ledger = fs.readFileSync(path.join(ROOT, 'docs/CONTEXT.md'), 'utf8');
  const line = ledger.split('\n').find((row) => row.includes('term-policy: retirement register'));
  assert.ok(line, 'docs/CONTEXT.md has no retirement-register line');
  const missing = RETIRED_TERMS.filter((term) => !line.toLowerCase().includes(term));
  assert.deepEqual(missing, [], `the gate retires words the register never names: ${missing.join(', ')}`);
});

test('the repository is green', () => {
  assert.deepEqual(checkTerms(ROOT).errors, []);
});
