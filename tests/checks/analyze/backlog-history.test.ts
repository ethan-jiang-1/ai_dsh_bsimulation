import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import { checkDocsLinks } from '../../../checks/gates/docs-links.ts'
import { checkResearchShape } from '../../../checks/gates/research.ts'
import { backlogArchiveLedgerErrors, readBacklogLedger, writeBacklogLedger } from '../../../tools/backlog/archive-ledger.ts'
import { runBacklogGc } from '../../../tools/backlog/gc.ts'
import { nextBugId } from '../../../tools/backlog/new.ts'
import { resolveBacklogHistory, runCli } from '../../../probes/analyze/backlog-history.ts'

function write(root: string, rel: string, content: string): void {
  const abs = path.join(root, rel)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, content, 'utf8')
}

function initGitRepo(root: string): void {
  execFileSync('git', ['init'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: root, stdio: 'ignore' })
}

function commitAll(root: string, msg: string): string {
  execFileSync('git', ['add', '-A'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['commit', '-m', msg], { cwd: root, stdio: 'ignore' })
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
}

function createFixtureRepo(): { root: string; bug1: string; issue1: string; resDetail: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-backlog-history-'))
  initGitRepo(root)
  write(root, 'docs/README.md', '# Docs\n')
  write(root, 'docs/reference/surface-redirects.md', '# Redirects\n\n## Redirects\n\n| Retired path | Current path |\n|---|---|\n')
  write(root, '_backlog/bugs/README.md', '# Bugs\n\nNext BUG ID = 10\n')
  write(root, '_backlog/issues/README.md', '# Issues\n')
  write(root, '_backlog/research/README.md', '# Research\n\n| 题名 | 问题 | 消费者 | 材料 |\n|---|---|---|---|\n')
  write(root, 'probes/analyze/defect-families.json', JSON.stringify({ families: {}, bugs: {} }))

  const bug1 = '---\nstatus: 已修\nopened: 2026-10-01\nseverity: P1\nfix: abc\n---\n# BUG-001: historical crash\n'
  const bug2 = '---\nstatus: 已修\nopened: 2026-12-10\nseverity: P2\nfix: def\n---\n# BUG-002: hot bug\n'
  const issue1 = '---\nstatus: 已结\nopened: 2026-10-01\ntype: Task\n---\n# Old sealed issue body\n'
  const issue2 = '---\nstatus: 已结\nopened: 2026-12-10\ntype: Task\n---\n# Hot kept issue\n'
  const resReadme = '---\nstatus: 已定性\nopened: 2026-10-01\n---\n# Old research\n> 问题：why\n> 结论：Done\n> 归档：2026-10-02\n'
  const resDetail = '---\ntopic: deep\nintent: evidence\n---\nDetailed appendix body line.\n'

  write(root, '_backlog/_archive/bugs/BUG-001-first-bug.md', bug1)
  write(root, '_backlog/_archive/bugs/BUG-002-second-bug.md', bug2)
  write(root, '_backlog/_archive/issues/2026-10-01-old-issue.md', issue1)
  write(root, '_backlog/_archive/issues/2026-12-10-hot-issue.md', issue2)
  write(root, '_backlog/_archive/research/2026-10-02-old-res/README.md', resReadme)
  write(root, '_backlog/_archive/research/2026-10-02-old-res/detail.md', resDetail)
  write(root, '_backlog/_archive/research/README.md', [
    '# research — 已归档的研究题',
    '',
    '## 专题（1）',
    '',
    '| 题名 | 问题 | 材料 | 历史消费者 | 归档 |',
    '|---|---|---|---|---|',
    '| [2026-10-02-old-res/](2026-10-02-old-res/README.md) · Old | why | 1 份 | — | 2026-10-02 |',
    '',
  ].join('\n'))

  commitAll(root, 'seed archive')
  return { root, bug1, issue1, resDetail }
}

test('backlog:history restores pruned bug/issue/research byte-for-byte from parentSha and supports shallow-independent gates', () => {
  const { root, bug1, issue1, resDetail } = createFixtureRepo()
  try {
    const gc = runBacklogGc(root, {
      apply: true,
      pool: 'all',
      includeResearch: true,
      keepBugs: 1,
      keepIssues: 1,
      keepResearchDays: 30,
      now: '2026-12-13',
    })
    assert.ok(gc.parentSha)

    const byShortBug = resolveBacklogHistory(root, 'BUG-001')
    assert.equal(byShortBug.source, 'git-history')
    assert.equal(byShortBug.pool, 'bugs')
    assert.equal(byShortBug.content, bug1)

    const byZeroStripped = resolveBacklogHistory(root, 'BUG-1')
    assert.equal(byZeroStripped.content, bug1)

    const byFullStem = resolveBacklogHistory(root, 'BUG-001-first-bug')
    assert.equal(byFullStem.content, bug1)

    const byIssue = resolveBacklogHistory(root, '2026-10-01-old-issue')
    assert.equal(byIssue.source, 'git-history')
    assert.equal(byIssue.pool, 'issues')
    assert.equal(byIssue.content, issue1)

    const byResearchList = resolveBacklogHistory(root, '2026-10-02-old-res', { list: true })
    assert.equal(byResearchList.source, 'git-history')
    assert.equal(byResearchList.pool, 'research')
    assert.deepEqual(byResearchList.files, ['README.md', 'detail.md'])

    const byResearchFile = resolveBacklogHistory(root, '2026-10-02-old-res', { file: 'detail.md' })
    assert.equal(byResearchFile.content, resDetail)

    const hotKept = resolveBacklogHistory(root, 'BUG-002')
    assert.equal(hotKept.source, 'hot')
    assert.match(hotKept.path, /_backlog\/_archive\/bugs\/BUG-002-second-bug\.md/)

    // Commit cutover and verify daily gates work even if parentSha history were absent (shallow simulation)
    commitAll(root, 'gc cutover')
    assert.deepEqual(checkDocsLinks(root).errors, [])
    assert.deepEqual(checkResearchShape(root).errors, [])
    assert.deepEqual(backlogArchiveLedgerErrors(root), [])
    assert.equal(nextBugId(root), 10)

    // Missing parent commit error is actionable when shallow clone lacks parentSha
    const ledger = readBacklogLedger(root)
    assert.ok(ledger && ledger.epochs[0])
    const fakeLedger = {
      ...ledger,
      epochs: [{ ...ledger.epochs[0], parentSha: '0'.repeat(40) }],
    }
    writeBacklogLedger(root, fakeLedger)
    assert.throws(
      () => resolveBacklogHistory(root, 'BUG-001'),
      /unavailable locally.*git fetch --unshallow/,
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('backlog:history CLI handles --help, --list, --json, missing id, and bad flags', () => {
  const { root } = createFixtureRepo()
  try {
    runBacklogGc(root, {
      apply: true,
      pool: 'all',
      includeResearch: true,
      keepBugs: 1,
      keepIssues: 1,
      keepResearchDays: 30,
      now: '2026-12-13',
    })
    const out: string[] = []
    const err: string[] = []
    const io = {
      stdout: { write: (s: string) => out.push(s) },
      stderr: { write: (s: string) => err.push(s) },
    }
    assert.equal(runCli(['--help'], io, root), 0)
    assert.equal(runCli(['2026-10-02-old-res', '--list', '--json'], io, root), 0)
    assert.match(out.join(''), /detail\.md/)
    assert.equal(runCli(['BUG-999-missing'], io, root), 1)
    assert.match(err.join(''), /not found/)
    assert.equal(runCli(['--unknown'], io, root), 2)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('backlog:history disambiguates colliding issue/research stems via --pool, path prefix, and --file, and guards .. traversal', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-backlog-collision-'))
  initGitRepo(root)
  try {
    const prunedIssueBody = '---\nstatus: 已结\nopened: 2026-10-05\ntype: Task\n---\n# Colliding Pruned Issue\n'
    const prunedResReadme = '---\nstatus: 已定性\nopened: 2026-10-05\n---\n# Colliding Pruned Research\n> 问题：q\n> 消费者：—\n> 产出的卡：—\n> 归档：2026-10-06\n'
    const hotIssueBody = '---\nstatus: 已结\nopened: 2026-12-11\ntype: Task\n---\n# Hot Colliding Issue\n'
    const hotResReadme = '---\nstatus: 已定性\nopened: 2026-12-11\n---\n# Hot Colliding Research\n> 问题：q\n> 消费者：—\n> 产出的卡：—\n> 归档：2026-12-11\n'
    const hotResExtra = '---\ntopic: t\nintent: i\n---\nHot extra material\n'

    write(root, 'docs/README.md', '# Docs\n')
    write(root, 'docs/reference/surface-redirects.md', '# Redirects\n\n## Redirects\n\n| Retired path | Current path |\n|---|---|\n')
    write(root, '_backlog/bugs/README.md', '# Bugs\n\nNext BUG ID = 10\n')
    write(root, '_backlog/issues/README.md', '# Issues\n')
    write(root, '_backlog/research/README.md', '# Research\n\n| 题名 | 问题 | 消费者 | 材料 |\n|---|---|---|---|\n')
    write(root, 'probes/analyze/defect-families.json', JSON.stringify({ families: {}, bugs: {} }))

    write(root, '_backlog/_archive/issues/2026-10-05-shared-slug.md', prunedIssueBody)
    write(root, '_backlog/_archive/issues/2026-12-11-hot-shared.md', hotIssueBody)
    write(root, '_backlog/_archive/research/2026-10-05-shared-slug/README.md', prunedResReadme)
    write(root, '_backlog/_archive/research/2026-12-11-hot-shared/README.md', hotResReadme)
    write(root, '_backlog/_archive/research/2026-12-11-hot-shared/notes.md', hotResExtra)
    write(root, '_backlog/_archive/research/README.md', [
      '# research — 已归档的研究题',
      '',
      '## 专题（2）',
      '',
      '| 题名 | 问题 | 材料 | 历史消费者 | 归档 |',
      '|---|---|---|---|---|',
      '| [2026-12-11-hot-shared/](2026-12-11-hot-shared/README.md) · Hot | q | 2 份 | — | 2026-12-11 |',
      '| [2026-10-05-shared-slug/](2026-10-05-shared-slug/README.md) · Pruned | q | 1 份 | — | 2026-10-06 |',
      '',
    ].join('\n'))
    commitAll(root, 'seed collision')

    runBacklogGc(root, {
      apply: true,
      pool: 'all',
      includeResearch: true,
      keepBugs: 1,
      keepIssues: 1,
      keepResearchDays: 30,
      now: '2026-12-13',
    })

    // Pruned collision resolution
    const prunedIssue = resolveBacklogHistory(root, '2026-10-05-shared-slug', { pool: 'issues' })
    assert.equal(prunedIssue.pool, 'issues')
    assert.equal(prunedIssue.content, prunedIssueBody)

    const prunedByPath = resolveBacklogHistory(root, '_backlog/_archive/issues/2026-10-05-shared-slug.md')
    assert.equal(prunedByPath.pool, 'issues')
    assert.equal(prunedByPath.content, prunedIssueBody)

    const prunedRes = resolveBacklogHistory(root, '2026-10-05-shared-slug', { pool: 'research' })
    assert.equal(prunedRes.pool, 'research')
    assert.equal(prunedRes.content, prunedResReadme)

    const prunedResSlash = resolveBacklogHistory(root, '_backlog/_archive/research/2026-10-05-shared-slug/')
    assert.equal(prunedResSlash.pool, 'research')
    assert.equal(prunedResSlash.content, prunedResReadme)

    // Hot collision resolution (--pool & --file)
    const hotIssue = resolveBacklogHistory(root, '2026-12-11-hot-shared', { pool: 'issues' })
    assert.equal(hotIssue.pool, 'issues')
    assert.equal(hotIssue.content, hotIssueBody)

    const hotRes = resolveBacklogHistory(root, '2026-12-11-hot-shared', { file: 'notes.md' })
    assert.equal(hotRes.pool, 'research')
    assert.equal(hotRes.content, hotResExtra)

    // L2 --file .. escape guard
    assert.throws(
      () => resolveBacklogHistory(root, '2026-10-05-shared-slug', { pool: 'research', file: '..' }),
      /--file escapes research thread directory/,
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
