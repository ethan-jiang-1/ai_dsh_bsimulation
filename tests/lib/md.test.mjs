import test from 'node:test';
import assert from 'node:assert/strict';
import { sectionTable, splitRow } from '../../packages/bizsim-pack/src/lib/md.mjs';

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
