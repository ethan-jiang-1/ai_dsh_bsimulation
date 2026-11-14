import test from 'node:test';
import assert from 'node:assert/strict';
import { checkDocumentOnly, violationsIn } from '../../checks/gates/document-only.mjs';
import { ROOT } from '../helpers/run.mjs';

test('a table-row scan in a gate is named', () => {
  const source = "export function checkX(text) {\n  if (!text.split('\\n').some((l) => l.trim().startsWith('|'))) return;\n}\n";
  assert.match(violationsIn(source, 'gates/x.mjs').join('; '), /table-row scan/);
});

test('a heading scan in a gate is named', () => {
  const source = "const H = /^##\\s+(.+)$/;\n";
  assert.match(violationsIn(source, 'gates/x.mjs').join('; '), /heading scan/);
});

test('a structural has() needle is named', () => {
  assert.match(violationsIn("has(text, '## Core conclusion')", 'gates/x.mjs').join('; '), /structural has\(\)/);
});

test('iterating a section body for content is allowed', () => {
  const source = "export function checkX(text) {\n  for (const line of text.split('\\n')) {\n    if (line.startsWith('- ')) continue;\n  }\n}\n";
  assert.deepEqual(violationsIn(source, 'gates/x.mjs'), []);
});

test('the real gates read structure through the grammar', () => {
  assert.deepEqual(checkDocumentOnly(ROOT).errors, []);
});
