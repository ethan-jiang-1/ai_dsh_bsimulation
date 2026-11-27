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

test('checkPack enforces exact peerDependencies and root devDependencies mirroring against patches and client.inject', async () => {
  const os = await import('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-peers-'));
  try {
    fs.cpSync(path.join(root, 'packages/bizsim-pack'), path.join(tmp, 'packages/bizsim-pack'), {
      recursive: true,
      filter: (src) => !src.includes('node_modules'),
    });
    fs.copyFileSync(path.join(root, 'package.json'), path.join(tmp, 'package.json'));
    fs.mkdirSync(path.join(tmp, 'vendor'), { recursive: true });
    fs.copyFileSync(path.join(root, 'vendor/MANIFEST.json'), path.join(tmp, 'vendor/MANIFEST.json'));

    const baseline = checkPack(tmp);
    assert.equal(baseline.ok, true, `expected clean fixture to pass, got: ${baseline.errors.join('; ')}`);

    // Missing mounted package in peerDependencies -> RED
    const packPkgPath = path.join(tmp, 'packages/bizsim-pack/package.json');
    const packPkg = JSON.parse(fs.readFileSync(packPkgPath, 'utf8'));
    delete packPkg.peerDependencies['@deepseek-ai/dsh-tool-subagent-control'];
    packPkg.peerDependencies['@deepseek-ai/dsh-agent-preset-registry'] = '>=0.2.1-rc.5';
    fs.writeFileSync(packPkgPath, `${JSON.stringify(packPkg, null, 2)}\n`);
    const peerDrift = checkPack(tmp);
    assert.equal(peerDrift.ok, false, 'missing/unmounted peerDependencies must fail checkPack');
    assert.match(peerDrift.errors.join('; '), /peerDependencies missing @deepseek-ai\/dsh-tool-subagent-control/);
    assert.match(peerDrift.errors.join('; '), /peerDependencies declares unmounted @deepseek-ai\/dsh-agent-preset-registry/);

    // Restore pack package.json, then inject retired experimental agent-team into root devDependencies -> RED
    fs.copyFileSync(path.join(root, 'packages/bizsim-pack/package.json'), packPkgPath);
    const rootPkgPath = path.join(tmp, 'package.json');
    const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));
    rootPkg.devDependencies['@deepseek-ai/dsh-experimental-agent-team'] = 'workspace:*';
    delete rootPkg.devDependencies['@deepseek-ai/dsh-client-locale'];
    fs.writeFileSync(rootPkgPath, `${JSON.stringify(rootPkg, null, 2)}\n`);
    const rootDrift = checkPack(tmp);
    assert.equal(rootDrift.ok, false, 'root devDependencies drift must fail checkPack');
    assert.match(rootDrift.errors.join('; '), /root devDependencies missing workspace mirror for @deepseek-ai\/dsh-client-locale/);
    assert.match(rootDrift.errors.join('; '), /retired.*@deepseek-ai\/dsh-experimental-agent-team/);

    // Missing root package.json fails closed instead of silently skipping root checks
    fs.unlinkSync(rootPkgPath);
    const missingRoot = checkPack(tmp);
    assert.equal(missingRoot.ok, false, 'missing root package.json must fail checkPack');
    assert.match(missingRoot.errors.join('; '), /missing package\.json/);
    fs.copyFileSync(path.join(root, 'package.json'), rootPkgPath);

    // Wrong types: non-string/directory patch entries, empty client.inject, non-string peer range, malformed JSON, file-as-presets
    const malformedPkg = JSON.parse(fs.readFileSync(packPkgPath, 'utf8'));
    malformedPkg.dsh.bundle.patch = [null, './presets'];
    malformedPkg.dsh.client.inject = [];
    malformedPkg.peerDependencies['@deepseek-ai/dsh-client-locale'] = 123;
    fs.writeFileSync(packPkgPath, `${JSON.stringify(malformedPkg, null, 2)}\n`);
    const wrongTypes = checkPack(tmp);
    assert.equal(wrongTypes.ok, false, 'wrong manifest field types must fail checkPack cleanly without throwing');
    assert.match(wrongTypes.errors.join('; '), /dsh\.bundle\.patch entries must be non-empty strings/);
    assert.match(wrongTypes.errors.join('; '), /bundle patch missing: \.\/presets/);
    assert.match(wrongTypes.errors.join('; '), /dsh\.client\.inject must be a non-empty array of non-empty strings/);
    assert.match(wrongTypes.errors.join('; '), /peerDependencies\[@deepseek-ai\/dsh-client-locale\]/);

    // Invalid JSON in pack package.json returns structured error, never raw SyntaxError
    fs.writeFileSync(packPkgPath, '{ invalid json\n');
    const badJson = checkPack(tmp);
    assert.equal(badJson.ok, false);
    assert.match(badJson.errors.join('; '), /invalid JSON in packages\/bizsim-pack\/package\.json/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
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
