import { test } from 'vitest'
import assert from 'node:assert/strict'
import { artifactViolations, declaredTargetProblems } from '../../../checks/release/artifact.ts'

const valid = [
  'package.json', 'cordis.patch.yml', 'LICENSE',
  'lib/index.js', 'lib/bsim-cli.js', 'lib/client.js', 'lib/types/src/index.d.ts',
  'scripts/bsim/cli.mjs', 'presets/lead/preset.patch.yml', 'icon.svg', 'locale/en.json', 'locale/zh.json',
  'presets/lead/skills/intake/SKILL.md', 'scaffold/AGENTS.md',
  'scaffold/templates/run/state.json',
  ...Array.from({ length: 10 }, (_, i) => `presets/lead/skills/s${i}/SKILL.md`),
]

test('a complete artifact passes the shape check', () => {
  assert.deepEqual(artifactViolations({
    files: valid.map(file => ({ path: file })),
    filename: 'dsh-bizsim-pack-0.1.0.tgz',
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
  }), [])
})

test('a missing client or a data directory fails', () => {
  const missing = artifactViolations({
    files: valid.filter(file => file !== 'lib/client.js').map(path => ({ path })),
    filename: 'dsh-bizsim-pack-0.1.0.tgz',
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
  })
  assert.match(missing.join('\n'), /lib\/client\.js/)
  const residue = artifactViolations({
    files: [...valid, 'runs/case-x/state.json'].map(file => ({ path: file })),
    filename: 'dsh-bizsim-pack-0.1.0.tgz',
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
  })
  assert.match(residue.join('\n'), /forbidden runs\/case-x\/state\.json/)
})

test('a mismatched tarball name fails', () => {
  const errors = artifactViolations({
    files: valid.map(file => ({ path: file })),
    filename: 'wrong.tgz',
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
  })
  assert.match(errors.join('\n'), /tarball filename/)
})

test('a shipped doc that names repository-only src/ fails; a shipped lib/types path does not', () => {
  const files = [...valid, 'README.md'].map(file => ({ path: file }))
  const shape = {
    files,
    filename: 'dsh-bizsim-pack-0.1.0.tgz',
    name: 'dsh-bizsim-pack',
    version: '0.1.0',
  }
  const srcDoc = artifactViolations({
    ...shape,
    docs: [{ rel: 'README.md', text: '- `src/` — host half, pure libraries, and the cockpit client' }],
  })
  assert.match(srcDoc.join('\n'), /packed README\.md names repository-only path `src\/`/)

  const typesDoc = artifactViolations({
    ...shape,
    docs: [{ rel: 'README.md', text: 'declarations at `lib/types/src/index.d.ts`' }],
  })
  assert.deepEqual(typesDoc, [])

  const srcLink = artifactViolations({
    ...shape,
    docs: [{ rel: 'README.md', text: 'see [source](src/index.ts)' }],
  })
  assert.match(srcLink.join('\n'), /packed README\.md links repository-only path `src\/index\.ts`/)
})

const REAL_MANIFEST = {
  files: [
    'presets/**', 'scaffold/**', 'scripts/bsim/cli.mjs', 'lib/index.js',
    'lib/bsim-cli.js', 'lib/client.js', 'lib/types/**/*.d.ts', 'cordis.patch.yml',
    'LICENSE', 'icon.svg', 'locale/*.json',
  ],
  main: './lib/index.js',
  types: './lib/types/src/index.d.ts',
  exports: {
    '.': { types: './lib/types/src/index.d.ts', default: './lib/index.js' },
    './package.json': './package.json',
    './client': './lib/client.js',
    './locale/*.json': './locale/*.json',
    './icon': './icon.svg',
  },
}

test('every declared files/exports target resolves inside the tarball', () => {
  assert.deepEqual(declaredTargetProblems(REAL_MANIFEST, valid), [])
})

test('a build that omitted lib/ fails the declared-target check', () => {
  const files = valid.filter(file => !file.startsWith('lib/'))
  const errors = declaredTargetProblems(REAL_MANIFEST, files)
  assert.match(errors.join('\n'), /files entry lib\/index\.js is missing/)
  assert.match(errors.join('\n'), /main target \.\/lib\/index\.js is missing/)
})

test('a files glob that matches nothing is a broken promise', () => {
  const files = valid.filter(file => !file.startsWith('scaffold/'))
  assert.match(declaredTargetProblems(REAL_MANIFEST, files).join('\n'), /files entry scaffold\/\*\* matches nothing/)
})

test('a missing exports leaf is named', () => {
  const files = valid.filter(file => file !== 'icon.svg')
  assert.match(declaredTargetProblems(REAL_MANIFEST, files).join('\n'), /exports target \.\/icon\.svg is missing/)
})
