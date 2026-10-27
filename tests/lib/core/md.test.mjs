import test from 'node:test';
import assert from 'node:assert/strict';
import { headerValue, sectionBody, sectionTable, splitRow } from '../../../packages/bizsim-pack/src/lib/md.mjs';

test('splitRow keeps an escaped pipe inside its cell', () => {
  assert.deepEqual(splitRow('| a | b \\| c | d |'), ['a', 'b \\| c', 'd']);
});

test('sectionTable reads a heading table and ignores a later one', () => {
  const text = '# X\n\n## Items\n\n| id | value |\n|---|---|\n| A | 1 |\n\n## Other\n\n| id |\n|---|\n| B |\n';
  const table = sectionTable(text, 'Items');
  assert.deepEqual(table.headers, ['id', 'value']);
  assert.deepEqual(table.data, [['A', '1']]);
});

test('sectionTable tolerates CRLF and returns null without a table', () => {
  const text = '## Items\r\n\r\n| id | value |\r\n|---|---|\r\n| A | 1 |\r\n';
  const table = sectionTable(text, 'Items');
  assert.deepEqual(table.data, [['A', '1']]);
  assert.equal(sectionTable('# X\n\nno table here\n', 'Items'), null);
});

test('sectionBody stops at the next H2 and is case-insensitive', () => {
  const text = '# X\n\n## Decision question\n\nQ1\n\nQ2\n\n## Next\n\nignored\n';
  assert.equal(sectionBody(text, 'decision question'), 'Q1\n\nQ2');
  assert.equal(sectionBody(text, 'Missing'), null);
  assert.equal(sectionBody('## Empty\n\n## Next\n', 'Empty'), '');
});

test('headerValue reads a dashed header and returns null when absent', () => {
  const text = '- schema: 1\n- Question: adopted\n';
  assert.equal(headerValue(text, 'schema'), '1');
  assert.equal(headerValue(text, 'question'), 'adopted');
  assert.equal(headerValue(text, 'missing'), null);
});
