import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendRows,
  findBlockRow,
  hasBlockRow,
  hasPatchContent,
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

test('a flow root is rejected instead of being appended to', () => {
  assert.throws(() => appendRows('[ { id: locale } ]\n', '- id: x\n'), /flow array/);
  assert.equal(findBlockRow('[ { id: workspace-controller } ]\n', 'workspace-controller').unsupported, 'flow-style root array');
});

test('appendRows removes the template [] and keeps comments', () => {
  const patch = '# profile patch\n[]\n';
  const next = appendRows(patch, '- id: locale\n  config:\n    preference: zh');
  assert.doesNotMatch(next, /^\[\]$/m);
  assert.match(next, /# profile patch/);
  assert.match(next, /- id: locale/);
});

test('hasBlockRow and hasPatchContent ignore comments and []', () => {
  assert.equal(hasBlockRow('# comment\n[]\n', 'locale'), false);
  assert.equal(hasPatchContent('# comment\n[]\n'), false);
  assert.equal(hasPatchContent('- id: locale\n'), true);
});
