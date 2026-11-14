import test from 'node:test';
import assert from 'node:assert/strict';
import { ALLOW, checkDocumentOnly, scannedFiles, violationsIn } from '../../checks/gates/document-only.mjs';
import { ROOT } from '../helpers/run.mjs';

test('a table-row scan in any src/lib module is named', () => {
  const source = "export function checkX(text) {\n  if (!text.split('\\n').some((l) => l.trim().startsWith('|'))) return;\n}\n";
  assert.match(violationsIn(source, 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /table-row scan/);
  assert.match(violationsIn("const cells = line.split('|');\n", 'packages/bizsim-pack/src/lib/decisions.mjs').join('; '), /table-row scan/);
});

test('a heading scan in any src/lib module is named', () => {
  assert.match(violationsIn('const H = /^##\\s+(.+)$/;\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/);
  assert.match(violationsIn('const H = /^#{1,6}\\s+(.+)$/;\n', 'packages/bizsim-pack/src/lib/gates/panel.mjs').join('; '), /heading scan/);
});

test('a key-line or verdict regex in any src/lib module is named', () => {
  assert.match(violationsIn('const m = /^\\s*-\\s*([^:]+):\\s*(.*)$/.exec(line);\n', 'packages/bizsim-pack/src/lib/gates/panel.mjs').join('; '), /key-line scan/);
  assert.match(violationsIn('const v = text.match(/validation_verdict:\\s*(\\S+)/i);\n', 'packages/bizsim-pack/src/lib/decisions.mjs').join('; '), /verdict regex/);
});

test('a structural has() needle is named', () => {
  assert.match(violationsIn("has(text, '## Core conclusion')", 'packages/bizsim-pack/src/lib/gates/x.mjs').join('; '), /structural has\(\)/);
});

test('iterating a section body for content is allowed', () => {
  const source = "export function checkX(text) {\n  for (const line of text.split('\\n')) {\n    if (line.startsWith('- ')) continue;\n  }\n}\n";
  assert.deepEqual(violationsIn(source, 'packages/bizsim-pack/src/lib/gates/x.mjs'), []);
});

test('document-only scans all of src/lib with an empty allowlist', () => {
  assert.deepEqual(ALLOW, {});
  const files = scannedFiles(ROOT);
  assert.ok(files.some((rel) => rel.endsWith('/decisions.mjs')), 'must scan non-gate src/lib modules');
  assert.ok(files.some((rel) => rel.endsWith('/gates/panel.mjs')), 'must scan gate modules');
  assert.deepEqual(checkDocumentOnly(ROOT).errors, []);
});
