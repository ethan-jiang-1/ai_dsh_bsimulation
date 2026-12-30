import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { checkPack } from '../../../checks/gates/pack.ts'
import { ROOT } from '../../helpers/paths.ts'

function makeFixture(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-gate-'))
  fs.cpSync(path.join(ROOT, 'packages/bizsim-pack'), path.join(tmp, 'packages/bizsim-pack'), {
    recursive: true,
    filter: src => !src.includes('node_modules'),
  })
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(tmp, 'package.json'))
  fs.mkdirSync(path.join(tmp, 'vendor'), { recursive: true })
  fs.copyFileSync(path.join(ROOT, 'vendor/MANIFEST.json'), path.join(tmp, 'vendor/MANIFEST.json'))
  const stub = path.join(tmp, 'vendor/dsh/packages/experimental/stub')
  fs.mkdirSync(stub, { recursive: true })
  fs.writeFileSync(path.join(stub, 'package.json'), '{"name":"@deepseek-ai/dsh-experimental-fixture"}\n')
  for (const bundle of ['base', 'web-app']) {
    const source = path.join(ROOT, 'vendor/dsh/packages/bundle', bundle)
    const dest = path.join(tmp, 'vendor/dsh/packages/bundle', bundle)
    fs.mkdirSync(dest, { recursive: true })
    fs.copyFileSync(path.join(source, 'package.json'), path.join(dest, 'package.json'))
    const manifest = JSON.parse(fs.readFileSync(path.join(source, 'package.json'), 'utf8')) as {
      dsh?: { bundle?: { patch?: string | string[] } }
    }
    const patch = manifest.dsh?.bundle?.patch
    for (const rel of typeof patch === 'string' ? [patch] : Array.isArray(patch) ? patch : []) {
      const from = path.join(source, rel)
      const to = path.join(dest, rel)
      fs.mkdirSync(path.dirname(to), { recursive: true })
      fs.copyFileSync(from, to)
    }
  }
  return tmp
}

