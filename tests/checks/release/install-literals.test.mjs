import test from 'node:test';
import assert from 'node:assert/strict';
import { installLiteralProblems, checkRelease } from '../../../checks/gates/release.mjs';
import { ROOT } from '../../helpers/run.mjs';

const manifest = { name: 'dsh-bizsim-pack', version: '0.6.0' };
const readme = (version) => [
  '# BizSim on DSH',
  '',
  '```sh',
  `dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-${version}.tgz   # 2) local tarball`,
  '```',
  '',
].join('\n');
const changelog = (version) => [`# Changelog`, '', `## ${version} — 2026-11-17`, '', '- a cut', ''].join('\n');
const releaseDoc = (version) => [`# 65 — Release`, '', `The working cut is \`${version}\`.`, ''].join('\n');

test('a stale README install path fails the release-fact row', () => {
  const problems = installLiteralProblems({
    readmeText: readme('0.5.6'),
    changelogText: changelog('0.6.0'),
    releaseDocText: releaseDoc('0.6.0'),
    manifest,
  });
  assert.equal(problems.length, 1, `expected exactly the README problem, got: ${problems.join('\n')}`);
  assert.match(problems[0], /README\.md/);
  assert.match(problems[0], /0\.5\.6/);
  assert.match(problems[0], /0\.6\.0/);
});

test('a README that names no install tarball fails', () => {
  const problems = installLiteralProblems({
    readmeText: '# BizSim on DSH\n\nno install command here\n',
    changelogText: changelog('0.6.0'),
    releaseDocText: releaseDoc('0.6.0'),
    manifest,
  });
  assert.match(problems.join('\n'), /README\.md/);
  assert.match(problems.join('\n'), /dsh-bizsim-pack-0\.6\.0\.tgz/);
});

test('a cut without its CHANGELOG section fails', () => {
  const problems = installLiteralProblems({
    readmeText: readme('0.6.0'),
    changelogText: '# Changelog\n\n## 0.5.6 — 2026-11-15\n\n- old\n',
    releaseDocText: releaseDoc('0.6.0'),
    manifest,
  });
  assert.match(problems.join('\n'), /CHANGELOG\.md/);
  assert.match(problems.join('\n'), /## 0\.6\.0/);
});

test('a release guide that never names the current version fails', () => {
  const problems = installLiteralProblems({
    readmeText: readme('0.6.0'),
    changelogText: changelog('0.6.0'),
    releaseDocText: '# 65 — Release\n\nThe last tagged release is 0.5.5.\n',
    manifest,
  });
  assert.match(problems.join('\n'), /65-release\.md/);
  assert.match(problems.join('\n'), /0\.6\.0/);
});

test('matching carriers pass without problems', () => {
  assert.deepEqual(
    installLiteralProblems({
      readmeText: readme('0.6.0'),
      changelogText: changelog('0.6.0'),
      releaseDocText: releaseDoc('0.6.0'),
      manifest,
    }),
    [],
  );
});

test('a manifest without a semver version short-circuits with one problem', () => {
  const problems = installLiteralProblems({
    readmeText: readme('0.6.0'),
    changelogText: changelog('0.6.0'),
    releaseDocText: releaseDoc('0.6.0'),
    manifest: { name: 'dsh-bizsim-pack', version: '' },
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /semver/);
});

test('the hand-edited release carriers match the pack version on this tree', () => {
  const result = checkRelease(ROOT);
  assert.equal(result.ok, true, `release gate on this tree:\n${result.errors.join('\n')}`);
  assert.deepEqual(
    result.errors.filter((error) => /README\.md|CHANGELOG\.md|65-release\.md/.test(error)),
    [],
    'the release-fact row must stay silent on a tree whose carriers match',
  );
});
