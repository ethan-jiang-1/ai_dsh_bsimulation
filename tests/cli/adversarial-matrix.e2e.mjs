import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { COMMANDS } from '../../packages/bizsim-pack/scripts/bsim/cli.mjs';
import { CORRUPT_JSON, createAdversarialWorld } from '../helpers/adversarial.mjs';
import { bsim } from '../helpers/run.mjs';

test('auto-enumerated CLI COMMANDS reject hostile targets without touching outside or ambient canaries', () => {
  const world = createAdversarialWorld();
  const snap = world.snapshot();

  const emptyHome = path.join(world.root, 'empty-home');
  fs.mkdirSync(emptyHome, { recursive: true });
  const freshWs = path.join(world.root, 'fresh-ws');
  fs.mkdirSync(freshWs, { recursive: true });
  const corruptRun = path.join(world.root, 'corrupt-ws', 'runs', 'case-corrupt');
  fs.mkdirSync(corruptRun, { recursive: true });
  fs.writeFileSync(path.join(corruptRun, 'state.json'), '{"run_id":', 'utf8');

  const validTar = path.join(world.root, 'export-seed.tar');
  assert.equal(bsim(['export', world.runDir, '--out', validTar]).status, 0);

  const env = {
    DSH_HOME: world.ambientHome,
    BSIM_HOME: world.ambientHome,
    BSIM_WORKSPACE: world.ambientWs,
  };

  /** Explicit hostile test vector per registered CLI command. Adding a command requires classifying it here. */
  const HOSTILE_VECTORS = {
    init: [['init', '--workspace', path.join(world.ambientHome, 'sessions')]],
    setup: [['setup', '--workspace', path.join(world.ambientHome, 'sessions'), '--home', emptyHome]],
    doctor: [['doctor', '--home', emptyHome, '--no-port']],
    clean: [['clean', '--yes']],
    uninstall: [['uninstall']],
    status: [['status', corruptRun]],
    digest: [['digest', '--workspace', world.runsFileWs]],
    list: [['list', '--workspace', world.runsSymlinkWs]],
    index: [['index', '--workspace', world.runsSymlinkWs]],
    calc: [['calc', corruptRun]],
    check: [['check', corruptRun, '--gate', 'all']],
    brief: [['brief', corruptRun, '--read']],
    pack: [['pack', world.runDir, '--out', path.join(world.linkParent, 'pack.md')]],
    advance: [['advance', corruptRun, '--to', 'framed']],
    decide: [['decide', corruptRun, '--type', 'frame_run', '--option', 'confirm']],
    block: [['block', corruptRun, '--reason', 'hostile']],
    rerun: [['rerun', corruptRun]],
    research: [['research', 'plan', corruptRun, '--file', path.join(world.outsideDir, 'missing.json')]],
    session: [['session', corruptRun, '--id', 'sess-1']],
    feedback: [['feedback', corruptRun, '--to', 'basis', '--note', 'hostile']],
    trace: [['trace', corruptRun]],
    publish: [['publish', corruptRun, '--summary', 'hostile']],
    'accept-pack': [['accept-pack', corruptRun]],
    'migrate-case': [['migrate-case', world.linkCase, path.join(freshWs, 'runs', 'case-migrated')]],
    export: [['export', world.runDir, '--out', path.join(world.linkParent, 'out.tar')]],
    import: [['import', validTar, path.join(world.linkParent, 'runs', 'case-imported')]],
    archive: [['archive', '--yes'], ['archive', world.linkCase, '--yes']],
    restore: [['restore'], ['restore', world.linkCase]],
    purge: [['purge', '--id', 'case-run', '--yes']],
    adopt: [['adopt', world.runDir, '--workspace', world.linkParent]],
    start: [['start', '--workspace', world.runsSymlinkWs, '--home', emptyHome, '--dry-run']],
  };

  assert.deepEqual(
    Object.keys(HOSTILE_VECTORS).sort(),
    Object.keys(COMMANDS).sort(),
    'every registered CLI command in COMMANDS must have an adversarial vector',
  );

  for (const [name, invocations] of Object.entries(HOSTILE_VECTORS)) {
    for (const argv of invocations) {
      const res = bsim(argv, env);
      assert.notEqual(res.status, 0, `${name} (${argv.join(' ')}) must fail closed on hostile input`);
      world.assertIntact(snap, `CLI ${name} (${argv.join(' ')})`);
    }
  }
  assert.equal(fs.existsSync(path.join(freshWs, 'runs')), false, 'refused migrate-case must not create target runs/');
});

