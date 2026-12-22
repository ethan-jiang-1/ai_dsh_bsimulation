import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { ROOT } from '../../helpers/paths.ts'
import { checkVendor } from '../../../checks/gates/vendor.ts'
import { cleanWorktree, createWorktree, isLiveMutantPool, listWorktrees } from '../../../tools/dev/worktree.ts'

test('isLiveMutantPool matches both pool directories and nested worker worktrees', () => {
  assert.equal(isLiveMutantPool(`/repo/runtime/tmp/mutants-pool-${process.pid}-1234/w0`), true)
  assert.equal(isLiveMutantPool(`/repo/runtime/tmp/mutants-pool-${process.pid}-1234`), true)
  assert.equal(isLiveMutantPool('/repo/runtime/tmp/mutants-pool-2147483646-1234/w0'), false)
  assert.equal(isLiveMutantPool('/repo/runtime/tmp/orphan-wt'), false)
})

test('worktree rejects path-traversal and malformed names', () => {
  assert.throws(() => createWorktree(ROOT, '../escape'), /invalid worktree name/)
  assert.throws(() => cleanWorktree(ROOT, 'a/b'), /invalid worktree name/)
})

test('createWorktree builds a clean vendor-coherent worktree with unified canonical paths and cleanWorktree removes both layers', { timeout: 180_000 }, () => {
  const name = `selftest-${process.pid}-${Date.now()}`
  let createdPath: string | null = null
  try {
    const info = createWorktree(ROOT, name, { ref: 'HEAD' })
    createdPath = info.path
    assert.equal(info.vendorAttached, true, 'expected vendor/dsh submodule worktree to attach')
    assert.ok(info.durationMs > 0, 'expected positive createWorktree durationMs')
    assert.ok(fs.existsSync(info.path))
    assert.ok(listWorktrees(ROOT).some(entry => entry.managed && entry.name === name))

    const rootStatus = execFileSync('git', ['status', '--porcelain'], { cwd: info.path, encoding: 'utf8' }).trim()
    const vendorStatus = execFileSync('git', ['-C', path.join(info.path, 'vendor', 'dsh'), 'status', '--porcelain'], { encoding: 'utf8' }).trim()
    assert.equal(rootStatus, '', `expected clean root worktree status, got: ${rootStatus}`)
    assert.equal(vendorStatus, '', `expected clean vendor worktree status, got: ${vendorStatus}`)

    const vendorGate = checkVendor(info.path)
    assert.equal(vendorGate.ok, true, `checkVendor failed in worktree: ${vendorGate.errors.join('; ')}`)

    // Canonical path unity: node_modules/@deepseek-ai/*, pack workspace links,
    // and direct relative vendor/dsh imports must all resolve inside this worktree,
    // never splitting across main checkout vendor/dsh and worktree vendor/dsh.
    const wtReal = fs.realpathSync(info.path)
    const rootVendorReal = fs.realpathSync(path.join(ROOT, 'vendor', 'dsh'))
    const viaNm = fs.realpathSync(path.join(info.path, 'node_modules/@deepseek-ai/dsh-credentials-local/lib/types/index.d.ts'))
    const viaRel = fs.realpathSync(path.join(info.path, 'vendor/dsh/packages/credentials/credentials/lib/types/index.d.ts'))
    const viaPack = fs.realpathSync(path.join(info.path, 'node_modules/dsh-bizsim-pack/package.json'))
    const viaPackDep = fs.realpathSync(path.join(info.path, 'packages/bizsim-pack/node_modules/@deepseek-ai/dsh-tool-bash/package.json'))
    const viaVendorDep = fs.realpathSync(
      path.join(info.path, 'vendor/dsh/packages/credentials/credentials-local/node_modules/@deepseek-ai/dsh-credentials/lib/types/index.d.ts'),
    )
    for (const [label, resolved] of [
      ['node_modules/@deepseek-ai/dsh-credentials-local', viaNm],
      ['vendor/dsh relative credentials', viaRel],
      ['node_modules/dsh-bizsim-pack', viaPack],
      ['packages/bizsim-pack/@deepseek-ai/dsh-tool-bash', viaPackDep],
      ['vendor/dsh internal @deepseek-ai/dsh-credentials', viaVendorDep],
    ] as const) {
      assert.ok(resolved.startsWith(`${wtReal}${path.sep}`), `${label} escaped worktree: ${resolved}`)
      assert.equal(resolved.startsWith(`${rootVendorReal}${path.sep}`), false, `${label} leaked into main vendor/dsh: ${resolved}`)
    }
    assert.equal(viaVendorDep, viaRel, 'internal vendor dep and direct relative import must resolve to the exact same canonical path')
  } finally {
    const removed = cleanWorktree(ROOT, name)
    assert.equal(removed, true, 'cleanWorktree should report removal')
    if (createdPath) assert.equal(fs.existsSync(createdPath), false, 'worktree directory must be removed')
    assert.equal(listWorktrees(ROOT).some(entry => entry.name === name), false, 'worktree must be unregistered from git')
  }
})
