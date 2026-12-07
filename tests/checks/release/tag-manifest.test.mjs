import test from 'node:test';
import assert from 'node:assert/strict';
import { tagHeadProblems, tagManifestProblems } from '../../../checks/release/tag-manifest.mjs';

function goodManifest(overrides = {}) {
  return {
    version: '0.1.1',
    dsh: {
      bundle: { patch: ['./cordis.patch.yml', './presets/lead/preset.patch.yml'] },
      client: { platform: 'web', inject: ['@deepseek-ai/dsh-client-ui-sidebar-right'] },
    },
    exports: {
      '.': { types: './lib/types/src/index.d.ts', default: './lib/index.js' },
      './client': './lib/client.js',
      './locale/*.json': './locale/*.json',
      './icon': './icon.svg',
    },
    files: [
      'presets/**', 'scaffold/**', 'scripts/bsim/cli.mjs', 'lib/index.js', 'lib/bsim-cli.js', 'lib/client.js', 'lib/types/**/*.d.ts', 'cordis.patch.yml',
      'LICENSE', 'icon.svg', 'locale/*.json',
    ],
    engines: { node: '^22.19.0 || >=24.0.0', dsh: '>=0.2.1-rc.2 <0.3.0' },
    ...overrides,
  };
}

test('a release tag manifest with the packaged surface passes', () => {
  assert.deepEqual(tagManifestProblems(goodManifest(), '0.1.1'), []);
});

test('a package bin or an unbounded engine range fails', () => {
  const withBin = tagManifestProblems(goodManifest({ bin: { bsim: './scripts/bsim/cli.mjs' } }), '0.1.1');
  assert.match(withBin.join('\n'), /bin is not allowed/);
  const unbounded = tagManifestProblems(goodManifest({ engines: { node: '^22.19.0 || >=24.0.0', dsh: '>=0.2.1-rc.2' } }), '0.1.1');
  assert.match(unbounded.join('\n'), /tested upper bound/);
});

test('an old tag shape fails: no license/icon/locale exports or files', () => {
  const problems = tagManifestProblems(goodManifest({
    version: '0.1.0',
    exports: { '.': './src/index.js', './package.json': './package.json', './client': './src/client/client.js' },
    files: ['presets/**', 'scaffold/**', 'scripts/**', 'src/**', 'cordis.patch.yml'],
  }), '0.1.0');
  const text = problems.join('\n');
  assert.match(text, /LICENSE/);
  assert.match(text, /exports\["\.\/icon"\]/);
});

test('a version or surface mismatch is named', () => {
  const problems = tagManifestProblems(goodManifest({
    version: '9.9.9',
    dsh: { ...goodManifest().dsh, client: undefined },
    engines: { node: '' },
  }), '0.1.1');
  const text = problems.join('\n');
  assert.match(text, /version 9\.9\.9/);
  assert.match(text, /dsh\.client/);
  assert.match(text, /engines\.node/);
});


test('a current-version tag must point at HEAD before push; after release an ancestor passes', () => {
  assert.deepEqual(tagHeadProblems({ tag: '0.1.1', currentVersion: '0.1.1', head: 'abc', tagCommit: 'abc', atHead: true }), []);
  const stale = tagHeadProblems({ tag: '0.1.1', currentVersion: '0.1.1', head: 'abc', tagCommit: 'def', atHead: true });
  assert.match(stale.join('\n'), /must point at the release commit/);
  assert.deepEqual(
    tagHeadProblems({ tag: '0.1.1', currentVersion: '0.1.1', head: 'abc', tagCommit: 'def', ancestor: true }),
    [],
    'post-release HEAD may be ahead of the tag',
  );
  const unrelated = tagHeadProblems({ tag: '0.1.1', currentVersion: '0.1.1', head: 'abc', tagCommit: 'def', ancestor: false });
  assert.match(unrelated.join('\n'), /not an ancestor of HEAD/);
  assert.deepEqual(tagHeadProblems({ tag: '0.1.0', currentVersion: '0.1.1', head: 'abc', tagCommit: 'def' }), []);
});