test('sibling command families enforce symmetric refusal matrices and leave canaries intact', () => {
  const world = createAdversarialWorld();
  const snap = world.snapshot();

  const validTar = path.join(world.root, 'sibling-seed.tar');
  assert.equal(bsim(['export', world.runDir, '--out', validTar]).status, 0);

  // 1. archive vs restore vs purge on symlinked/non-dir/.archive symlink
  const archRes = bsim(['archive', world.linkCase, '--yes']);
  const restRes = bsim(['restore', world.linkCase]);
  const purgeRes = bsim(['purge', world.linkCase, '--id', 'case-run', '--yes']);
  assert.notEqual(archRes.status, 0);
  assert.notEqual(restRes.status, 0);
  assert.notEqual(purgeRes.status, 0);
  assert.match(archRes.stderr, /symlink/i);

  const archLinkWs = path.join(world.root, 'arch-link-ws');
  fs.mkdirSync(path.join(archLinkWs, 'runs'), { recursive: true });
  const linkArchive = path.join(archLinkWs, 'runs', '.archive');
  fs.symlinkSync(world.outsideDir, linkArchive, 'dir');
  assert.notEqual(bsim(['restore', path.join(linkArchive, 'case-run')]).status, 0);
  assert.notEqual(bsim(['purge', path.join(linkArchive, 'case-run'), '--id', 'case-run', '--yes']).status, 0);

  // 2. adopt vs migrate-case vs import on symlinked workspace/parent and protected home/pack
  const protectedTarget = path.join(world.ambientHome, 'bizsim', 'case-illegal');
  const freshWs = path.join(world.root, 'sibling-fresh-ws');
  fs.mkdirSync(freshWs, { recursive: true });
  for (const [label, argv] of [
    ['adopt symlink parent', ['adopt', world.runDir, '--workspace', world.linkParent]],
    ['adopt symlink source', ['adopt', world.linkCase, '--workspace', freshWs]],
    ['migrate-case symlink parent', ['migrate-case', world.runDir, path.join(world.linkParent, 'runs', 'case-m')]],
    ['migrate-case symlink source', ['migrate-case', world.linkCase, path.join(freshWs, 'runs', 'case-m')]],
    ['import symlink parent', ['import', validTar, path.join(world.linkParent, 'runs', 'case-i')]],
    ['migrate-case protected root', ['migrate-case', world.runDir, protectedTarget]],
    ['import protected root', ['import', validTar, protectedTarget]],
  ]) {
    const r = bsim(argv, { DSH_HOME: world.ambientHome, BSIM_HOME: world.ambientHome });
    assert.notEqual(r.status, 0, `${label} must refuse`);
  }
  assert.equal(fs.existsSync(path.join(freshWs, 'runs')), false);

  // 3. export vs pack --out on in-case target, symlinked leaf, and symlinked parent
  for (const [label, argv] of [
    ['export inside case', ['export', world.runDir, '--out', path.join(world.runDir, 'leak.tar')]],
    ['pack inside case', ['pack', world.runDir, '--out', path.join(world.runDir, 'leak.md')]],
    ['export symlink leaf', ['export', world.runDir, '--out', world.danglingLeaf]],
    ['pack symlink leaf', ['pack', world.runDir, '--out', world.danglingLeaf]],
    ['export symlink parent', ['export', world.runDir, '--out', path.join(world.linkParent, 'out.tar')]],
    ['pack symlink parent', ['pack', world.runDir, '--out', path.join(world.linkParent, 'out.md')]],
  ]) {
    const r = bsim(argv);
    assert.notEqual(r.status, 0, `${label} must refuse`);
  }

  // 4. clean vs uninstall refuse ambient env fallback symmetrically
  const env = {
    DSH_HOME: world.ambientHome,
    BSIM_HOME: world.ambientHome,
    BSIM_WORKSPACE: world.ambientWs,
  };
  assert.equal(bsim(['clean', '--yes'], env).status, 2);
  assert.equal(bsim(['uninstall'], env).status, 2);

  world.assertIntact(snap, 'sibling differential matrix');
});

test('corrupted state.json variants fail closed across state-reading commands', () => {
  const world = createAdversarialWorld();
  const snap = world.snapshot();

  for (const [kind, body] of CORRUPT_JSON) {
    const ws = path.join(world.root, `corrupt-${kind}`, 'runs', 'case-bad');
    fs.mkdirSync(ws, { recursive: true });
    fs.writeFileSync(path.join(ws, 'state.json'), body, 'utf8');

    for (const argv of [
      ['status', ws],
      ['check', ws, '--gate', 'all'],
      ['pack', ws],
      ['export', ws, '--out', path.join(world.outsideDir, 'never.tar')],
      ['archive', ws, '--yes'],
    ]) {
      const r = bsim(argv);
      assert.notEqual(r.status, 0, `${kind} state.json must make ${argv[0]} fail closed`);
    }
  }

  world.assertIntact(snap, 'corrupted state.json matrix');
});
