import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { insidePath, assertCaseTarget, assertContainedPath } from '../../../packages/bizsim-pack/src/lib/paths.mjs';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { freezeTraceSummary, writeTrace } from '../../../packages/bizsim-pack/src/lib/trace.mjs';
import { writeAtomic } from '../../../packages/bizsim-pack/src/lib/write.mjs';
import { tempDir } from '../../helpers/paths.mjs';
import { BP } from '../../helpers/paths.mjs';

function scratch() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-path-'));
}

test('G17: containment is decided on segments, not a string prefix', () => {
  const root = scratch();
  const inside = path.join(root, 'a', 'b');
  const sibling = path.join(root, 'a', 'bc');
  fs.mkdirSync(inside, { recursive: true });
  fs.mkdirSync(sibling, { recursive: true });
  assert.equal(insidePath(inside, path.join(inside, 'c.md')), true);
  assert.equal(insidePath(inside, inside), true);
  assert.equal(insidePath(inside, path.join(sibling, 'c.md')), false, 'a sibling prefix is outside');
  assert.equal(insidePath(inside, path.join(inside, '..', 'escape.md')), false, 'a parent walk is outside');
  fs.rmSync(root, { recursive: true, force: true });
});

test('G18: a symlink that leaves the case root is outside', () => {
  const root = scratch();
  const caseDir = path.join(root, 'case');
  const outside = path.join(root, 'outside');
  fs.mkdirSync(caseDir);
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(caseDir, 'link'));
  assert.equal(insidePath(caseDir, path.join(caseDir, 'link', 'x.md')), false);
  fs.rmSync(root, { recursive: true, force: true });
});

test('G17: a run-set root is not a case target', () => {
  const root = scratch();
  const runs = path.join(root, 'runs');
  const leaf = path.join(runs, 'case-x');
  fs.mkdirSync(leaf, { recursive: true });
  assert.throws(() => assertCaseTarget(runs), /\bG17\b.*(run-set|case leaf)/);
  assert.equal(assertCaseTarget(leaf), path.resolve(leaf));
  fs.rmSync(root, { recursive: true, force: true });
});

test('G17/G18/G19: assertContainedPath and writeAtomic surface rule ids and clean temps on failure', () => {
  const root = scratch();
  const caseDir = path.join(root, 'case');
  const outside = path.join(root, 'outside');
  fs.mkdirSync(caseDir);
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(caseDir, 'link'));

  assert.throws(() => assertContainedPath(caseDir, path.join(outside, 'x.md')), /\bG17\b/);
  assert.throws(() => assertContainedPath(caseDir, path.join(caseDir, 'link', 'x.md')), /\bG18\b/);

  const target = path.join(caseDir, 'doc.md');
  writeAtomic(caseDir, target, 'v1\n');
  assert.equal(fs.readFileSync(target, 'utf8'), 'v1\n');

  assert.throws(
    () => writeAtomic(caseDir, target, 'v2\n', {
      rename() {
        throw new Error('disk full');
      },
    }),
    /\bG19\b.*disk full/,
  );
  assert.equal(fs.readFileSync(target, 'utf8'), 'v1\n');
  assert.deepEqual(fs.readdirSync(caseDir).filter((name) => name.endsWith('.tmp')), []);
  fs.rmSync(root, { recursive: true, force: true });
});

