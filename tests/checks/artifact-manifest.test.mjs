import test from 'node:test';
import assert from 'node:assert/strict';
import { artifactManifestProblems } from '../../checks/release/artifact-manifest.mjs';

const manifest = { name: 'dsh-bizsim-pack', version: '0.5.3' };
const good = {
  format: 1,
  name: 'dsh-bizsim-pack',
  version: '0.5.3',
  tarball: 'dsh-bizsim-pack-0.5.3.tgz',
  bytes: 1234,
  sha256: 'a'.repeat(64),
  baseline: 'dsh-v0.2.1-rc.5',
};
const manual = [
  '| 版本 | 0.5.3 |',
  '| 安装包 | `dsh-bizsim-pack-0.5.3.tgz`（与本手册同目录） |',
  `| SHA-256 | \`${good.sha256}\` |`,
  '| 验证基线 | DSH `dsh-v0.2.1-rc.5`（Node 22.19+ / 24+） |',
].join('\n');

test('a matching manifest and manual pass without the tarball', () => {
  assert.deepEqual(artifactManifestProblems({ manifest, artifact: good, manualText: manual }), []);
});

test('a version, tarball, digest or baseline mismatch fails', () => {
  for (const [field, value] of [
    ['version', '0.5.2'],
    ['tarball', 'dsh-bizsim-pack-0.5.2.tgz'],
    ['sha256', 'b'.repeat(64)],
    ['baseline', 'dsh-v0.2.1-rc.4'],
  ]) {
    const errors = artifactManifestProblems({ manifest, artifact: { ...good, [field]: value }, manualText: manual });
    assert.ok(errors.length > 0, `${field} mismatch was accepted`);
  }
});

test('a malformed manifest fails', () => {
  assert.match(artifactManifestProblems({ manifest, artifact: null }).join('\n'), /not an object/);
  assert.match(artifactManifestProblems({ manifest, artifact: { ...good, bytes: 0 } }).join('\n'), /bytes/);
});
