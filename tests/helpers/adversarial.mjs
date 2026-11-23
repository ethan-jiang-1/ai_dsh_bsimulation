import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { initRun } from '../../packages/bizsim-pack/src/lib/init.mjs';
import { fileHashes } from './hash.mjs';
import { BP, tempDir } from './paths.mjs';

export const CORRUPT_JSON = [
  ['empty', ''],
  ['truncated', '{"run_id":'],
  ['null', 'null'],
  ['array', '[]'],
  ['string', '"case"'],
  ['number', '42'],
  ['wrong-types', '{"run_id":123,"phase":true,"revision":"zero"}'],
];

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/**
 * Build an adversarial filesystem playground with tracked outside and ambient
 * canary trees whose byte contents must never change across hostile calls.
 */
export function createAdversarialWorld() {
  const root = tempDir('bsim-adversarial-');

  const outsideDir = path.join(root, 'outside-dir');
  fs.mkdirSync(outsideDir, { recursive: true });
  const outsideKeep = path.join(outsideDir, 'keep.txt');
  fs.writeFileSync(outsideKeep, 'OUTSIDE-KEEP-SENTINEL\n', 'utf8');

  const outsideSecret = path.join(root, 'outside-secret.txt');
  fs.writeFileSync(outsideSecret, 'TOP-SECRET-CANARY-BYTES\n', 'utf8');

  const ambientHome = path.join(root, 'ambient-home');
  fs.mkdirSync(path.join(ambientHome, 'bizsim'), { recursive: true });
  fs.mkdirSync(path.join(ambientHome, 'profiles', 'bizsim'), { recursive: true });
  fs.writeFileSync(
    path.join(ambientHome, 'bizsim', 'setup.json'),
    '{"schema":2,"profiles":{"bizsim":{}}}\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(ambientHome, 'profiles', 'bizsim', 'package.json'),
    '{"name":"dsh-profile-bizsim","private":true}\n',
    'utf8',
  );

  const ambientWs = path.join(root, 'ambient-ws');
  fs.mkdirSync(path.join(ambientWs, 'runs'), { recursive: true });
  initRun({ runDir: path.join(ambientWs, 'runs', 'case-ambient'), bpPath: BP, runType: 'quick_review' });

  const fixtureWs = path.join(root, 'fixture-ws');
  fs.mkdirSync(path.join(fixtureWs, 'runs'), { recursive: true });
  const runDir = path.join(fixtureWs, 'runs', 'case-run');
  initRun({ runDir, bpPath: BP, runType: 'quick_review' });

  // Symlinked locations covering workspace, runs/, case dir, parent dir, and dangling leaf.
  const linkParent = path.join(root, 'link-parent');
  fs.symlinkSync(outsideDir, linkParent, 'dir');

  const linkCase = path.join(fixtureWs, 'runs', 'case-linked');
  fs.symlinkSync(runDir, linkCase, 'dir');

  const runsSymlinkWs = path.join(root, 'runs-symlink-ws');
  fs.mkdirSync(runsSymlinkWs, { recursive: true });
  fs.symlinkSync(outsideDir, path.join(runsSymlinkWs, 'runs'), 'dir');

  const runsFileWs = path.join(root, 'runs-file-ws');
  fs.mkdirSync(runsFileWs, { recursive: true });
  fs.writeFileSync(path.join(runsFileWs, 'runs'), 'not a directory\n', 'utf8');

  const danglingLeaf = path.join(root, 'dangling-leaf.md');
  fs.symlinkSync(path.join(outsideDir, 'never-created.md'), danglingLeaf);

  const snapshot = () => ({
    outsideSecretHash: sha256File(outsideSecret),
    outsideDirHashes: fileHashes(outsideDir),
    ambientHomeHashes: fileHashes(ambientHome),
    ambientWsHashes: fileHashes(ambientWs),
  });

  const assertIntact = (before, label) => {
    assert.equal(sha256File(outsideSecret), before.outsideSecretHash, `${label}: outsideSecret mutated`);
    assert.deepEqual(fileHashes(outsideDir), before.outsideDirHashes, `${label}: outsideDir mutated`);
    assert.deepEqual(fileHashes(ambientHome), before.ambientHomeHashes, `${label}: ambientHome mutated`);
    assert.deepEqual(fileHashes(ambientWs), before.ambientWsHashes, `${label}: ambientWs mutated`);
  };

  return {
    root,
    outsideDir,
    outsideKeep,
    outsideSecret,
    ambientHome,
    ambientWs,
    fixtureWs,
    runDir,
    linkParent,
    linkCase,
    runsSymlinkWs,
    runsFileWs,
    danglingLeaf,
    snapshot,
    assertIntact,
  };
}
