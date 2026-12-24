import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import { checkDocsLinks } from '../../../checks/gates/docs-links.ts'
import { checkResearchShape } from '../../../checks/gates/research.ts'
import { analyzeBugEscapes } from '../../../probes/analyze/escape-rate.ts'
import {
  BACKLOG_ESCAPE_STATS_REL,
  BACKLOG_LEDGER_REL,
  backlogArchiveLedgerErrors,
  compressBugIntervals,
  createEmptyBacklogLedger,
  createEmptyEscapeStats,
  derivePrunedIds,
  emptyEscapeBucket,
  foldExpiredBuckets,
  mergeEscapeBuckets,
  readBacklogLedger,
  writeBacklogEscapeStats,
  writeBacklogLedger,
  type BacklogArchiveLedger,
} from '../../../tools/backlog/archive-ledger.ts'
import { runBacklogGc, runCli as runGcCli } from '../../../tools/backlog/gc.ts'
import { loadClassLedger, summarizeClasses } from '../../../tools/backlog/defect-class.ts'
import { nextBugId } from '../../../tools/backlog/new.ts'

function write(root: string, rel: string, content: string): void {
  const abs = path.join(root, rel)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, content, 'utf8')
}

function initGit(root: string): void {
  execFileSync('git', ['init'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: root, stdio: 'ignore' })
}

function commitAll(root: string, msg = 'fixture'): string {
  execFileSync('git', ['add', '-A'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['commit', '-m', msg], { cwd: root, stdio: 'ignore' })
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
}

function minimalRepo(opts: { git?: boolean } = {}): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-backlog-gc-'))
  if (opts.git) initGit(root)
  write(root, 'docs/README.md', '# Docs\n')
  write(root, 'docs/reference/surface-redirects.md', '# Redirects\n\n## Redirects\n\n| Retired path | Current path |\n|---|---|\n')
  write(root, '_backlog/bugs/README.md', '# Bugs\n\nNext BUG ID = 10\n')
  write(root, '_backlog/issues/README.md', '# Issues\n')
  write(root, '_backlog/research/README.md', '# Research\n\n| 题名 | 问题 | 消费者 | 材料 |\n|---|---|---|---|\n')
  write(root, '_backlog/_archive/research/README.md', [
    '# research — 已归档的研究题',
    '',
    '## 专题（0）',
    '',
    '| 题名 | 问题 | 材料 | 历史消费者 | 归档 |',
    '|---|---|---|---|---|',
    '',
    '## 维护',
    '',
    '- 索引维护说明。',
    '',
  ].join('\n'))
  write(root, 'probes/analyze/defect-families.json', JSON.stringify({
    families: {
      'gate-family': { label: 'Gate', owner: 'ops', asset: 'tests/checks/gates/surface.test.ts', status: 'live' },
    },
    bugs: {},
  }))
  return root
}

function makeBugCard(id: string, opened: string, extra: { family?: string; P0?: boolean; unattributed?: boolean } = {}): string {
  const severity = extra.P0 ? 'P0' : 'P2'
  return [
    '---',
    'status: 已修',
    `opened: ${opened}`,
    `severity: ${severity}`,
    'fix: fix-commit',
    ...(extra.family ? [`family: ${extra.family}`] : []),
    '---',
    '',
    `# ${id}: sample bug`,
    '',
    '## 本该红的检查',
    extra.unattributed ? '' : 'checks gate missed path',
    '',
    '## 修好判据',
    extra.unattributed ? '' : '- 永久回归: tests/checks/gates/surface.test.ts :: sample',
    '',
  ].join('\n')
}

function ledgerWithPruned(
  watermarkFloor: number,
  bugs: Array<readonly [number, number]>,
  issues: string[] = [],
  research: string[] = [],
): BacklogArchiveLedger {
  const epoch = {
    id: '2026-12-13-01',
    date: '2026-12-13',
    parentSha: 'a'.repeat(40),
    counts: { bugs: 0, issues: issues.length, research: research.length },
    bugs,
    issues,
    research,
  }
  const ledger = createEmptyBacklogLedger()
  ledger.watermark.nextBugIdFloor = watermarkFloor
  ledger.epochs = [epoch]
  ledger.prunedIds = derivePrunedIds(ledger.epochs)
  return ledger
}