test('G18: dangling symlinks, lexical .. across symlinks, and symlink loops never bypass containment', () => {
  const root = scratch();
  const caseDir = path.join(root, 'case');
  const outside = path.join(root, 'outside');
  fs.mkdirSync(path.join(caseDir, 'deliverables'), { recursive: true });
  fs.mkdirSync(outside, { recursive: true });

  // C1.1: dangling symlink pointing to a non-existent path outside the case
  fs.symlinkSync(path.join(outside, 'missing-secret.md'), path.join(caseDir, 'deliverables', 'dangling.md'));
  fs.symlinkSync(path.join(outside, 'missing-dir'), path.join(caseDir, 'dangling_dir'));
  assert.equal(insidePath(caseDir, path.join(caseDir, 'deliverables', 'dangling.md')), false);
  assert.equal(insidePath(caseDir, path.join(caseDir, 'dangling_dir', 'secret.md')), false);
  assert.throws(() => assertContainedPath(caseDir, 'deliverables/dangling.md'), /\bG18\b/);
  assert.throws(() => assertContainedPath(caseDir, 'dangling_dir/secret.md'), /\bG18\b/);

  // Intra-case dangling symlink stays inside when symlinks are allowed, fails G18 when rejectSymlinks: true
  fs.symlinkSync('real-missing.md', path.join(caseDir, 'deliverables', 'intra.md'));
  assert.equal(insidePath(caseDir, path.join(caseDir, 'deliverables', 'intra.md')), true);
  assert.equal(assertContainedPath(caseDir, 'deliverables/intra.md').rel, 'deliverables/real-missing.md');
  assert.throws(() => assertContainedPath(caseDir, 'deliverables/intra.md', { rejectSymlinks: true }), /\bG18\b/);

  // Symlink cycle terminates cleanly with G18
  fs.symlinkSync('loop_b', path.join(caseDir, 'loop_a'));
  fs.symlinkSync('loop_a', path.join(caseDir, 'loop_b'));
  assert.throws(() => assertContainedPath(caseDir, 'loop_a'), /\bG18\b/);

  // C1.2: lexical .. collapse must not skip an interior escaping symlink, while .. escape is G17
  fs.symlinkSync(outside, path.join(caseDir, 'escape_real'));
  assert.throws(() => assertContainedPath(caseDir, 'escape_real/../deliverables/ok.md', { rejectSymlinks: true }), /\bG18\b/);
  assert.throws(() => assertContainedPath(caseDir, 'escape_real/../deliverables/ok.md'), /\bG18\b/);
  assert.throws(() => assertContainedPath(caseDir, '../escape.md'), /\bG17\b/);
  assert.equal(assertContainedPath(caseDir, 'deliverables/../ok.md').rel, 'ok.md');

  fs.rmSync(root, { recursive: true, force: true });
});

test('G18: writeTrace and freezeTraceSummary refuse symlinked targets inside a case', () => {
  const root = scratch();
  const runDir = path.join(root, 'runs', 'case-trace');
  const outside = path.join(root, 'outside-logs');
  const fakeHome = path.join(root, 'dsh-home');
  const sessionDir = path.join(fakeHome, 'sessions', '--test--', 'session-trace-1');
  fs.mkdirSync(outside, { recursive: true });
  fs.mkdirSync(sessionDir, { recursive: true });
  fs.writeFileSync(
    path.join(sessionDir, 'session.v4.jsonl'),
    `${JSON.stringify({ seq: 1, type: 'session/created', ts: '2026-11-14T00:00:00Z', data: { agentPreset: 'bizsim:lead' } })}\n`,
    'utf8',
  );
  initRun({ runDir, bpPath: BP, runType: 'quick_review' });
  mutateState(runDir, (draft) => {
    draft.session_id = 'session-trace-1';
  });

  fs.rmSync(path.join(runDir, 'logs'), { recursive: true, force: true });
  fs.symlinkSync(outside, path.join(runDir, 'logs'));
  const previous = process.env.DSH_HOME;
  process.env.DSH_HOME = fakeHome;
  try {
    assert.throws(() => freezeTraceSummary(runDir), /\bG18\b/);
    assert.deepEqual(fs.readdirSync(outside), [], 'freezeTraceSummary must not write outside runDir');
    fs.symlinkSync(path.join(outside, 'TRACE.md'), path.join(runDir, 'TRACE.md'));
    assert.throws(() => writeTrace(runDir), /\bG18\b/);
  } finally {
    if (previous === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previous;
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('assertContainedPath rejects a non-string and a NUL-bearing target', () => {
  const root = tempDir('bsim-paths-');
  assert.throws(() => assertContainedPath(root, 42), /G17|not a path/);
  assert.throws(() => assertContainedPath(root, 'a\0b'), /G17|not a path/);
  assert.doesNotThrow(() => assertContainedPath(root, 'a/b.md'));
});
