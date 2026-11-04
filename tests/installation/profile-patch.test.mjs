import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findBlockRow,
  hasBlockRow,
} from '../../packages/bizsim-pack/scripts/bsim/profile-patch.mjs';

const base = '[]\n';

test('a quoted workspace row is found without appending a duplicate', () => {
  const patch = `${base}- id: "workspace-controller"\n  name: "@deepseek-ai/dsh-api-workspace-controller"\n  config:\n    documentsDirectory: "/tmp/docs"\n`;
  const row = findBlockRow(patch, 'workspace-controller');
  assert.equal(row.found, true);
  assert.equal(row.unsupported, null);
  assert.equal(row.disabled, false);
  assert.equal(row.documentsDirectory, '/tmp/docs');
});

test('a row without documentsDirectory is found but unusable', () => {
  const row = findBlockRow('- id: workspace-controller\n', 'workspace-controller');
  assert.equal(row.found, true);
  assert.equal(row.documentsDirectory, null);
});

test('a disabled row reports disabled without confusing another row documentsDirectory', () => {
  const patch = [
    '- id: workspace-controller',
    '  disabled: true',
    '- id: other',
    '  config:',
    '    documentsDirectory: /tmp/other',
    '',
  ].join('\n');
  const row = findBlockRow(patch, 'workspace-controller');
  assert.equal(row.found, true);
  assert.equal(row.disabled, true);
  assert.equal(row.documentsDirectory, null);
});

test('hasBlockRow ignores comments and []', () => {
  assert.equal(hasBlockRow('# comment\n[]\n', 'locale'), false);
  assert.equal(hasBlockRow('- id: locale\n', 'locale'), true);
});
