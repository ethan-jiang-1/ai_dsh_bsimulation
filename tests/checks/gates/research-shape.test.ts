import { test } from 'vitest'
import assert from 'node:assert/strict'
import { checkResearchShape } from '../../../checks/gates/research.ts'
import { tempRoot, write } from '../../helpers/paths.mjs'

interface TitlePageOptions {
  status?: string
  conclusion?: string
  archive?: string
  materials?: readonly string[]
  consumers?: string
}

function titlePage(heading: string, {
  status = '调研中',
  conclusion = '—',
  archive = '—',
  materials = [],
  consumers = '—',
}: TitlePageOptions = {}): string {
  return `---
status: ${status}
opened: 2026-10-30
---

# ${heading}

> 问题：这轮研究要回答什么
> 消费者：${consumers}
> 产出的卡：—
> 结论：${conclusion}
> 归档：${archive}

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
${materials.map(name => `| [${name}](${name}) | 材料 | 2026-10-30 |`).join('\n')}
`
}

function legacyTitlePage(heading: string): string {
  return `# ${heading}

> 问题：这轮研究要回答什么
> 消费者：—（还没有卡）
> 产出的卡：—
> 归档：2026-10-30

## 材料
`
}

function material(topic = 'topic', intent = 'analysis') {
  return `---
topic: ${topic}
intent: ${intent}
---

# body
`
}

function indexPage(threads: readonly string[]): string {
  return `# research

| 名头 | 问题 | 消费者 | 材料 |
|---|---|---|---|
${threads.map(thread => `| [${thread}/](${thread}/README.md) | q | c | 1 |`).join('\n')}
`
}

function expectError(result: { ok: boolean; errors: readonly string[] }, pattern: RegExp, label?: string): void {
  assert.equal(result.ok, false, `${label} must go red`)
  assert.match(result.errors.join('; '), pattern, label)
}

test('shelf root may only hold README.md', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']))
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread'))
  write(root, '_backlog/research/loose-note.md', '# stray\n')
  expectError(checkResearchShape(root), /shelf root may only hold README\.md.*loose-note\.md/, 'flat file')
})

test('every research thread needs a title page', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']))
  write(root, '_backlog/research/2026-10-30-thread/material.md', material())
  expectError(checkResearchShape(root), /2026-10-30-thread: missing title page README\.md/, 'missing title page')
})

test('a live title page must carry frontmatter and the banner lines', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']))
  write(root, '_backlog/research/2026-10-30-thread/README.md', `# thread

> 问题：q
> 产出的卡：—
`)
  expectError(checkResearchShape(root), /missing frontmatter/, 'missing frontmatter')

  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread').replace('> 消费者：—\n', ''))
  expectError(checkResearchShape(root), /missing "> 消费者："/, 'missing header line')
})

test('已定性 needs a real conclusion', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']))
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread', { status: '已定性' }))
  expectError(checkResearchShape(root), /已定性 needs a real > 结论： line/, 'empty conclusion')
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread', { status: '已定性', conclusion: '答案是 x' }))
  assert.deepEqual(checkResearchShape(root).errors, [])
})

test('the shelf index must name every thread', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-listed']))
  write(root, '_backlog/research/2026-10-30-listed/README.md', titlePage('listed'))
  write(root, '_backlog/research/2026-10-30-forgotten/README.md', titlePage('forgotten'))
  expectError(checkResearchShape(root), /index does not name thread 2026-10-30-forgotten/, 'index')
})

test('a title page must name every material at its root', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']))
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread', { materials: ['named.md'] }))
  write(root, '_backlog/research/2026-10-30-thread/named.md', material())
  write(root, '_backlog/research/2026-10-30-thread/unnamed.md', material())
  expectError(checkResearchShape(root), /does not name material unnamed\.md/, 'material')
})

test('live materials need topic/intent and carry no status', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']))
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread', { materials: ['a.md'] }))
  write(root, '_backlog/research/2026-10-30-thread/a.md', '# no frontmatter\n')
  expectError(checkResearchShape(root), /missing frontmatter \(topic, intent\)/, 'material frontmatter')
  write(root, '_backlog/research/2026-10-30-thread/a.md', '---\ntopic: t\nintent: i\nstatus: 调研中\n---\n# body\n')
  expectError(checkResearchShape(root), /materials carry no status/, 'material status')
})

test('an archived thread needs a date, and legacy threads are not rewritten', () => {
  const root = tempRoot()
  write(root, '_backlog/_archive/research/README.md', indexPage(['2026-10-30-old']))
  write(root, '_backlog/_archive/research/2026-10-30-old/README.md', legacyTitlePage('old'))
  assert.deepEqual(checkResearchShape(root).errors, [])

  write(root, '_backlog/_archive/research/2026-10-30-new/README.md', titlePage('new', { archive: '—' }))
  write(root, '_backlog/_archive/research/README.md', indexPage(['2026-10-30-old', '2026-10-30-new']))
  expectError(checkResearchShape(root), /archived thread needs > 归档：YYYY-MM-DD/, 'archive date')
})

