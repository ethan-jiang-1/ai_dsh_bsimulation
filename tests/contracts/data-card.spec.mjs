import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../helpers/run.mjs';

const CARD = fs.readFileSync(path.join(ROOT, 'docs/architecture/data-and-storage.md'), 'utf8');

const COLUMNS = [
  'Fact',
  'Owner',
  'Authority',
  'Source',
  'Mechanism/path',
  'Scope/key',
  'Readers',
  'Writers',
  'Rebuildability',
  'Retention/deletion',
];

test('every card table carries the ten per-fact columns', () => {
  const headers = CARD.split('\n').filter((line) => line.trim().startsWith('| Fact |'));
  assert.equal(headers.length, 2, `expected two per-fact tables, found ${headers.length}`);
  for (const header of headers) {
    const cells = header.split('|').map((cell) => cell.trim()).filter(Boolean);
    assert.deepEqual(cells, COLUMNS, `card header is not the ten-column contract: ${header}`);
  }
});

test('the retired layer taxonomies are gone', () => {
  assert.doesNotMatch(CARD, /six data layers/i);
  assert.doesNotMatch(CARD, /\bP2\b|\bP4\b|H-plane/);
  assert.doesNotMatch(CARD, /6\s*\+\s*2/);
});

test('a run fact names an authority and a deletion instruction', () => {
  const rows = CARD.split('\n').filter((line) => /^\| `?(phase|identity|deliverables)/.test(line));
  assert.ok(rows.length >= 2, 'the run table lost its facts');
  for (const row of rows) {
    const cells = row.split('|').map((cell) => cell.trim());
    assert.ok(cells.length >= 11, `row has too few cells: ${row}`);
    assert.ok(cells[2].length > 0, `row has no owner: ${row}`);
    assert.ok(cells[3].length > 0, `row has no authority: ${row}`);
    assert.ok(cells[10].length > 0, `row has no retention/deletion: ${row}`);
  }
});
