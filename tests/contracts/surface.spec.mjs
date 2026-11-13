import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { at } from '../helpers/paths.mjs';
import { surfaceDiff, surfaceOf } from '../../checks/evidence/surface.mjs';

const SNAPSHOT = at('snapshots/surface/assembled.json');
const PACK = at('packages/bizsim-pack');

function read() {
  return JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8'));
}

test('the recorded surface matches the pack the tarball ships', () => {
  const snapshot = read();
  const surface = surfaceOf({ packRoot: PACK });
  assert.equal(snapshot.format, 1);
  assert.deepEqual(snapshot.pack, surface.pack, 'pack identity changed; re-record the surface');
  assert.deepEqual(snapshot.client, surface.client, 'the client inject list changed');
  assert.deepEqual(snapshot.presets, surface.presets, 'a preset patch or a skill description changed');
});

test('the recorded composition is the clean install, not an empty shell', () => {
  const snapshot = read();
  assert.ok(snapshot.host.version, 'the host version is pinned in the snapshot');
  assert.ok(snapshot.composition.ids.length > 100, 'the dump-config rows are part of the surface');
  for (const id of ['preset-lead', 'preset-analyst', 'preset-critic', 'preset-panelist', 'preset-validator', 'bizsim-hitl-answerer']) {
    assert.ok(snapshot.composition.ids.includes(id), `composition lost ${id}`);
  }
});

test('the diff names the part that moved, so a review is not a wall of JSON', () => {
  const snapshot = read();
  const changedSkill = structuredClone(snapshot);
  changedSkill.presets.lead.skills[0].description = 'Use a different instruction.';
  assert.match(surfaceDiff(snapshot, changedSkill).join('\n'), /preset lead: skill catalog changed/);

  const changedPatch = structuredClone(snapshot);
  changedPatch.presets.analyst.patch += '\n# moved\n';
  assert.match(surfaceDiff(snapshot, changedPatch).join('\n'), /preset analyst: patch text changed/);

  const changedRows = structuredClone(snapshot);
  changedRows.composition.ids.push('tool-unexpected');
  assert.match(surfaceDiff(snapshot, changedRows).join('\n'), /runtime composition changed/);

  assert.deepEqual(surfaceDiff(snapshot, read()), []);
});
