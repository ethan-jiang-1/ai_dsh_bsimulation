import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { artifactViolations, trackedPackFiles } from '../../../checks/release/artifact.mjs';

const valid = [
  'package.json', 'README.md', 'cordis.patch.yml', 'LICENSE',
  'src/index.js', 'src/client/client.js', 'src/cockpit/routes.mjs', 'src/hitl/answers.mjs',
  'scripts/bsim/cli.mjs', 'presets/lead/preset.patch.yml', 'icon.svg', 'locale/en.json', 'locale/zh.json',
  'presets/lead/skills/intake/SKILL.md', 'scaffold/AGENTS.md',
  'scaffold/templates/run/state.json',
  ...Array.from({ length: 10 }, (_, i) => `presets/lead/skills/s${i}/SKILL.md`),
];

test('a clean tracked surface passes, an untracked packed file fails', () => {
  const tracked = new Set(valid);
  assert.deepEqual(artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  }), []);
  const errors = artifactViolations({
    files: [...valid, 'src/.canary-untracked.txt'],
    filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  });
  assert.match(errors.join('\n'), /untracked src\/\.canary-untracked\.txt/);
});

test('a tracked declared file missing from the tarball fails', () => {
  const tracked = new Set([...valid, 'src/extra.mjs']);
  const errors = artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  });
  assert.match(errors.join('\n'), /missing tracked src\/extra\.mjs/);
});

test('npm unconditional files are allowed without a tracked entry', () => {
  const tracked = new Set(valid.filter((rel) => rel !== 'README.md'));
  assert.deepEqual(artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  }), []);
});

test('trackedPackFiles reads the pack slice of a git checkout', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-artifact-git-'));
  const pack = path.join(root, 'packages/bizsim-pack');
  fs.mkdirSync(path.join(pack, 'src'), { recursive: true });
  fs.writeFileSync(path.join(pack, 'package.json'), '{}\n');
  fs.writeFileSync(path.join(pack, 'src/index.js'), 'export {};\n');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('init', '-q');
  git('add', 'packages/bizsim-pack/package.json', 'packages/bizsim-pack/src/index.js');
  fs.writeFileSync(path.join(pack, 'src/untracked.js'), 'export {};\n');
  const tracked = trackedPackFiles(pack);
  assert.equal(tracked.has('package.json'), true);
  assert.equal(tracked.has('src/index.js'), true);
  assert.equal(tracked.has('src/untracked.js'), false);
});
