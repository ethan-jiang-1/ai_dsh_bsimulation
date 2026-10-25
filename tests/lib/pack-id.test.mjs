import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compareAgentPack, packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.mjs';

const PACK = path.resolve(new URL('../..', import.meta.url).pathname, 'packages/bizsim-pack');

function copyPack() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-id-'));
  for (const rel of ['package.json', 'cordis.patch.yml', 'presets', 'workspace', 'src', 'scripts']) {
    fs.cpSync(path.join(PACK, rel), path.join(root, rel), { recursive: true });
  }
  return root;
}

test('pack identity is deterministic over the agent surface', () => {
  const root = copyPack();
  const first = packIdentity(root);
  const second = packIdentity(root);
  assert.equal(first.name, 'dsh-bizsim-pack');
  assert.match(first.version, /^\d+\.\d+\.\d+/);
  assert.match(first.digest, /^[a-f0-9]{64}$/);
  assert.deepEqual(second, first);
});

test('a skill or template change moves the digest, a README change does not', () => {
  const root = copyPack();
  const before = packIdentity(root);
  fs.appendFileSync(path.join(root, 'presets/lead/skills/intake/SKILL.md'), '\nchanged\n');
  const afterSkill = packIdentity(root);
  assert.notEqual(afterSkill.digest, before.digest);
  const beforeLib = packIdentity(root).digest;
  fs.appendFileSync(path.join(root, 'src/lib/state.mjs'), '\n// identity check\n');
  const afterLib = packIdentity(root).digest;
  assert.notEqual(afterLib, beforeLib);
  fs.writeFileSync(path.join(root, 'README.md'), 'not part of the surface\n');
  assert.equal(packIdentity(root).digest, afterLib);
});

test('compareAgentPack distinguishes match, mismatch, and unpinned', () => {
  const current = { name: 'dsh-bizsim-pack', version: '0.1.0', digest: 'a'.repeat(64) };
  assert.equal(compareAgentPack({ ...current }, current).status, 'match');
  assert.equal(compareAgentPack({ ...current, version: '0.2.0' }, current).status, 'mismatch');
  assert.equal(compareAgentPack(undefined, current).status, 'unpinned');
});
