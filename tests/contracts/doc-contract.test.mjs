import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GATES, phaseGates } from '../../packages/bizsim-pack/src/lib/check.mjs';

const root = path.resolve(new URL('../..', import.meta.url).pathname);

function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function gateList(text) {
  const match = text.match(/--gate <([^>]+)>/);
  assert.ok(match, 'documented --gate list is missing');
  return match[1].split('|').map((name) => name.trim()).filter(Boolean);
}

function advanceMatrix(text) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^##\s+Advance gates/i.test(line.trim()));
  assert.ok(start >= 0, 'docs/design/50-run-state.md lost its Advance gates section');
  const table = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) break;
    if (lines[i].trim().startsWith('|')) table.push(lines[i]);
  }
  const rows = table.filter((line) => !/^\|[\s:|-]+\|$/.test(line.trim())).slice(1);
  const matrix = {};
  for (const row of rows) {
    const [target, quick, long] = cells(row);
    const phases = target.replaceAll('`', '');
    const parse = (value) => value.split('+').map((name) => name.replaceAll('`', '').trim()).filter(Boolean);
    matrix[phases] = { quick_review: parse(quick), stress_test: parse(long), decision_review: parse(long) };
  }
  return matrix;
}

test('every documented --gate list equals GATES', () => {
  for (const rel of ['packages/bizsim-pack/workspace/AGENTS.md', 'docs/design/50-run-state.md']) {
    assert.deepEqual(gateList(read(rel)), GATES, `${rel} documents a different gate list`);
  }
});

test('the documented advance matrix equals phaseGates', () => {
  const matrix = advanceMatrix(read('docs/design/50-run-state.md'));
  assert.deepEqual(Object.keys(matrix).sort(), ['closed', 'reviewed', 'simulated', 'validated']);
  for (const [target, typed] of Object.entries(matrix)) {
    for (const runType of ['quick_review', 'stress_test', 'decision_review']) {
      assert.deepEqual(
        typed[runType],
        phaseGates(runType, target),
        `${runType} -> ${target} differs between docs/design/50 and check.mjs`,
      );
    }
  }
});
