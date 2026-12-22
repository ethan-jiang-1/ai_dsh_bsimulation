import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { changedBase, changedPaths, selectPrePushPlan } from '../../../tools/dev/pre-push.ts'
import { selectCloseoutPlan } from '../../../tools/dev/lane-router.ts'

function git(cwd: string, args: readonly string[]): void {
  const result = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`)
}

const names = (plan: ReturnType<typeof selectPrePushPlan>): string[] =>
  plan.commands.map(command => command.join(' '))

test('a pack source renamed into docs keeps the pack lane', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pre-push-route-'))
  try {
    git(tmp, ['init'])
    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/src'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'docs'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/src/gate.ts'), 'export const gate = 1\n')
    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/src/other.ts'), 'export const other = 1\n')
    git(tmp, ['add', '.'])
    git(tmp, ['commit', '-m', 'initial'])
    git(tmp, ['mv', 'packages/bizsim-pack/src/gate.ts', 'docs/gate.md'])
    git(tmp, ['commit', '-m', 'move a pack source into docs'])

    const base = changedBase(tmp)
    assert.ok(base, 'the temp repo resolves a base commit')
    const committed = changedPaths(tmp, base)
    assert.ok(committed, 'git answered the committed changed paths')
    assert.ok(
      committed.includes('packages/bizsim-pack/src/gate.ts'),
      `a committed rename keeps the old path: ${committed.join(', ')}`,
    )
    assert.ok(committed.includes('docs/gate.md'), 'a committed rename keeps the new path')
    const plan = selectPrePushPlan(committed)
    assert.equal(plan.profile, 'pack')
    assert.deepEqual(names(plan), ['verify --strict-warnings', 'test:spec', 'test:client:whole'])

    // A staged, uncommitted rename is read from `git status --porcelain`; the old
    // path must survive there as well.
    git(tmp, ['mv', 'packages/bizsim-pack/src/other.ts', 'docs/other.md'])
    const staged = changedPaths(tmp, base)
    assert.ok(staged, 'git answered the staged changed paths')
    assert.ok(
      staged.includes('packages/bizsim-pack/src/other.ts'),
      `a staged rename keeps the old path: ${staged.join(', ')}`,
    )
    assert.equal(selectPrePushPlan(staged).profile, 'pack')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('changedPaths preserves line 1 leading status space for unstaged porcelain edits', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-push-unstaged-porcelain-'))
  try {
    git(tmp, ['init'])
    git(tmp, ['config', 'user.email', 'test@example.invalid'])
    git(tmp, ['config', 'user.name', 'Test'])
    const scaffold = path.join(tmp, 'packages/bizsim-pack/scaffold/AGENTS.md')
    fs.mkdirSync(path.dirname(scaffold), { recursive: true })
    fs.writeFileSync(scaffold, '# baseline\n')
    git(tmp, ['add', '.'])
    git(tmp, ['commit', '-m', 'init'])
    fs.writeFileSync(scaffold, '# edited\n')
    const paths = changedPaths(tmp, 'HEAD')
    assert.ok(paths, 'git returned unstaged paths')
    assert.ok(paths.includes('packages/bizsim-pack/scaffold/AGENTS.md'), `got: ${JSON.stringify(paths)}`)
    assert.equal(selectPrePushPlan(paths).profile, 'pack')
    assert.equal(selectCloseoutPlan(paths).profile, 'pack')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