function withPatch(extraPatch: string): { ok: boolean; errors: string[] } {
  const tmp = makeFixture()
  try {
    fs.appendFileSync(path.join(tmp, 'packages/bizsim-pack/cordis.patch.yml'), `\n${extraPatch}\n`)
    return checkPack(tmp)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

test('rejects a preset-standard config clobber whose plugins list clears the key set', () => {
  const res = withPatch('- id: preset-standard\n  config:\n    id: lead')
  assert.equal(res.ok, false, 'a preset-standard config clobber must be rejected')
  assert.match(res.errors.join('; '), /preset-standard.*drops upstream key/i)
})

test('rejects flow-style config and flow-style rows that drop upstream config keys', () => {
  const flowConfig = withPatch("- id: session-query-sqlite\n  config: {path: ':memory:'}")
  assert.equal(flowConfig.ok, false)
  assert.match(flowConfig.errors.join('; '), /session-query-sqlite.*openAt/)
  const flowRow = withPatch("- { id: session-query-sqlite, config: { path: ':memory:' } }")
  assert.equal(flowRow.ok, false)
  assert.match(flowRow.errors.join('; '), /session-query-sqlite.*openAt/)
})

test('accepts a top-level tool-subagent override that preserves the base config keys', () => {
  const res = withPatch(
    "- id: tool-subagent\n  name: '@deepseek-ai/dsh-tool-subagent'\n  config:\n    provider: spawn\n    toolName: subagent",
  )
  // A fresh prove-red worktree has no gitignored lib/ build output, so assert
  // the clobber check itself: no error may name this row.
  assert.equal(res.errors.some(error => error.includes('tool-subagent')), false, res.errors.join('; '))
})

test('accepts a valid system-prompt override after a block scalar', () => {
  const res = withPatch(
    '- id: system-prompt\n  description: >-\n    docs say:\n    config:\n      bogus: 1\n  config:\n    personaPrefix: hi',
  )
  assert.equal(res.errors.some(error => error.includes('system-prompt')), false, res.errors.join('; '))
})

test('treats duplicate top-level rows as last-wins in the config clobber check', () => {
  const res = withPatch(
    "- id: session-query-sqlite\n  config:\n    path: ':memory:'\n    openAt: never\n"
    + "- id: session-query-sqlite\n  config:\n    path: ':memory:'",
  )
  assert.equal(res.ok, false)
  assert.match(res.errors.join('; '), /session-query-sqlite.*openAt/)
})

test('rejects a quoted config key whose block drops upstream config keys', () => {
  const res = withPatch('- id: session-query-sqlite\n  "config":\n    path: \':memory:\'')
  assert.equal(res.ok, false)
  assert.match(res.errors.join('; '), /session-query-sqlite.*openAt/)
})

test('a duplicate row without a config field keeps the previous config key set', () => {
  const res = withPatch(`- id: session-query-sqlite
  config:
    path: ':memory:'
- id: session-query-sqlite
  disabled: true`)
  assert.equal(res.ok, false)
  assert.match(res.errors.join('; '), /session-query-sqlite.*openAt/)
})

test('accepts an order-independent block scalar header (|2-) before config and a zero-indent list field', () => {
  const scalar = withPatch(
    '- id: system-prompt\n  description: |2-\n    docs say:\n    config:\n      bogus: 1\n'
    + '  config:\n    personaPrefix: hi',
  )
  assert.equal(scalar.errors.some(error => error.includes('system-prompt')), false, scalar.errors.join('; '))
  const zeroIndentList = withPatch(
    '- id: preset-standard\n  config:\n    id: lead\n    plugins:\n    - id: persona',
  )
  assert.equal(zeroIndentList.ok, false)
  assert.match(zeroIndentList.errors.join('; '), /preset-standard.*order/)
})

test('accepts a multi-line flow mapping config preserving upstream keys', () => {
  const res = withPatch(
    "- id: session-query-sqlite\n  config: {\n    path: ':memory:',\n    openAt: never\n  }",
  )
  assert.equal(res.errors.some(error => error.includes('session-query-sqlite')), false, res.errors.join('; '))
})

test('rejects a unicode-escaped config key that drops upstream keys', () => {
  const res = withPatch('- id: session-query-sqlite\n  "conf\\u0069g":\n    path: \':memory:\'')
  assert.equal(res.ok, false)
  assert.match(res.errors.join('; '), /session-query-sqlite.*openAt/)
})

test('resolves YAML anchors and aliases when checking preserved config keys', () => {
  const res = withPatch(
    "- id: session-query-sqlite\n  config: &cfg\n    path: ':memory:'\n    openAt: never\n"
    + '- id: typert-loader\n  config:\n    packages: []\n'
    + '- id: session-query-sqlite\n  config: *cfg',
  )
  assert.equal(res.errors.some(error => error.includes('session-query-sqlite')), false, res.errors.join('; '))
})

test('treats config.plugins entries as data rather than loader rows and keeps insert rows declared', () => {
  const tmp = makeFixture()
  try {
    const vendorPatch = path.join(tmp, 'vendor/dsh/packages/bundle/base/cordis.patch.yml')
    fs.appendFileSync(
      vendorPatch,
      '\n- insert:\n    - id: synthetic-inserted-row\n      config:\n        alpha: 1\n        beta: 2\n'
      + '        plugins:\n          - id: nested-plugin-data-id\n            config:\n              gamma: 3\n',
    )
    const patchFile = path.join(tmp, 'packages/bizsim-pack/cordis.patch.yml')
    fs.appendFileSync(patchFile, '\n- id: nested-plugin-data-id\n  disabled: true\n')
    const asData = checkPack(tmp)
    assert.match(asData.errors.join('; '), /replaces row "nested-plugin-data-id"/)

    fs.appendFileSync(patchFile, '\n- id: synthetic-inserted-row\n  config:\n    alpha: 1\n')
    const insertedClobber = checkPack(tmp)
    assert.match(insertedClobber.errors.join('; '), /synthetic-inserted-row.*drops upstream key\(s\).*beta/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('reports malformed YAML and non-array patch roots as gate errors instead of throwing', () => {
  const malformed = withPatch('- id: [unclosed')
  assert.equal(malformed.ok, false)
  assert.match(malformed.errors.join('; '), /bundle patch \.\/cordis\.patch\.yml: invalid YAML/i)

  const aliasBomb = withPatch(
    '- &a [x, x]\n- &b [*a, *a]\n- &c [*b, *b]\n- &d [*c, *c]\n- &e [*d, *d]\n- &f [*e, *e]\n- &g [*f, *f]\n- &h [*g, *g]\n',
  )
  assert.equal(aliasBomb.ok, false)
  assert.match(aliasBomb.errors.join('; '), /excessive alias count/i)

  const cyclicRow = withPatch("- &r\n  id: session-query-sqlite\n  config: { path: ':memory:' }\n  insert: [*r]\n")
  assert.equal(cyclicRow.ok, false)
  assert.match(cyclicRow.errors.join('; '), /session-query-sqlite.*openAt/)

  const cyclicConfig = withPatch("- &loop\n  id: session-query-sqlite\n  config:\n    path: ':memory:'\n    self: *loop\n")
  assert.equal(cyclicConfig.ok, false)
  assert.match(cyclicConfig.errors.join('; '), /session-query-sqlite.*openAt/)

  const aliasedLastWins = withPatch(
    "- &bad\n  id: session-query-sqlite\n  config: { path: ':memory:' }\n"
    + "- id: session-query-sqlite\n  config: { path: ':memory:', openAt: never }\n"
    + '- *bad\n',
  )
  assert.equal(aliasedLastWins.ok, false)
  assert.match(aliasedLastWins.errors.join('; '), /session-query-sqlite.*openAt/)

  const cyclicRowNoConfig = withPatch('- &r\n  id: session-query-sqlite\n  insert: [*r]\n')
  assert.equal(cyclicRowNoConfig.ok, true, cyclicRowNoConfig.errors.join('; '))

  const tmp = makeFixture()
  try {
    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/cordis.patch.yml'), 'id: not-an-array\n')
    const nonArray = checkPack(tmp)
    assert.equal(nonArray.ok, false)
    assert.match(nonArray.errors.join('; '), /top-level YAML array/i)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('checkPack enforces bundled specimen RUN_SCHEMA_VERSION parity and gate validity (Pass -> Fail -> Pass)', () => {
  const tmp = makeFixture()
  const specimensDir = path.join(tmp, 'packages/bizsim-pack/specimens')
  const statePath = path.join(specimensDir, 'bp-chain-expansion/state.json')
  const originalState = fs.readFileSync(statePath, 'utf8')
  const parsed = JSON.parse(originalState) as { run_schema_version: number; session_id: string | null }
  try {
    // 1. Pass on clean current-schema specimen fixture.
    const clean = checkPack(tmp)
    assert.equal(
      clean.errors.some(error => /specimen/i.test(error)),
      false,
      `clean fixture must pass specimen checks: ${clean.errors.join('; ')}`,
    )

    // 2. Fail on downgraded coherent v12 specimen (all 14 gates pass, version check catches drift).
    const recordPath = path.join(specimensDir, 'bp-chain-expansion/RUN_RECORD.md')
    const currentPath = path.join(specimensDir, 'bp-chain-expansion/CURRENT.md')
    const originalRecord = fs.readFileSync(recordPath, 'utf8')
    const originalCurrent = fs.readFileSync(currentPath, 'utf8')
    fs.writeFileSync(statePath, `${JSON.stringify({ ...parsed, run_schema_version: 12 }, null, 2)}\n`)
    fs.writeFileSync(recordPath, originalRecord.replace('| run_schema_version | 14 |', '| run_schema_version | 12 |'))
    fs.writeFileSync(currentPath, originalCurrent.replace('- schema: 14', '- schema: 12'))
    const downgraded = checkPack(tmp)
    assert.equal(downgraded.ok, false)
    assert.match(downgraded.errors.join('; '), /specimen bp-chain-expansion run_schema_version is 12, expected current RUN_SCHEMA_VERSION/)

    // 3. Fail on leaked non-null session_id.
    fs.writeFileSync(recordPath, originalRecord)
    fs.writeFileSync(currentPath, originalCurrent)
    fs.writeFileSync(statePath, `${JSON.stringify({ ...parsed, session_id: 'session-leak' }, null, 2)}\n`)
    const leaked = checkPack(tmp)
    assert.equal(leaked.ok, false)
    assert.match(leaked.errors.join('; '), /specimen bp-chain-expansion.*session_id/)

    // 4. Restore -> Pass again.
    fs.writeFileSync(statePath, originalState)
    const restored = checkPack(tmp)
    assert.equal(
      restored.errors.some(error => /specimen/i.test(error)),
      false,
      `restored fixture must pass specimen checks: ${restored.errors.join('; ')}`,
    )

    // 5. Fail on symlinked specimens/ directory.
    const backup = path.join(tmp, 'specimens-backup')
    fs.renameSync(specimensDir, backup)
    fs.symlinkSync(backup, specimensDir)
    const symlinked = checkPack(tmp)
    assert.equal(symlinked.ok, false)
    assert.match(symlinked.errors.join('; '), /specimens\/ must not be a symlink/)

    // 6. Fail on missing specimens/ directory.
    fs.unlinkSync(specimensDir)
    const missing = checkPack(tmp)
    assert.equal(missing.ok, false)
    assert.match(missing.errors.join('; '), /specimens\/ missing or unreadable/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
