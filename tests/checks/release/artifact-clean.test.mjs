import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { artifactViolations, isAllowedBuiltArtifact, trackedPackFiles } from '../../../checks/release/artifact.mjs';

const builtArtifacts = [
  'lib/index.js', 'lib/bsim-cli.js', 'lib/client.js', 'lib/types/src/index.d.ts',
];

const staticTracked = [
  'package.json', 'README.md', 'cordis.patch.yml', 'LICENSE',
  'scripts/bsim/cli.mjs', 'presets/lead/preset.patch.yml', 'icon.svg', 'locale/en.json', 'locale/zh.json',
  'presets/lead/skills/intake/SKILL.md', 'scaffold/AGENTS.md',
  'scaffold/templates/run/state.json',
  ...Array.from({ length: 10 }, (_, i) => `presets/lead/skills/s${i}/SKILL.md`),
];

const valid = [...staticTracked, ...builtArtifacts];

test('a clean tracked surface with gitignored built artifacts passes; untracked or tracked-built fails', () => {
  const tracked = new Set(staticTracked);
  assert.deepEqual(artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  }), []);
  const untrackedErrs = artifactViolations({
    files: [...valid, 'presets/.canary-untracked.txt'],
    filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  });
  assert.match(untrackedErrs.join('\n'), /untracked presets\/\.canary-untracked\.txt/);

  const trackedLibErrs = artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0',
    tracked: new Set([...staticTracked, 'lib/index.js']),
  });
  assert.match(trackedLibErrs.join('\n'), /must not be tracked in git/);

  const unexpectedChunkErrs = artifactViolations({
    files: [...valid, 'lib/shared-chunk-123.js'],
    filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  });
  assert.match(unexpectedChunkErrs.join('\n'), /unexpected build output lib\/shared-chunk-123\.js/);
  assert.equal(isAllowedBuiltArtifact('lib/types/src/shared/contracts.d.ts'), true);
  assert.equal(isAllowedBuiltArtifact('lib/types/src/lib/state.d.mts'), false);
});

test('the published pack rejects unbundled src/ or client/ inputs the host never imports', () => {
  const tracked = new Set(staticTracked);
  const errors = artifactViolations({
    files: [...valid, 'src/client/status.mjs', 'src/cockpit/routes.mjs'],
    filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  });
  assert.match(errors.join('\n'), /client build input src\/client\/status\.mjs/);
  assert.match(errors.join('\n'), /unbundled source src\/cockpit\/routes\.mjs/);
  // Compiled lib/ files are the only code loaded by the host.
  assert.deepEqual(artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  }), []);
});

test('the published pack carries no developer-only README or CHANGELOG path', () => {
  const tracked = new Set(staticTracked);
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
  const tracked = new Set(staticTracked);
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
  const tracked = new Set([...staticTracked, 'presets/extra.yml']);
  const errors = artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  });
  assert.match(errors.join('\n'), /missing tracked presets\/extra\.yml/);
});

test('npm unconditional files are allowed without a tracked entry', () => {
  const tracked = new Set(staticTracked.filter((rel) => rel !== 'README.md'));
  assert.deepEqual(artifactViolations({
    files: valid, filename: 'dsh-bizsim-pack-0.1.0.tgz', name: 'dsh-bizsim-pack', version: '0.1.0', tracked,
  }), []);
});

test('trackedPackFiles reads the pack slice of a git checkout', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-artifact-git-'));
  const pack = path.join(root, 'packages/bizsim-pack');
  fs.mkdirSync(path.join(pack, 'src'), { recursive: true });
  fs.writeFileSync(path.join(pack, 'package.json'), '{}\n');
  fs.writeFileSync(path.join(pack, 'src/index.ts'), 'export {};\n');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('init', '-q');
  git('add', 'packages/bizsim-pack/package.json', 'packages/bizsim-pack/src/index.ts');
  fs.writeFileSync(path.join(pack, 'src/untracked.ts'), 'export {};\n');
  const tracked = trackedPackFiles(pack);
  assert.equal(tracked.has('package.json'), true);
  assert.equal(tracked.has('src/index.ts'), true);
  assert.equal(tracked.has('src/untracked.ts'), false);
});
