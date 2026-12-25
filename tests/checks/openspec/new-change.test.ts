import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { repoRoot } from '../../../checks/gates/lib.ts'
import { checkChangeShape } from '../../../checks/gates/openspec.ts'

const root = repoRoot()

test('the scaffolder --no-issue source_issue passes the shape gate', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-new-change-'))
  try {
    fs.cpSync(path.join(root, 'checks'), path.join(tmp, 'checks'), { recursive: true })
    fs.cpSync(path.join(root, 'tools'), path.join(tmp, 'tools'), { recursive: true })
    fs.cpSync(path.join(root, 'probes/analyze'), path.join(tmp, 'probes/analyze'), { recursive: true })
    fs.cpSync(path.join(root, 'openspec/schemas'), path.join(tmp, 'openspec/schemas'), { recursive: true })
    fs.copyFileSync(path.join(root, 'openspec/config.yaml'), path.join(tmp, 'openspec/config.yaml'))
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir')

    execFileSync(process.execPath, ['tools/openspec/new-change.ts', 'probe', '--no-issue', '--no-spec'], {
      cwd: tmp,
      encoding: 'utf8',
    })

    const changeDir = path.join(tmp, 'openspec/changes/probe')
    const metadata = fs.readFileSync(path.join(changeDir, '.openspec.yaml'), 'utf8')
    assert.match(metadata, /^schema: bizsim$/m)
    assert.match(metadata, /^skip_specs: true$/m)
    const proposal = fs.readFileSync(path.join(changeDir, 'proposal.md'), 'utf8')
    assert.match(proposal, /^- source_issue: none$/m)

    const errors = checkChangeShape(tmp, changeDir)
    assert.doesNotMatch(errors.join('; '), /source_issue/, 'a no-issue scaffold must not fail source_issue')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('the scaffolder refuses an unready or pending source card', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-new-change-pending-'))
  try {
    fs.cpSync(path.join(root, 'checks'), path.join(tmp, 'checks'), { recursive: true })
    fs.cpSync(path.join(root, 'tools'), path.join(tmp, 'tools'), { recursive: true })
    fs.cpSync(path.join(root, 'probes/analyze'), path.join(tmp, 'probes/analyze'), { recursive: true })
    fs.cpSync(path.join(root, 'openspec/schemas'), path.join(tmp, 'openspec/schemas'), { recursive: true })
    fs.copyFileSync(path.join(root, 'openspec/config.yaml'), path.join(tmp, 'openspec/config.yaml'))
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir')
    fs.mkdirSync(path.join(tmp, '_backlog/issues'), { recursive: true })
    fs.writeFileSync(path.join(tmp, '_backlog/issues/card.md'), `# Issue: card

> 立卡: 2026-10-25 | 状态: 推敲中 | 类型: Task

## 问题与期望结果

x

## Change map

- change_count: pending
- changes: none
- why_this_many: capability boundary is not decided
- not_split_because: not applicable yet
- landing_order: not applicable yet

## 验收标准

- x
`, 'utf8')
    assert.throws(
      () => execFileSync(process.execPath, ['tools/openspec/new-change.ts', 'probe', '--issue', 'card', '--no-spec'], {
        cwd: tmp,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
      (error: unknown) => {
        const stderr = error !== null && typeof error === 'object' && 'stderr' in error ? String(error.stderr) : ''
        return /not 待落地/.test(stderr)
      },
    )
    assert.equal(fs.existsSync(path.join(tmp, 'openspec/changes/probe')), false)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('the scaffolder links a ready issue but leaves it 待落地', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-new-change-ready-'))
  try {
    fs.cpSync(path.join(root, 'checks'), path.join(tmp, 'checks'), { recursive: true })
    fs.cpSync(path.join(root, 'tools'), path.join(tmp, 'tools'), { recursive: true })
    fs.cpSync(path.join(root, 'probes/analyze'), path.join(tmp, 'probes/analyze'), { recursive: true })
    fs.cpSync(path.join(root, 'openspec/schemas'), path.join(tmp, 'openspec/schemas'), { recursive: true })
    fs.copyFileSync(path.join(root, 'openspec/config.yaml'), path.join(tmp, 'openspec/config.yaml'))
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir')
    fs.mkdirSync(path.join(tmp, '_backlog/issues'), { recursive: true })
    fs.writeFileSync(path.join(tmp, '_backlog/issues/card.md'), `---
status: 待落地
opened: 2026-10-25
type: Task
---

# Issue: card

## 问题与期望结果

x

## 方案与取舍

y

## 验收标准

- observable

## Change map

- change_count: 1
- changes: \`probe\`
- why_this_many: one boundary
- not_split_because: one landing
- landing_order: 1/1
`, 'utf8')
    execFileSync(process.execPath, ['tools/openspec/new-change.ts', 'probe', '--issue', 'card', '--no-spec'], {
      cwd: tmp,
      encoding: 'utf8',
    })
    const text = fs.readFileSync(path.join(tmp, '_backlog/issues/card.md'), 'utf8')
    assert.match(text, /^status: 待落地$/m)
    assert.match(text, /- change: `probe` \(proposed\)/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('one fix change can carry related bugs', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-new-change-bugs-'))
  try {
    fs.cpSync(path.join(root, 'checks'), path.join(tmp, 'checks'), { recursive: true })
    fs.cpSync(path.join(root, 'tools'), path.join(tmp, 'tools'), { recursive: true })
    fs.cpSync(path.join(root, 'probes/analyze'), path.join(tmp, 'probes/analyze'), { recursive: true })
    fs.cpSync(path.join(root, 'openspec/schemas'), path.join(tmp, 'openspec/schemas'), { recursive: true })
    fs.copyFileSync(path.join(root, 'openspec/config.yaml'), path.join(tmp, 'openspec/config.yaml'))
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir')
    fs.mkdirSync(path.join(tmp, '_backlog/bugs'), { recursive: true })
    const bug = (id: string): string => `---
status: 修就绪
opened: 2026-10-25
severity: P2
fix: none
---

# Bug: ${id}

## 症状

s

## 根因

r

## 复现

p

## 修好判据

- 永久回归: tests/bug.spec.mjs :: a bug regression

## 修复关联

\`tests/bug.spec.mjs\`
`
    fs.writeFileSync(path.join(tmp, '_backlog/bugs/bug-a.md'), bug('a'), 'utf8')
    fs.writeFileSync(path.join(tmp, '_backlog/bugs/bug-b.md'), bug('b'), 'utf8')

    execFileSync(process.execPath, [
      'tools/openspec/new-change.ts', 'probe', '--issue', 'bug-a', '--carried', 'bug-b', '--no-spec',
    ], { cwd: tmp, encoding: 'utf8' })

    for (const id of ['bug-a', 'bug-b']) {
      const text = fs.readFileSync(path.join(tmp, `_backlog/bugs/${id}.md`), 'utf8')
      assert.match(text, /^fix: probe$/m, `${id} was not linked to the fix change`)
    }
    const proposal = fs.readFileSync(path.join(tmp, 'openspec/changes/probe/proposal.md'), 'utf8')
    assert.match(proposal, /- source_issue: `bug-a`/)
    assert.match(proposal, /- carried_issues: `bug-b`/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('the scaffolder warns, without blocking, when another active change exists', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-new-change-active-'))
  try {
    fs.cpSync(path.join(root, 'checks'), path.join(tmp, 'checks'), { recursive: true })
    fs.cpSync(path.join(root, 'tools'), path.join(tmp, 'tools'), { recursive: true })
    fs.cpSync(path.join(root, 'probes/analyze'), path.join(tmp, 'probes/analyze'), { recursive: true })
    fs.cpSync(path.join(root, 'openspec/schemas'), path.join(tmp, 'openspec/schemas'), { recursive: true })
    fs.copyFileSync(path.join(root, 'openspec/config.yaml'), path.join(tmp, 'openspec/config.yaml'))
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir')

    const first = spawnSync(process.execPath, ['tools/openspec/new-change.ts', 'first', '--no-issue', '--no-spec'], {
      cwd: tmp,
      encoding: 'utf8',
    })
    assert.equal(first.status, 0, first.stderr)
    assert.doesNotMatch(first.stderr, /other active change/)

    const second = spawnSync(process.execPath, ['tools/openspec/new-change.ts', 'second', '--no-issue', '--no-spec'], {
      cwd: tmp,
      encoding: 'utf8',
    })
    assert.equal(second.status, 0, second.stderr)
    assert.match(second.stderr, /warning: 1 other active change\(s\) already exist \(first\)/)
    assert.equal(fs.existsSync(path.join(tmp, 'openspec/changes/second')), true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