test('a compliant shelf passes, and candidates/ or binary assets are not materials', () => {
  const root = tempRoot()
  for (const shelf of ['_backlog/research', '_backlog/_archive/research']) {
    write(root, `${shelf}/README.md`, indexPage(['2026-10-30-thread']))
    write(root, `${shelf}/2026-10-30-thread/README.md`, titlePage('thread', {
      materials: ['analysis.md'],
      archive: shelf.includes('_archive') ? '2026-10-30' : '—',
    }))
    write(root, `${shelf}/2026-10-30-thread/analysis.md`, shelf.includes('_archive') ? '# analysis\n' : material())
    write(root, `${shelf}/2026-10-30-thread/candidates/kept.md`, '# candidate draft\n')
    write(root, `${shelf}/2026-10-30-thread/shot.png`, 'not a material')
  }
  const result = checkResearchShape(root)
  assert.deepEqual(result.errors, [])
  assert.equal(result.ok, true)
})

test('an unknown thread subdirectory is red', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']))
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread'))
  write(root, '_backlog/research/2026-10-30-thread/analysis/raw.md', '# raw\n')
  expectError(
    checkResearchShape(root),
    /2026-10-30-thread: unknown thread subdirectory: analysis/,
    'unknown subdirectory',
  )
})

test('an asset group may not carry Markdown, and its own subdirectories are red', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']))
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread'))
  write(root, '_backlog/research/2026-10-30-thread/ux/notes.md', '# notes\n')
  write(root, '_backlog/research/2026-10-30-thread/ux/shot.png', 'png')
  expectError(
    checkResearchShape(root),
    /2026-10-30-thread: asset group ux\/ may not contain Markdown: notes\.md/,
    'markdown asset',
  )

  write(root, '_backlog/research/2026-10-30-thread/ux/notes.md', '')
  write(root, '_backlog/research/2026-10-30-thread/ux/sub/deep.png', 'png')
  expectError(
    checkResearchShape(root),
    /2026-10-30-thread: nested directory is not allowed under ux\/: sub/,
    'nested group',
  )
})

test('an asset group needs at least two non-hidden files', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']))
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread'))
  write(root, '_backlog/research/2026-10-30-thread/diagrams/one.png', 'png')
  write(root, '_backlog/research/2026-10-30-thread/diagrams/.DS_Store', 'hidden')
  expectError(
    checkResearchShape(root),
    /2026-10-30-thread: asset group diagrams\/ needs at least two non-hidden files/,
    'single-file group',
  )
})

test('a nested directory under candidates/ is red', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread']))
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread'))
  write(root, '_backlog/research/2026-10-30-thread/candidates/sub/draft.md', '# draft\n')
  expectError(
    checkResearchShape(root),
    /2026-10-30-thread: nested directory is not allowed under candidates\/: sub/,
    'nested candidates',
  )
})

test('the shelf index may not name a missing thread', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', indexPage(['2026-10-30-thread', '2026-10-30-missing']))
  write(root, '_backlog/research/2026-10-30-thread/README.md', titlePage('thread'))
  expectError(
    checkResearchShape(root),
    /index names a missing thread: 2026-10-30-missing/,
    'reverse index',
  )
})

test('a closed set with candidates/ and two-file asset groups passes', () => {
  const root = tempRoot()
  for (const shelf of ['_backlog/research', '_backlog/_archive/research']) {
    write(root, `${shelf}/README.md`, indexPage(['2026-10-30-thread']))
    write(root, `${shelf}/2026-10-30-thread/README.md`, titlePage('thread', {
      materials: ['analysis.md'],
      archive: shelf.includes('_archive') ? '2026-10-30' : '—',
    }))
    write(root, `${shelf}/2026-10-30-thread/analysis.md`, shelf.includes('_archive') ? '# analysis\n' : material())
    write(root, `${shelf}/2026-10-30-thread/candidates/wip.md`, '# draft\n')
    write(root, `${shelf}/2026-10-30-thread/diagrams/a.png`, 'png')
    write(root, `${shelf}/2026-10-30-thread/diagrams/b.png`, 'png')
    write(root, `${shelf}/2026-10-30-thread/ux/a.png`, 'png')
    write(root, `${shelf}/2026-10-30-thread/ux/b.png`, 'png')
    write(root, `${shelf}/2026-10-30-thread/shot.png`, 'png')
  }
  const result = checkResearchShape(root)
  assert.deepEqual(result.errors, [])
  assert.equal(result.ok, true)
})

test('a missing shelf is not an error', () => {
  const result = checkResearchShape(tempRoot())
  assert.equal(result.ok, true)
  assert.deepEqual(result.errors, [])
})
