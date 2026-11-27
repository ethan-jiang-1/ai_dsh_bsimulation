import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkPack, checkWorkspace, checkProcess, checkVendor } from '../../../checks/gates/index.mjs';
import { BP, ROOT, at } from '../../helpers/paths.mjs';

const root = ROOT;

test('pack manifest, presets, and skills are complete', () => {
  const result = checkPack(root);
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('workspace templates are present and contain no FINAL.md', () => {
  const result = checkWorkspace(root);
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('process carriers exist and removed carriers stay removed', () => {
  const result = checkProcess(root);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(fs.existsSync(path.join(root, 'notes')), false);
  assert.equal(fs.existsSync(path.join(root, '_backlog/plans')), false);
  assert.equal(fs.existsSync(path.join(root, 'openspec/methods/issues-to-openspec.md')), true);
});

test('vendor/dsh is a pinned submodule, not tracked source', () => {
  const result = checkVendor(root);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(fs.existsSync(path.join(root, '.gitmodules')), true);
  const staged = execFileSync('git', ['ls-files', '--stage', '--', 'vendor/dsh'], {
    cwd: root,
    encoding: 'utf8',
  }).trim();
  assert.match(staged, /^160000 [a-f0-9]{40} 0\tvendor\/dsh$/m);
});

test('checkVendor fails when vendor/dsh/docs/upgrade-guide has an unreviewed release directory', async () => {
  const os = await import('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-vendor-upgrade-'));
  try {
    fs.mkdirSync(path.join(tmp, 'vendor/dsh/packages'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'vendor/dsh/docs/upgrade-guide/v0.2.1-rc.4'), { recursive: true });
    fs.mkdirSync(path.join(tmp, 'vendor/dsh/docs/upgrade-guide/v0.3.0-alpha.1'), { recursive: true });
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'vendor/MANIFEST.json'), 'utf8'));
    manifest.reviewedUpgradeGuides = ['v0.2.1-rc.4'];
    fs.writeFileSync(path.join(tmp, 'vendor/MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    fs.copyFileSync(path.join(root, '.gitmodules'), path.join(tmp, '.gitmodules'));

    const result = checkVendor(tmp);
    assert.equal(result.ok, false, 'unreviewed upgrade-guide directory must fail checkVendor');
    assert.match(result.errors.join('; '), /upgrade-guide.*v0\.3\.0-alpha\.1/i);

    fs.rmSync(path.join(tmp, 'vendor/dsh/docs/upgrade-guide'), { recursive: true, force: true });
    fs.writeFileSync(path.join(tmp, 'vendor/dsh/docs/upgrade-guide'), 'not-a-directory\n');
    const regularFileResult = checkVendor(tmp);
    assert.equal(regularFileResult.ok, false, 'non-directory upgrade-guide must fail without throwing ENOTDIR');
    assert.match(regularFileResult.errors.join('; '), /missing vendor\/dsh\/docs\/upgrade-guide directory/);

    manifest.reviewedUpgradeGuides = 'not-an-array';
    fs.writeFileSync(path.join(tmp, 'vendor/MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    const badTypeResult = checkVendor(tmp);
    assert.equal(badTypeResult.ok, false, 'non-array reviewedUpgradeGuides must fail');
    assert.match(badTypeResult.errors.join('; '), /reviewedUpgradeGuides must be an array of unique non-empty strings/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
