import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { refreshDist } from '../../../tools/release/dist-refresh.mjs';

const PACK = 'dsh-bizsim-pack';
const TARBALL = `${PACK}-0.5.4.tgz`;
const OLDER = `${PACK}-0.5.3.tgz`;

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-dist-refresh-'));
  const dist = path.join(root, '_dist');
  const stage = path.join(root, 'stage');
  fs.mkdirSync(dist);
  fs.mkdirSync(stage);
  fs.writeFileSync(path.join(dist, TARBALL), 'existing-tarball');
  fs.writeFileSync(path.join(dist, OLDER), 'older-tarball');
  fs.writeFileSync(path.join(dist, '安装手册.md'), 'manual\n');
  const stagedTarball = path.join(stage, TARBALL);
  fs.writeFileSync(stagedTarball, 'new-tarball');
  return { root, dist, stagedTarball };
}

test('a refused re-cut preserves the current and older tarballs byte-for-byte', () => {
  const { root, dist, stagedTarball } = fixture();
  try {
    const result = refreshDist({
      dist,
      stagedTarball,
      tarballName: TARBALL,
      packName: PACK,
      taggedProblems: { errors: ['tag 0.5.4: artifact sha256 differs'], warnings: [] },
    });
    assert.equal(result.ok, false);
    assert.match(result.errors.join('\n'), /sha256 differs/);
    assert.equal(fs.readFileSync(path.join(dist, TARBALL), 'utf8'), 'existing-tarball');
    assert.equal(fs.readFileSync(path.join(dist, OLDER), 'utf8'), 'older-tarball');
    assert.equal(fs.readFileSync(path.join(dist, '安装手册.md'), 'utf8'), 'manual\n');
    assert.deepEqual(result.removed, []);
    assert.equal(result.preserved, path.join(dist, TARBALL));
    assert.equal(fs.existsSync(path.join(dist, `.${TARBALL}.tmp`)), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a validated cut replaces the current tarball and removes older tarballs only', () => {
  const { root, dist, stagedTarball } = fixture();
  try {
    const result = refreshDist({
      dist,
      stagedTarball,
      tarballName: TARBALL,
      packName: PACK,
      taggedProblems: { errors: [], warnings: [] },
    });
    assert.equal(result.ok, true);
    assert.match(fs.readFileSync(path.join(dist, TARBALL), 'utf8'), /new-tarball/);
    assert.equal(fs.existsSync(path.join(dist, OLDER)), false);
    assert.equal(fs.readFileSync(path.join(dist, '安装手册.md'), 'utf8'), 'manual\n');
    assert.deepEqual(result.removed, [path.join(dist, OLDER)]);
    assert.equal(result.preserved, path.join(dist, TARBALL));
    assert.equal(fs.existsSync(path.join(dist, `.${TARBALL}.tmp`)), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a refusal with no existing tarball still reports no preserved file', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-dist-refresh-empty-'));
  try {
    const result = refreshDist({
      dist: path.join(root, '_dist'),
      stagedTarball: path.join(root, 'missing.tgz'),
      tarballName: TARBALL,
      packName: PACK,
      taggedProblems: { errors: ['mismatch'], warnings: [] },
    });
    assert.equal(result.ok, false);
    assert.equal(result.preserved, null);
    assert.equal(fs.existsSync(path.join(root, '_dist')), false, 'a refusal must not create _dist');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
