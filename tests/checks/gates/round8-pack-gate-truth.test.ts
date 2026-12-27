import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { checkPack } from '../../../checks/gates/pack.ts'
import { checkZeroApproval } from '../../../checks/gates/zero-approval.ts'
import { ROOT } from '../../helpers/paths.ts'

function makeFixture(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r8-pack-'))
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

test('rejects a quoted approval: never key in a shipped carrier', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r8-approval-'))
  try {
    fs.mkdirSync(path.join(root, 'packages/bizsim-pack/presets'), { recursive: true })
    for (const shape of ['"approval": never\n', "'approval': never\n", '{"approval":"never"}\n']) {
      fs.writeFileSync(path.join(root, 'packages/bizsim-pack/presets/x.yml'), shape)
      assert.equal(checkZeroApproval(root).ok, false, `${shape.trim()} must be rejected`)
    }
    fs.writeFileSync(path.join(root, 'packages/bizsim-pack/presets/x.yml'), 'approval: never\n')
    assert.equal(checkZeroApproval(root).ok, false, 'the unquoted control must stay rejected')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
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

test('checkPack enforces bundled specimen RUN_SCHEMA_VERSION parity and gate validity (Pass -> Fail -> Pass)', () => {
  const tmp = makeFixture()
  const specimensDir = path.join(tmp, 'packages/bizsim-pack/specimens')
  const statePath = path.join(specimensDir, 'cafe-payback/state.json')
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
    const recordPath = path.join(specimensDir, 'cafe-payback/RUN_RECORD.md')
    const currentPath = path.join(specimensDir, 'cafe-payback/CURRENT.md')
    const originalRecord = fs.readFileSync(recordPath, 'utf8')
    const originalCurrent = fs.readFileSync(currentPath, 'utf8')
    fs.writeFileSync(statePath, `${JSON.stringify({ ...parsed, run_schema_version: 12 }, null, 2)}\n`)
    fs.writeFileSync(recordPath, originalRecord.replace('| run_schema_version | 14 |', '| run_schema_version | 12 |'))
    fs.writeFileSync(currentPath, originalCurrent.replace('- schema: 14', '- schema: 12'))
    const downgraded = checkPack(tmp)
    assert.equal(downgraded.ok, false)
    assert.match(downgraded.errors.join('; '), /specimen cafe-payback run_schema_version is 12, expected current RUN_SCHEMA_VERSION/)

    // 3. Fail on leaked non-null session_id.
    fs.writeFileSync(recordPath, originalRecord)
    fs.writeFileSync(currentPath, originalCurrent)
    fs.writeFileSync(statePath, `${JSON.stringify({ ...parsed, session_id: 'session-leak' }, null, 2)}\n`)
    const leaked = checkPack(tmp)
    assert.equal(leaked.ok, false)
    assert.match(leaked.errors.join('; '), /specimen cafe-payback.*session_id/)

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
