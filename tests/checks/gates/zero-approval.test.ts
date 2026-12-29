import { test } from 'vitest'
import assert from 'node:assert/strict'
import { checkZeroApproval } from '../../../checks/gates/zero-approval.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

function expectError(result: { ok: boolean; errors: readonly string[] }, pattern: RegExp, label?: string): void {
  assert.equal(result.ok, false, `${label} must go red`)
  assert.match(result.errors.join('; '), pattern, label)
}

test('zero-approval scan catches a carrier that names plugin_manager', () => {
  const root = tempRoot()
  write(root, 'packages/bizsim-pack/presets/lead/skills/intake/SKILL.md', 'Run `plugin_manager` to inspect installed bundles.')
  expectError(checkZeroApproval(root), /plugin_manager/, 'pack skill carrier')
})

test('zero-approval scan catches a manual that recommends a wider permission mode', () => {
  const root = tempRoot()
  write(root, 'packages/bizsim-pack/README.md', 'Launch with `--permission-mode danger-full-access` when a dialog appears.')
  write(root, '_dist/安装手册.md', '如遇弹窗，可在设置中切换 auto-approval 模式。')
  expectError(checkZeroApproval(root), /danger-full-access/, 'pack readme')
  expectError(checkZeroApproval(root), /auto-approval/, 'install manual')
})

test('zero-approval scan stays green on token-free carriers and refuses an empty scan', () => {
  const root = tempRoot()
  write(root, 'packages/bizsim-pack/src/lib/paths.ts', 'export const ok = 1\n')
  write(root, '_dist/安装手册.md', '双语文案，不含违禁词。\n')
  const clean = checkZeroApproval(root)
  assert.equal(clean.ok, true)
  assert.deepEqual(clean.errors, [])
  expectError(checkZeroApproval(tempRoot()), /no carrier files found/, 'empty scan')

  const bypass = tempRoot()
  write(bypass, 'packages/bizsim-pack/presets/lead/preset.patch.yml', 'approval: never\n')
  expectError(checkZeroApproval(bypass), /approval: never/, 'approval: never yaml bypass')

  const camel = tempRoot()
  write(camel, 'packages/bizsim-pack/src/lib/paths.ts', 'export const mode = "bypassPermissions"\n')
  expectError(checkZeroApproval(camel), /bypassPermissions/, 'bypassPermissions token')
})

test('rejects a quoted approval: never key in a shipped carrier', () => {
  const root = tempRoot()
  for (const shape of ['"approval": never\n', "'approval': never\n", '{"approval":"never"}\n']) {
    write(root, 'packages/bizsim-pack/presets/x.yml', shape)
    assert.equal(checkZeroApproval(root).ok, false, `${shape.trim()} must be rejected`)
  }
  write(root, 'packages/bizsim-pack/presets/x.yml', 'approval: never\n')
  assert.equal(checkZeroApproval(root).ok, false, 'the unquoted control must stay rejected')
})
