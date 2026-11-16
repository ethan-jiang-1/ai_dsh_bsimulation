import test from 'node:test';
import assert from 'node:assert/strict';
import { artifactViolations } from '../../../checks/release/artifact.mjs';

const valid = [
  'package.json', 'cordis.patch.yml', 'LICENSE',
  'src/index.js', 'src/client/client.js', 'src/cockpit/routes.mjs', 'src/hitl/answers.mjs',
  'scripts/bsim/cli.mjs', 'presets/lead/preset.patch.yml', 'icon.svg', 'locale/en.json', 'locale/zh.json',
  'presets/lead/skills/intake/SKILL.md', 'scaffold/AGENTS.md',
  'scaffold/templates/run/state.json',
  ...Array.from({ length: 10 }, (_, i) => `presets/lead/skills/s${i}/SKILL.md`),
];

test('a complete artifact passes the shape check', () => {
  assert.deepEqual(artifactViolations({
    files: valid.map((file) => ({ path: file })),
    filename: 'dsh-bizsim-pack-0.1.0.tgz',
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
  }), []);
});

test('a missing client or a data directory fails', () => {
  const missing = artifactViolations({
    files: valid.filter((file) => file !== 'src/client/client.js').map((path) => ({ path })),
    filename: 'dsh-bizsim-pack-0.1.0.tgz',
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
  });
  assert.match(missing.join('\n'), /src\/client\/client\.js/);
  const residue = artifactViolations({
    files: [...valid, 'runs/case-x/state.json'].map((file) => ({ path: file })),
    filename: 'dsh-bizsim-pack-0.1.0.tgz',
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
  });
  assert.match(residue.join('\n'), /forbidden runs\/case-x\/state\.json/);
});

test('a mismatched tarball name fails', () => {
  const errors = artifactViolations({
    files: valid.map((file) => ({ path: file })),
    filename: 'wrong.tgz',
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
  });
  assert.match(errors.join('\n'), /tarball filename/);
});