test('ledger schema rejects monotonic nextBugIdFloor regression, deletion bypass, and disk disjointness conflicts', () => {
  const root = minimalRepo({ git: true })
  try {
    write(root, '_backlog/_archive/bugs/BUG-005-kept.md', makeBugCard('BUG-005', '2026-12-01'))
    const baseline = ledgerWithPruned(4, [[1, 4]])

    const regressed = ledgerWithPruned(3, [[1, 4]])
    writeBacklogLedger(root, regressed)
    writeBacklogEscapeStats(root, createEmptyEscapeStats())
    const errs1 = backlogArchiveLedgerErrors(root, { baselineLedger: baseline, baselineEscapeStats: null })
    assert.ok(errs1.some(e => e.includes('nextBugIdFloor') && e.includes('< max pruned bug ID')))

    const droppedFloor = ledgerWithPruned(2, [[1, 2]])
    writeBacklogLedger(root, droppedFloor)
    const errs2 = backlogArchiveLedgerErrors(root, { baselineLedger: baseline, baselineEscapeStats: null })
    assert.ok(errs2.some(e => e.includes('monotonic nextBugIdFloor regression')))
    assert.ok(errs2.some(e => e.includes('prunedIds.bugs lost previously pruned bug IDs')))

    // Lower README counter violates floor guard
    write(root, '_backlog/bugs/README.md', '# Bugs\n\nNext BUG ID = 4\n')
    writeBacklogLedger(root, baseline)
    const errs3 = backlogArchiveLedgerErrors(root, { baselineLedger: null, baselineEscapeStats: null })
    assert.ok(errs3.some(e => e.includes('Next BUG ID = 4 must exceed floor/max')))

    // Pruned bug still present on disk violates disjointness
    write(root, '_backlog/bugs/README.md', '# Bugs\n\nNext BUG ID = 10\n')
    write(root, '_backlog/_archive/bugs/BUG-002-orphan.md', makeBugCard('BUG-002', '2026-10-01'))
    const errs4 = backlogArchiveLedgerErrors(root, { baselineLedger: null, baselineEscapeStats: null })
    assert.ok(errs4.some(e => e.includes('pruned bug BUG-002-orphan still exists on disk')))

    // Deleting committed ledger.json or escape-stats.json fails closed instead of silent pass
    fs.rmSync(path.join(root, '_backlog/_archive/bugs/BUG-002-orphan.md'))
    commitAll(root, 'seed committed ledger')
    fs.rmSync(path.join(root, BACKLOG_ESCAPE_STATS_REL))
    const missingStatsErrs = backlogArchiveLedgerErrors(root)
    assert.ok(missingStatsErrs.some(e => e.includes('missing cold escape-stats snapshot')))

    fs.rmSync(path.join(root, BACKLOG_LEDGER_REL))
    const missingLedgerErrs = backlogArchiveLedgerErrors(root)
    assert.ok(missingLedgerErrs.some(e => e.includes('missing cold ledger')))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('nextBugId honors ledger nextBugIdFloor even when all old bug files were removed', () => {
  const root = minimalRepo()
  try {
    write(root, '_backlog/bugs/README.md', '# Bugs\n\nNext BUG ID = 10\n')
    const ledger = ledgerWithPruned(650, [[1, 650]])
    writeBacklogLedger(root, ledger)
    assert.equal(nextBugId(root), 651)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('docs-links accepts pruned inline pointers covered by ledger.json and fails on bogus typo IDs', () => {
  const root = minimalRepo()
  try {
    const ledger = ledgerWithPruned(40, compressBugIntervals([12, 40]), ['2026-10-15-old-task'])
    writeBacklogLedger(root, ledger)

    write(
      root,
      '_backlog/_archive/issues/2026-12-01-hot.md',
      [
        '---',
        'status: 已结',
        'opened: 2026-12-01',
        'type: Task',
        '---',
        '# Hot issue',
        '',
        'Refs `_backlog/_archive/issues/2026-10-15-old-task.md` and `_backlog/_archive/bugs/BUG-012-pruned.md`.',
      ].join('\n'),
    )
    assert.deepEqual(checkDocsLinks(root).errors, [])

    write(
      root,
      '_backlog/_archive/issues/2026-12-02-typo.md',
      [
        '---',
        'status: 已结',
        'opened: 2026-12-02',
        'type: Task',
        '---',
        '# Typo issue',
        '',
        'Bad refs `_backlog/_archive/issues/2099-01-01-typo.md` and `_backlog/_archive/bugs/BUG-9999-typo.md`.',
      ].join('\n'),
    )
    const result = checkDocsLinks(root)
    assert.equal(result.ok, false)
    assert.ok(result.errors.some(e => e.includes('2099-01-01-typo.md')))
    assert.ok(result.errors.some(e => e.includes('BUG-9999-typo.md')))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('research gate accepts linkless cold summary rows and rejects pruned slug still on disk', () => {
  const root = minimalRepo()
  try {
    const ledger = ledgerWithPruned(0, [], [], ['2026-10-01-pruned-topic'])
    writeBacklogLedger(root, ledger)
    write(root, '_backlog/_archive/research/README.md', [
      '# research — 已归档的研究题',
      '',
      '## 专题（0）',
      '',
      '| 题名 | 问题 | 材料 | 历史消费者 | 归档 |',
      '|---|---|---|---|---|',
      '',
      '## 冷史摘要',
      '',
      '| 题名 | 归档 | 结论摘要 | 锚点 |',
      '|---|---|---|---|',
      '| `2026-10-01-pruned-topic` | 2026-10-02 | Sealed summary | `1234567` |',
      '',
    ].join('\n'))
    assert.deepEqual(checkResearchShape(root).errors, [])

    write(root, '_backlog/_archive/research/2026-10-01-pruned-topic/README.md', [
      '---',
      'status: 已定性',
      'opened: 2026-10-01',
      '---',
      '# Pruned topic',
      '> 问题：q',
      '> 结论：c',
      '> 归档：2026-10-02',
    ].join('\n'))
    const res = checkResearchShape(root)
    assert.equal(res.ok, false)
    assert.ok(res.errors.some(e => e.includes('already pruned into')))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('foldExpiredBuckets folds buckets > 90 days into historicalRollup and mergeEscapeBuckets chooses commutative firstAsset', () => {
  const stats = createEmptyEscapeStats()
  const oldBucket = emptyEscapeBucket()
  oldBucket.total = 3
  oldBucket.archived = 3
  oldBucket.byFamily = { f1: { count: 1, openCount: 0, firstAsset: 'tests/z.spec.ts' } }
  const recentBucket = emptyEscapeBucket()
  recentBucket.total = 2
  recentBucket.archived = 2
  recentBucket.byFamily = { f1: { count: 1, openCount: 0, firstAsset: 'tests/a.spec.ts' } }
  stats.recentDailyBuckets['2026-08-01'] = oldBucket
  stats.recentDailyBuckets['2026-11-20'] = recentBucket

  const folded = foldExpiredBuckets(stats, '2026-12-13', 90)
  assert.equal(folded.historicalRollup.total, 3)
  assert.equal(Object.keys(folded.recentDailyBuckets).length, 1)
  assert.equal(folded.recentDailyBuckets['2026-11-20']?.total, 2)

  const ab = mergeEscapeBuckets(oldBucket, recentBucket)
  const ba = mergeEscapeBuckets(recentBucket, oldBucket)
  assert.equal(ab.byFamily.f1?.firstAsset, 'tests/a.spec.ts')
  assert.equal(ba.byFamily.f1?.firstAsset, 'tests/a.spec.ts')
})

test('backlog:gc enforces dry-run, fail-closed pin guards, dirty-file refusal, research flag, escape-rate parity, and idempotency', () => {
  const root = minimalRepo({ git: true })
  try {
    // Bugs: 4 archived (mix of > 90d, <= 90d, mapped family, P0 unattributed) + 1 active live bug
    write(root, '_backlog/_archive/bugs/BUG-001-old.md', makeBugCard('BUG-001', '2026-08-01', { family: 'gate-family' }))
    write(root, '_backlog/_archive/bugs/BUG-002-mid.md', makeBugCard('BUG-002', '2026-11-20', { P0: true, unattributed: true }))
    write(root, '_backlog/_archive/bugs/BUG-003-pinned-bug.md', makeBugCard('BUG-003', '2026-11-25'))
    write(root, '_backlog/_archive/bugs/BUG-004-hot.md', makeBugCard('BUG-004', '2026-12-10'))
    write(root, '_backlog/bugs/BUG-005-live.md', '---\nstatus: 调查中\nopened: 2026-12-12\nseverity: P1\n---\n# Live\nSee BUG-003-pinned-bug\n')

    // Issues: 3 archived (1 oldest pinned by docs link, 1 pruned, 1 kept) + active OpenSpec change pin
    write(root, '_backlog/_archive/issues/2026-09-01-live-pinned.md', '# Pinned by docs\n')
    write(root, '_backlog/_archive/issues/2026-09-10-prunable.md', '# Prunable issue\n')
    write(root, '_backlog/_archive/issues/2026-10-01-change-pinned.md', '# Pinned by openspec change\n')
    write(root, '_backlog/_archive/issues/2026-12-10-hot.md', '# Hot issue\n')
    write(root, 'docs/README.md', '# Docs\nRef [old](../_backlog/_archive/issues/2026-09-01-live-pinned.md)\n')
    write(root, 'openspec/changes/active-demo/proposal.md', '# Active\nUses 2026-10-01-change-pinned\n')

    // Research: 2 archived threads (1 > 30d prunable with cross-link in kept thread, 1 <= 30d kept)
    write(root, '_backlog/_archive/research/2026-09-15-old-topic/README.md', [
      '---',
      'status: 已定性',
      'opened: 2026-09-10',
      '---',
      '# Old topic',
      '> 问题：old q',
      '> 消费者：—',
      '> 产出的卡：—',
      '> 结论：Decided old approach is retired',
      '> 归档：2026-09-15',
    ].join('\n'))
    write(root, '_backlog/_archive/research/2026-12-01-hot-topic/README.md', [
      '---',
      'status: 已定性',
      'opened: 2026-11-30',
      '---',
      '# Hot topic',
      '> 问题：hot q',
      '> 消费者：—',
      '> 产出的卡：—',
      '> 结论：Keep hot approach',
      '> 归档：2026-12-01',
    ].join('\n'))
    write(root, '_backlog/_archive/research/README.md', [
      '# research — 已归档的研究题',
      '',
      '## 专题（2）',
      '',
      '| 题名 | 问题 | 材料 | 历史消费者 | 归档 |',
      '|---|---|---|---|---|',
      '| [2026-12-01-hot-topic/](2026-12-01-hot-topic/README.md) · Hot | hot q | 1 份 | [老题](2026-09-15-old-topic/README.md) | 2026-12-01 |',
      '| [2026-09-15-old-topic/](2026-09-15-old-topic/README.md) · Old | old q | 1 份 | — | 2026-09-15 |',
      '',
      '## 维护',
      '',
      '- 索引维护说明。',
      '',
    ].join('\n'))

    commitAll(root, 'initial baseline')
    const baselineEscape30 = analyzeBugEscapes(root, { days: 30, now: '2026-12-13' })
    const baselineEscape10 = analyzeBugEscapes(root, { days: 10, now: '2026-12-13' })

    // 1. Dry-run writes nothing
    const dry = runBacklogGc(root, {
      apply: false,
      pool: 'all',
      includeResearch: false,
      keepBugs: 1,
      keepIssues: 1,
      keepResearchDays: 30,
      now: '2026-12-13',
    })
    assert.equal(dry.mode, 'dry-run')
    assert.equal(fs.existsSync(path.join(root, BACKLOG_LEDGER_REL)), false)
    assert.ok(dry.notices.some(n => n.includes('--include-research')))
    assert.equal(dry.pruned.map(p => p.id).sort().join(','), '2026-09-10-prunable,BUG-001-old,BUG-002-mid')
    assert.ok(dry.skipped.some(s => s.id === 'BUG-003-pinned-bug' && s.reason.includes('BUG-005-live.md')))
    assert.ok(dry.skipped.some(s => s.id === '2026-09-01-live-pinned' && s.reason.includes('docs/README.md')))
    assert.ok(dry.skipped.some(s => s.id === '2026-10-01-change-pinned' && s.reason.includes('active-demo')))

    // 2. Dirty archive candidate refuses --apply
    fs.appendFileSync(path.join(root, '_backlog/_archive/bugs/BUG-001-old.md'), '\n# uncommitted edit\n')
    assert.throws(
      () => runBacklogGc(root, { apply: true, keepBugs: 1, keepIssues: 1, keepResearchDays: 30, now: '2026-12-13' }),
      /refusing backlog:gc --apply on uncommitted archive files/,
    )
    execFileSync('git', ['checkout', '--', '_backlog/_archive/bugs/BUG-001-old.md'], { cwd: root, stdio: 'ignore' })

    // 3. Apply all including research
    const applied = runBacklogGc(root, {
      apply: true,
      pool: 'all',
      includeResearch: true,
      keepBugs: 1,
      keepIssues: 1,
      keepResearchDays: 30,
      now: '2026-12-13',
    })
    assert.equal(applied.mode, 'apply')
    assert.ok(applied.epochId)
    assert.ok(applied.parentSha)
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/bugs/BUG-001-old.md')), false)
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/bugs/BUG-002-mid.md')), false)
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/bugs/BUG-003-pinned-bug.md')), true)
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/bugs/BUG-004-hot.md')), true)
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/issues/2026-09-10-prunable.md')), false)
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/issues/2026-09-01-live-pinned.md')), true)
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/research/2026-09-15-old-topic')), false)
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/research/2026-12-01-hot-topic')), true)

    // Exact escape-rate parity across windows
    const afterEscape30 = analyzeBugEscapes(root, { days: 30, now: '2026-12-13' })
    const afterEscape10 = analyzeBugEscapes(root, { days: 10, now: '2026-12-13' })
    assert.deepEqual(afterEscape30, baselineEscape30)
    assert.deepEqual(afterEscape10, baselineEscape10)

    // Git index reflects deletions immediately via git rm
    const trackedAfterGc = execFileSync('git', ['ls-files', '_backlog/_archive'], { cwd: root, encoding: 'utf8' })
      .trim()
      .split(/\r?\n/)
    assert.ok(!trackedAfterGc.includes('_backlog/_archive/bugs/BUG-001-old.md'))
    assert.ok(!trackedAfterGc.includes('_backlog/_archive/issues/2026-09-10-prunable.md'))

    // Gates stay green on disk after pruning (including research section count & neutralized link)
    assert.deepEqual(backlogArchiveLedgerErrors(root, { baselineLedger: null, baselineEscapeStats: null }), [])
    assert.deepEqual(checkResearchShape(root).errors, [])
    const updatedResReadme = fs.readFileSync(path.join(root, '_backlog/_archive/research/README.md'), 'utf8')
    assert.match(updatedResReadme, /^## 专题（1）$/m)
    assert.match(updatedResReadme, /^## 冷史摘要$/m)
    assert.doesNotMatch(updatedResReadme, /\]\(2026-09-15-old-topic\//)

    // 4. Second run is idempotent 0-op
    const ledgerSnapshot = JSON.stringify(readBacklogLedger(root))
    const second = runBacklogGc(root, {
      apply: true,
      pool: 'all',
      includeResearch: true,
      keepBugs: 1,
      keepIssues: 1,
      keepResearchDays: 30,
      now: '2026-12-13',
    })
    assert.equal(second.epochId, null)
    assert.equal(second.pruned.length, 0)
    assert.equal(JSON.stringify(readBacklogLedger(root)), ledgerSnapshot)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('backlog:gc skips candidates holding gitignored local artifacts while allowing OS dotfiles', () => {
  const root = minimalRepo({ git: true })
  try {
    write(root, '.gitignore', '*.log\n.DS_Store\n')
    write(root, '_backlog/_archive/research/2026-09-01-clean-old/README.md', [
      '---',
      'status: 已定性',
      'opened: 2026-09-01',
      '---',
      '# Clean old',
      '> 问题：q',
      '> 消费者：—',
      '> 产出的卡：—',
      '> 结论：Prunable even with OS dotfile',
      '> 归档：2026-09-01',
    ].join('\n'))
    write(root, '_backlog/_archive/research/2026-09-02-local-log/README.md', [
      '---',
      'status: 已定性',
      'opened: 2026-09-02',
      '---',
      '# Local log',
      '> 问题：q',
      '> 消费者：—',
      '> 产出的卡：—',
      '> 结论：Carries local log residue',
      '> 归档：2026-09-02',
    ].join('\n'))
    write(root, '_backlog/_archive/research/README.md', [
      '# research — 已归档的研究题',
      '',
      '## 专题（2）',
      '',
      '| 题名 | 问题 | 材料 | 历史消费者 | 归档 |',
      '|---|---|---|---|---|',
      '| [2026-09-01-clean-old/](2026-09-01-clean-old/README.md) · Clean | q | 1 份 | — | 2026-09-01 |',
      '| [2026-09-02-local-log/](2026-09-02-local-log/README.md) · Local | q | 1 份 | — | 2026-09-02 |',
      '',
    ].join('\n'))

    commitAll(root, 'seed')
    write(root, '_backlog/_archive/research/2026-09-01-clean-old/.DS_Store', 'finder')
    write(root, '_backlog/_archive/research/2026-09-02-local-log/trace.log', 'local log line\n')

    const res = runBacklogGc(root, {
      apply: true,
      pool: 'research',
      includeResearch: true,
      keepResearchDays: 30,
      now: '2026-12-13',
    })
    assert.deepEqual(res.pruned.map(p => p.id), ['2026-09-01-clean-old'])
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/research/2026-09-01-clean-old')), false)
    assert.ok(res.skipped.some(s => s.id === '2026-09-02-local-log' && s.reason.includes('gitignored local artifact')))
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/research/2026-09-02-local-log/trace.log')), true)
    assert.deepEqual(checkResearchShape(root).errors, [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('backlog:gc CLI validates flags cleanly', () => {
  const chunks: string[] = []
  const errs: string[] = []
  const io = {
    stdout: { write: (c: string) => chunks.push(c) },
    stderr: { write: (c: string) => errs.push(c) },
  }
  assert.equal(runGcCli(['--help'], io), 0)
  assert.match(chunks.join(''), /usage: pnpm backlog:gc/)
  assert.equal(runGcCli(['--bad-flag'], io), 2)
  assert.match(errs.join(''), /unknown argument/)
})

test('fails closed when archive ledger.json or escape-stats.json is corrupt', () => {
  const root = minimalRepo({ git: true })
  try {
    write(root, '_backlog/_archive/ledger.json', '{corrupt json')
    write(root, '_backlog/_archive/escape-stats.json', '{corrupt json')
    assert.throws(() => nextBugId(root), /corrupt JSON/)
    assert.throws(() => runBacklogGc(root, { apply: true, pool: 'bugs', keepBugs: 0, now: '2026-12-23' }), /corrupt JSON/)
    assert.equal(fs.readFileSync(path.join(root, '_backlog/_archive/ledger.json'), 'utf8'), '{corrupt json')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('backlog:gc seals pruned bug roundDates into defect-families.json before deleting cards', () => {
  const root = minimalRepo({ git: true })
  try {
    write(root, '_backlog/_archive/bugs/BUG-101-first.md', makeBugCard('BUG-101', '2026-12-20', { family: 'gate-family' }))
    write(root, '_backlog/_archive/bugs/BUG-102-second.md', makeBugCard('BUG-102', '2026-12-21', { family: 'gate-family' }))
    write(root, '_backlog/_archive/bugs/BUG-103-third.md', makeBugCard('BUG-103', '2026-12-22', { family: 'gate-family' }))
    commitAll(root, 'seed bugs')

    const res = runBacklogGc(root, { apply: true, pool: 'bugs', keepBugs: 1, now: '2026-12-24' })
    assert.equal(res.pruned.length, 2)
    const ledger = loadClassLedger(root)
    assert.deepEqual(ledger.families['gate-family']?.roundDates, ['2026-12-20', '2026-12-21'])
    const summary = summarizeClasses(root, ledger).get('gate-family')
    assert.ok(summary)
    assert.equal(summary.rounds, 3)
    assert.deepEqual(summary.dates, ['2026-12-20', '2026-12-21', '2026-12-22'])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
