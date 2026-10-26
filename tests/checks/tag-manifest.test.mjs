import test from 'node:test';
import assert from 'node:assert/strict';
import { tagManifestProblems } from '../../checks/release/tag-manifest.mjs';

function goodManifest(overrides = {}) {
  return {
    version: '0.1.1',
    bin: { bsim: './scripts/bsim/cli.mjs' },
    dsh: {
      bundle: { patch: ['./cordis.patch.yml', './presets/lead/preset.patch.yml'] },
      client: { platform: 'web', inject: ['@deepseek-ai/dsh-client-ui-sidebar-right'] },
    },
    exports: {
      '.': './src/index.js',
      './client': './src/client/client.js',
      './locale/*.json': './locale/*.json',
      './icon': './icon.svg',
    },
    files: [
      'presets/**', 'workspace/**', 'scripts/**', 'src/**', 'cordis.patch.yml',
      'LICENSE', 'icon.svg', 'locale/*.json',
    ],
    engines: { node: '^22.19.0 || >=24.0.0', dsh: '>=0.2.1-rc.2 <0.3.0' },
    ...overrides,
  };
}

test('a release tag manifest with the packaged surface passes', () => {
  assert.deepEqual(tagManifestProblems(goodManifest(), '0.1.1'), []);
});

test('the 0.1.0 tag shape fails: no bin, no license/icon/locale exports', () => {
  const problems = tagManifestProblems(goodManifest({
    version: '0.1.0',
    bin: undefined,
    exports: { '.': './src/index.js', './package.json': './package.json', './client': './src/client/client.js' },
    files: ['presets/**', 'workspace/**', 'scripts/**', 'src/**', 'cordis.patch.yml'],
  }), '0.1.0');
  const text = problems.join('\n');
  assert.match(text, /bin\.bsim/);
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
