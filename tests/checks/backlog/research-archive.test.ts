import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { checkResearchShape } from '../../../checks/gates/research.ts'
import { archiveResearch, resolveResearchThread } from '../../../tools/backlog/research-archive.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

function git(root: string, args: readonly string[]): string {
  return execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function titlePage(slugTitle: string, archived: boolean): string {
  return [
    '---',
    'status: 已定性',
    'opened: 2026-01-01',
    '---',
    '',
    `# ${slugTitle}：这个问题为什么存在？`,
    '',
    '> 问题：这个问题为什么存在？',
    '> 消费者：用户委托（2026-01-01）',
    '> 产出的卡：—',
    '> 结论：因为。',
    `> 归档：${archived ? '2026-01-02' : '—'}`,
    '',
    '## 材料',
    '',
    '| 文件 | 作用 | 日期 |',
    '|---|---|---|',
  ].join('\n')
}

const ARCHIVE_INDEX = [
  '# research — 已归档的研究题',
  '',
  '## 怎么读',
  '',
  '导航。',
  '',
  '## 迁移规则',
  '',
  '`git mv`。',
  '',
  '## 设计与演进（1）',
  '',
  '| 题名 | 问题 | 材料 | 历史消费者 | 归档 |',
  '|---|---|---|---|---|',
  '| [2026-01-02-old/](2026-01-02-old/README.md) · 旧题 | 旧问题？ | 1 份 | — | 2026-01-02 |',
  '',
  '## 维护',
  '',
  '- 本页只列题名。',
  '',
].join('\n')

function makeRepoFixture(): string {
  const root = tempRoot('bsim-research-archive-')
  git(root, ['init', '-q'])
  write(root, 'docs/example.md', '# Example\n')
  write(root, '_backlog/research/README.md', [
    '# research — 研究题与活跃材料',
    '',
    '## 索引',
    '',
    '| 名头 | 问题 | 消费者 | 材料 |',
    '|---|---|---|---|',
    '| [2026-01-01-sample/](2026-01-01-sample/README.md) | 这个问题为什么存在？ | 用户委托（2026-01-01） | 1 份 |',
    '| [2026-01-02-other/](2026-01-02-other/README.md) | 另一个问题？ | — | 0 份 |',
    '',
    '归档题名见 [_archive/research/README.md](../_archive/research/README.md)。',
    '',
  ].join('\n'))
  write(root, '_backlog/_archive/research/README.md', ARCHIVE_INDEX)
  write(
    root,
    '_backlog/research/2026-01-01-sample/README.md',
    `${titlePage('sample', false)}\n| [sample.md](sample.md) | 主报告 | 2026-01-01 |\n\n`
    + '相关：[文档](../../../docs/example.md) · [旧归档](../../_archive/research/2026-01-02-old/README.md) · '
    + '[另一个活题](../2026-01-02-other/README.md) · [本题材料](sample.md)。\n',
  )
  write(root, '_backlog/research/2026-01-01-sample/sample.md', '---\ntopic: sample\nintent: q\n---\n\n# sample\n')
  write(root, '_backlog/research/2026-01-02-other/README.md', `${titlePage('other', false)}\n`)
  write(root, '_backlog/_archive/research/2026-01-02-old/README.md', `${titlePage('old', true)}\n`)
  git(root, ['add', '.'])
  git(root, ['commit', '-q', '-m', 'fixture'])
  return root
}

test('research:archive moves the thread, fills the banner, updates both indexes and repairs links', () => {
  const root = makeRepoFixture()
  try {
    const slug = '2026-01-01-sample'
    const before = fs.readFileSync(path.join(root, '_backlog/research/README.md'), 'utf8')
    assert.throws(() => archiveResearch(root, slug, { date: '2026-13-40' }), /real YYYY-MM-DD/)

    const dry = archiveResearch(root, 'sample', { date: '2026-01-03', dryRun: true })
    assert.equal(dry.dryRun, true)
    assert.equal(dry.moved, false)
    assert.equal(dry.slug, slug)
    assert.equal(fs.existsSync(path.join(root, '_backlog/research', slug)), true)
    assert.equal(fs.existsSync(path.join(root, `_backlog/_archive/research/${slug}`)), false)
    assert.equal(fs.readFileSync(path.join(root, '_backlog/research/README.md'), 'utf8'), before)

    const result = archiveResearch(root, slug, { date: '2026-01-03' })
    assert.equal(result.moved, true)
    assert.equal(result.alreadyArchived, false)
    const moved = path.join(root, `_backlog/_archive/research/${slug}`)
    assert.equal(fs.existsSync(path.join(root, '_backlog/research', slug)), false)
    assert.equal(fs.existsSync(path.join(moved, 'README.md')), true)

    const title = fs.readFileSync(path.join(moved, 'README.md'), 'utf8')
    assert.match(title, /^> 归档：2026-01-03$/m)
    assert.match(title, /\[文档\]\(\.\.\/\.\.\/\.\.\/\.\.\/docs\/example\.md\)/)
    assert.match(title, /\[旧归档\]\(\.\.\/2026-01-02-old\/README\.md\)/)
    assert.match(title, /\[另一个活题\]\(\.\.\/\.\.\/\.\.\/research\/2026-01-02-other\/README\.md\)/)
    assert.match(title, /\[本题材料\]\(sample\.md\)/)

    const liveIndex = fs.readFileSync(path.join(root, '_backlog/research/README.md'), 'utf8')
    assert.doesNotMatch(liveIndex, /2026-01-01-sample/)
    assert.match(liveIndex, /2026-01-02-other/)
    const archiveIndex = fs.readFileSync(path.join(root, '_backlog/_archive/research/README.md'), 'utf8')
    assert.match(archiveIndex, /^## 新归档（1）$/m)
    assert.match(archiveIndex, /\[2026-01-01-sample\/\]\(2026-01-01-sample\/README\.md\)/)
    assert.match(archiveIndex, /\| 2026-01-03 \|/)

    // git mv keeps the rename in the index, not a copy+delete.
    assert.match(git(root, ['status', '--porcelain']), /^R\s+.*2026-01-01-sample/m)

    // The research-shape gate accepts both shelves after the move.
    const shape = checkResearchShape(root)
    assert.deepEqual(shape.errors, [])

    // Re-running is a no-op and keeps the first archive date.
    const again = archiveResearch(root, slug, { date: '2026-01-04' })
    assert.equal(again.alreadyArchived, true)
    assert.equal(again.moved, false)
    assert.deepEqual(again.changed, [])
    assert.match(fs.readFileSync(path.join(moved, 'README.md'), 'utf8'), /^> 归档：2026-01-03$/m)
    const reread = fs.readFileSync(path.join(root, '_backlog/_archive/research/README.md'), 'utf8')
    assert.equal(reread.split('\n').filter(line => line.includes('2026-01-01-sample')).length, 1)
    assert.equal(again.slug, resolveResearchThread(root, 'sample'))
    assert.equal(archiveResearch(root, 'sample', { dryRun: true }).alreadyArchived, true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('research:archive rejects an unknown or ambiguous slug without touching files', () => {
  const root = makeRepoFixture()
  try {
    write(root, '_backlog/research/2026-02-01-sample/README.md', '# sample\n')
    const before = fs.readFileSync(path.join(root, '_backlog/research/README.md'), 'utf8')
    assert.throws(() => archiveResearch(root, 'sample'), /ambiguous/)
    assert.throws(() => archiveResearch(root, 'does-not-exist'), /not found/)
    assert.equal(fs.readFileSync(path.join(root, '_backlog/research/README.md'), 'utf8'), before)
    assert.equal(fs.existsSync(path.join(root, '_backlog/research/2026-01-01-sample')), true)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('research:archive leaves the live thread untouched when git mv fails', () => {
  const root = makeRepoFixture()
  try {
    fs.rmSync(path.join(root, '.git'), { recursive: true, force: true })
    const title = path.join(root, '_backlog/research/2026-01-01-sample/README.md')
    const index = path.join(root, '_backlog/research/README.md')
    const beforeTitle = fs.readFileSync(title, 'utf8')
    const beforeIndex = fs.readFileSync(index, 'utf8')
    assert.throws(() => archiveResearch(root, '2026-01-01-sample', { date: '2026-01-03' }), /git mv/)
    assert.equal(fs.readFileSync(title, 'utf8'), beforeTitle, 'no archive banner/link edit before the move succeeds')
    assert.equal(fs.readFileSync(index, 'utf8'), beforeIndex)
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/research/2026-01-01-sample')), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
