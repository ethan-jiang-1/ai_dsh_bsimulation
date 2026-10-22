import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  checkDevIsolation,
  checkDocsLinks,
  checkHostBoundary,
  checkPack,
  checkProcess,
  checkRoot,
  checkVendor,
  checkWorkspace,
} from '../../checks/gates/index.mjs';

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-repo-gate-'));
}

function write(root, rel, text = '') {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return file;
}

function expectError(result, pattern, label) {
  assert.equal(result.ok, false, `${label} must go red`);
  assert.match(result.errors.join('; '), pattern, label);
}

test('root gate catches a removed notes layer', () => {
  const root = tempRoot();
  write(root, 'notes/leftover.md', '# stale');
  expectError(checkRoot(root), /notes\/ exists/, 'notes');
});

test('docs-links gate catches a broken Markdown link', () => {
  const root = tempRoot();
  write(root, 'docs/a.md', '[missing](missing.md)\n');
  expectError(checkDocsLinks(root), /missing missing\.md/, 'docs-links');
});

test('host-boundary gate catches a vendor/dsh import', () => {
  const root = tempRoot();
  write(root, 'packages/bizsim-pack/src/bad.mjs', "import x from '../../vendor/dsh/x.js';\n");
  expectError(checkHostBoundary(root), /imports vendor\/dsh internals/, 'host-boundary');
});

test('vendor gate catches a tracked-copy manifest', () => {
  const root = tempRoot();
  write(root, 'vendor/MANIFEST.json', JSON.stringify({ mode: 'copy' }));
  expectError(checkVendor(root), /vendor mode must be submodule/, 'vendor');
});

test('pack gate catches an empty bundle patch list', () => {
  const root = tempRoot();
  write(root, 'packages/bizsim-pack/package.json', JSON.stringify({ dsh: { bundle: { patch: [] } } }));
  expectError(checkPack(root), /dsh\.bundle\.patch missing or empty/, 'pack');
});

test('workspace gate catches a missing run template', () => {
  const root = tempRoot();
  expectError(checkWorkspace(root), /missing workspace\/AGENTS\.md/, 'workspace');
});

test('process gate catches a missing intent carrier', () => {
  const root = tempRoot();
  expectError(checkProcess(root), /missing _backlog\/issues/, 'process');
});

test('dev-isolation gate catches a global-home reference', () => {
  const root = tempRoot();
  write(root, 'dev/env.sh', 'export DSH_HOME="runtime/harness-home"\n');
  write(root, 'dev/README.md', '# dev\n\nIsolation contract\n');
  write(root, 'AGENTS.md', 'Isolated dev home\n');
  write(root, 'docs/guides/63-dev-environment.md', '# guide\n');
  write(root, 'package.json', JSON.stringify({ scripts: { dsh: 'node vendor/dsh/apps/cli/src/bin.ts' } }));
  write(root, 'probes/bad.mjs', 'const home = "~/.dsh";\n');
  expectError(checkDevIsolation(root), /references the global home/, 'dev-isolation');
});
