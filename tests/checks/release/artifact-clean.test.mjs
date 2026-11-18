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

test('the published pack does not ship client source the host never imports', () => {
  const tracked = new Set(valid);
  const errors = artifactViolations({
    files: [...valid, 'src/client/status.mjs'],
    filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  });
  assert.match(errors.join('\n'), /client build input src\/client\/status\.mjs/);
  // The bundle itself is the one client file the host loads.
  assert.deepEqual(artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  }), []);
});

test('the published pack carries no developer-only README or CHANGELOG path', () => {
  const tracked = new Set(valid);
  const withChangelog = artifactViolations({
    files: [...valid, 'CHANGELOG.md'],
    filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  });
  assert.match(withChangelog.join('\n'), /CHANGELOG\.md/);

  // A shipped document that names the repository by a checkout path is dead for a reader.
  const repoPath = artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
    docs: [{ rel: 'README.md', text: 'Setup: `docs/decisions.md` and [guide](../../docs/guides/68-distribution.md)\n' }],
  });
  assert.match(repoPath.join('\n'), /repository-only path `docs\/decisions\.md`/);
  assert.match(repoPath.join('\n'), /repository-only path `\.\.\/\.\.\/docs\/guides\/68-distribution\.md`/);

  // A URL and a pack-relative token are fine; a diff block is data, not prose.
  const clean = artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
    docs: [{
      rel: 'README.md',
      text: 'See `scaffold/AGENTS.md` and [distribution](https://example.com/docs/guides/68.md).\n\n```diff\n--- a/x\n+++ b/x\n-[p](../../docs/x.md)\n+[q](../../docs/y.md)\n```\n',
    }],
  });
  assert.deepEqual(clean, []);
});

test('a repo path in a command flag is red in a packed document', () => {
  const tracked = new Set(valid);
  const flag = (text) => artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
    docs: [{ rel: 'README.md', text }],
  }).join('\n');

  assert.match(flag('Run `bsim pack --out=docs/x.md`.\n'), /repository-only path/, 'equals flag');
  assert.match(flag('Run `bsim pack --out:docs/x.md`.\n'), /repository-only path/, 'colon flag (no space: the old whitespace boundary does not cover it)');

  // URL, pack-relative token, and a diff block stay clean.
  assert.equal(artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
    docs: [{ rel: 'README.md', text: 'See https://example.com/docs/x.md and `scaffold/AGENTS.md`.\n\n```diff\n+--out=docs/y.md\n```\n' }],
  }).length, 0);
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
