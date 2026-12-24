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
