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
  assert.equal(fs.existsSync(path.join(root, '_backlog/methods/issues-to-openspec.md')), true);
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
