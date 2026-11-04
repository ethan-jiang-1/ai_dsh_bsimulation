import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LIB = new URL('../../../packages/bizsim-pack/src/lib/case-adopt.mjs', import.meta.url);

function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-case-adopt-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fixture() {
  const base = tmp();
  const source = path.join(base, 'source');
  fs.mkdirSync(source, { recursive: true });
  fs.writeFileSync(path.join(source, 'state.json'), '{"run_id":"case-old"}\n');
  fs.mkdirSync(path.join(source, 'logs'), { recursive: true });
  const runs = path.join(base, 'runs');
  fs.mkdirSync(runs);
  return { base, source, runs, target: path.join(runs, 'case-old') };
}

test('a throwing copy leaves no target and no staging directory', async () => {
  const { copyCaseInto } = await import(LIB.href);
  const { source, runs, target } = fixture();
  assert.throws(
    () => copyCaseInto(source, target, { cp: () => { throw new Error('copy failed'); } }),
    /copy failed/,
  );
  assert.equal(fs.existsSync(target), false);
  assert.deepEqual(fs.readdirSync(runs), [], 'staging must be removed');
});

test('a copy that does not match the source leaves no target', async () => {
  const { copyCaseInto } = await import(LIB.href);
  const { source, runs, target } = fixture();
  assert.throws(() => copyCaseInto(source, target, { cp: () => {} }), /copy verification failed/);
  assert.equal(fs.existsSync(target), false);
  assert.deepEqual(fs.readdirSync(runs), []);
});

test('a successful copy writes the migration record before the rename', async () => {
  const { copyCaseInto } = await import(LIB.href);
  const { source, runs, target } = fixture();
  let renamedWithRecord = false;
  const result = copyCaseInto(source, target, {
    rename: (from, to) => {
      renamedWithRecord = fs.existsSync(path.join(from, 'logs', 'migration.json'));
      fs.renameSync(from, to);
    },
  });
  assert.equal(result, undefined);
  assert.equal(renamedWithRecord, true, 'the migration record must be inside staging before rename');
  assert.ok(fs.existsSync(path.join(target, 'state.json')));
  const record = JSON.parse(fs.readFileSync(path.join(target, 'logs', 'migration.json'), 'utf8'));
  assert.equal(record.migrated_from, source);
  assert.deepEqual(fs.readdirSync(runs).filter((name) => name.startsWith('.adopt-')), []);
});

test('an occupied target is refused before any staging write', async () => {
  const { copyCaseInto } = await import(LIB.href);
  const { source, runs, target } = fixture();
  fs.mkdirSync(target);
  fs.writeFileSync(path.join(target, 'keep.txt'), 'keep\n');
  assert.throws(() => copyCaseInto(source, target), /target already exists/);
  assert.deepEqual(fs.readdirSync(runs).sort(), ['case-old']);
  assert.equal(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8'), 'keep\n');
});
