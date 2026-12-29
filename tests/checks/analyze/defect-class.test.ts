import fs from 'node:fs'
import path from 'node:path'
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  CLASS_LEDGER_REL,
  bugIdOf,
  canonicalBugId,
  classAssetProblems,
  classGateErrors,
  classSlugProblem,
  isLocalEscalation,
  loadClassLedger,
  readClassClaim,
  resolveClass,
  roundOrdinal,
  summarizeClasses,
} from '../../../tools/backlog/defect-class.ts'
import { ROOT, tempRoot, write } from '../../helpers/paths.ts'

function ledger(root: string, families: Record<string, unknown>, bugs: Record<string, string> = {}): void {
  // a class row's asset must be a real file, or minting a class is free
  write(root, 'tests/a.spec.ts', '// class asset\n')
  write(root, CLASS_LEDGER_REL, JSON.stringify({ schema: 1, families, bugs }))
}

function card(root: string, rel: string, body: string): string {
  return write(root, rel, body)
}

const READY_CARD = (family: string, grouping: string, opened = '2026-12-23'): string => {
  const premise = /第几轮:\s*(?:[2-9]|\d{2,})/.test(grouping) && !grouping.includes('前提证伪')
    ? '\n- 前提证伪: the prior premise was falsified by a counterexample'
    : ''
  return `---
status: 调查中
opened: ${opened}
severity: P1
fix: none
family: ${family}
---

# BUG-1: sample

## 根因

r

${grouping}${premise}

## 修好判据

- 永久回归: tests/a.spec.ts :: r
`
}

test('a class key is mechanism-named: wave, date, ticket and shape tokens are refused', () => {
  assert.equal(classSlugProblem('shell-guard-parsegap'), null)
  assert.equal(classSlugProblem('untrusted-parse-bounds'), null)
  assert.match(classSlugProblem('round6-shell-guard-parsegap') ?? '', /wave-scoped/)
  assert.match(classSlugProblem('shell-wave2-guard') ?? '', /wave-scoped/)
  assert.match(classSlugProblem('guard-r7') ?? '', /wave-scoped/)
  assert.match(classSlugProblem('shell-2026-12-21') ?? '', /date or ticket id/)
  assert.match(classSlugProblem('bug-910-shell') ?? '', /date or ticket id/)
  assert.match(classSlugProblem('Shell_Guard') ?? '', /not a lowercase kebab-case slug/)
  assert.match(classSlugProblem('none') ?? '', /must name its defect class/)
  assert.equal(classSlugProblem('none', { allowNone: true }), null)
  assert.match(classSlugProblem('') ?? '', /missing/)
})

test('the registry lookup is padding-insensitive and survives a malformed file', () => {
  const root = tempRoot()
  ledger(root, { 'fam-a': { label: 'A', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' } }, { 'BUG-074': 'fam-a' })
  const loaded = loadClassLedger(root)
  assert.deepEqual(Object.keys(loaded.bugs), ['BUG-74'])
  assert.equal(resolveClass('BUG-0074-thing', 'none', loaded), 'fam-a')
  assert.equal(canonicalBugId('BUG-0074-thing'), 'BUG-74')
  assert.equal(bugIdOf('BUG-0074-thing'), 'BUG-0074')

  write(root, CLASS_LEDGER_REL, '{ not json')
  assert.deepEqual(loadClassLedger(root), { families: {}, bugs: {} })
})

test('the registry wins over a wave-scoped frontmatter value, and an unregistered slug reads as unmapped', () => {
  const loaded = { families: {}, bugs: { 'BUG-910': 'host-grammar-parsegap' } }
  assert.equal(resolveClass('BUG-910-x', 'round3-shell-guard-bash-semantics', loaded), 'host-grammar-parsegap')
  assert.equal(resolveClass('BUG-911-x', 'round6-shell-guard-parsegap', loaded), 'unmapped')
  assert.equal(resolveClass('BUG-912-x', 'shell-guard-parsegap', loaded), 'shell-guard-parsegap')
  assert.equal(resolveClass('BUG-913-x', 'none', loaded), 'unmapped')
})

test('a round is a distinct date, so one wave of ten cards is one round and three dates are three', () => {
  const root = tempRoot()
  ledger(root, { 'fam-a': { label: 'A', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' } })
  const archive = (id: string, opened: string): void => {
    card(root, `_backlog/_archive/bugs/${id}.md`, `---
status: 已修
opened: ${opened}
severity: P1
fix: fix-${id}
family: fam-a
---

# ${id}

## 根因

r
`)
  }
  archive('BUG-900', '2026-12-21')
  archive('BUG-901', '2026-12-21')
  archive('BUG-902', '2026-12-22')
  card(root, '_backlog/bugs/BUG-903.md', READY_CARD('fam-a', '## 修复编组\n- 编组: solo\n- 第几轮: 3\n- 升格: none\n'))

  const summaries = summarizeClasses(root)
  const summary = summaries.get('fam-a')
  assert.ok(summary)
  assert.equal(summary.count, 4)
  assert.deepEqual(summary.dates, ['2026-12-21', '2026-12-22', '2026-12-23'])
  assert.equal(summary.rounds, 3)
  assert.equal(roundOrdinal(summary, summary.cards[0]!), 1)
  assert.equal(roundOrdinal(summary, summary.cards[1]!), 1)
  assert.equal(roundOrdinal(summary, summary.cards[2]!), 2)
  assert.equal(roundOrdinal(summary, summary.cards[3]!), 3)
})

test('the class gate refuses an unregistered slug, a placeholder row, and a card the registry contradicts', () => {
  const root = tempRoot()
  ledger(root, { 'fam-a': { label: 'A', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' } })
  const grouping = '## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 1\n- 升格: none\n'
  const errorsFor = (family: string, status = '修就绪', text = READY_CARD(family, grouping)): string[] =>
    classGateErrors(root, { id: 'BUG-1', text, fm: { family, opened: '2026-12-23' }, status })

  assert.deepEqual(errorsFor('fam-a'), [])
  assert.match(errorsFor('fam-b').join('; '), /is not registered/)
  assert.match(errorsFor('none').join('; '), /must name its defect class/)
  assert.match(errorsFor('round6-fam-a').join('; '), /wave-scoped/)

  // a registered row with placeholder metadata is still a hole
  ledger(root, { 'fam-a': { label: 'fam-a', owner: '-', asset: '-', status: 'live' } })
  assert.match(errorsFor('fam-a').join('; '), /placeholder label\/owner\/asset\/status/)

  // the registry is the authority: a card that disagrees with it is red
  ledger(root, {
    'fam-a': { label: 'A', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' },
    'fam-b': { label: 'B', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' },
  }, { 'BUG-1': 'fam-b' })
  assert.match(errorsFor('fam-a').join('; '), /disagrees with .*maps this bug to "fam-b"/)

  // an unclassified live card cannot dodge the recurrence gate
  ledger(root, { unclassified: { label: 'U', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' } })
  assert.match(errorsFor('unclassified').join('; '), /`unclassified` is a historical bucket/)

  // 调查中 may still be unclassified: the class is unknown before diagnosis
  assert.deepEqual(errorsFor('none', '调查中'), [])
})

test('the declared round must match the ledger, and a third local patch is refused', () => {
  const root = tempRoot()
  ledger(root, { 'fam-a': { label: 'A', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' } })
  for (const [id, opened] of [['BUG-900', '2026-12-21'], ['BUG-901', '2026-12-22']] as const) {
    card(root, `_backlog/_archive/bugs/${id}.md`, `---
status: 已修
opened: ${opened}
severity: P1
fix: fix-${id}
family: fam-a
---

# ${id}

## 根因

r
`)
  }
  // the live card must be on disk: the round is read from the ledger, not from
  // the text handed to the gate
  const errorsFor = (grouping: string): string[] => {
    const text = READY_CARD('fam-a', grouping)
    card(root, '_backlog/bugs/BUG-902.md', text)
    return classGateErrors(root, { id: 'BUG-902', text, fm: { family: 'fam-a', opened: '2026-12-23' }, status: '修就绪' })
  }

  assert.match(errorsFor('## 修复编组\n- 编组: solo\n- 类别: fam-a\n').join('; '), /needs `- 第几轮: <n>`/)
  assert.match(errorsFor('## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 1\n- 升格: none\n').join('; '), /declares 第几轮 1 but the ledger says 3/)
  assert.match(
    errorsFor('## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: none\n- 局部补丁理由: already differential\n').join('; '),
    /a third local patch is refused/,
  )
  assert.match(
    errorsFor('## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: pbt\n').join('; '),
    /升格资产 is empty/,
  )
  assert.match(
    errorsFor('## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: pbt\n- 升格资产: tests/missing.spec.ts\n').join('; '),
    /does not exist/,
  )
  assert.match(
    errorsFor('## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: not-a-known-escalation\n').join('; '),
    /is not one of/,
  )
  write(root, 'tests/hitl/bash-differential.e2e.ts', '// asset\n')
  assert.deepEqual(
    errorsFor('## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: differential-oracle\n- 升格资产: tests/hitl/bash-differential.e2e.ts\n'),
    [],
  )
  const noPremise = READY_CARD('fam-a', '## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: differential-oracle\n- 升格资产: tests/hitl/bash-differential.e2e.ts\n')
    .replace('\n- 前提证伪: the prior premise was falsified by a counterexample', '')
  assert.match(
    classGateErrors(root, { id: 'BUG-907', text: noPremise, fm: { family: 'fam-a', opened: '2026-12-23' }, status: '修就绪' }).join('; '),
    /前提证伪/,
  )
  write(root, 'docs/readme.md', '# not a test\n')
  assert.match(
    errorsFor('## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: differential-oracle\n- 升格资产: docs/readme.md\n').join('; '),
    /must be a test file under tests\//,
  )
  assert.deepEqual(errorsFor('## 修复编组\n- 类别: fam-a\n- 第几轮: 3\n- 升格: differential-oracle\n- 升格资产: tests/hitl/bash-differential.e2e.ts\n'), [
    '## 修复编组 needs `- 编组: <solo | cluster>`',
  ])
})

test('readClassClaim reads both colon forms and isLocalEscalation names the local answers', () => {
  const claim = readClassClaim(`## 修复编组

- 编组：cluster
- 第几轮: 2
- 升格：none
- 局部补丁理由: vendor owns the parser
`)
  assert.equal(claim.grouping, 'cluster')
  assert.equal(claim.round, 2)
  assert.equal(claim.escalation, 'none')
  assert.equal(claim.localReason, 'vendor owns the parser')
  assert.equal(readClassClaim('## 修复编组\n\n<!-- - 编组: cluster -->\n').grouping, null)
  assert.equal(isLocalEscalation('none'), true)
  assert.equal(isLocalEscalation('局部'), true)
  assert.equal(isLocalEscalation(null), true)
  assert.equal(isLocalEscalation('pbt'), false)
})


test('the round cannot be reset by backdating, and an escalation asset must be a repo file', () => {
  const root = tempRoot()
  ledger(root, { 'fam-a': { label: 'A', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' } })
  for (const [id, opened] of [['BUG-900', '2026-12-21'], ['BUG-901', '2026-12-22']] as const) {
    card(root, `_backlog/_archive/bugs/${id}.md`, `---
status: 已修
opened: ${opened}
severity: P1
fix: fix-${id}
family: fam-a
---

# ${id}

## 根因

r
`)
  }
  const live = (id: string, opened: string, grouping: string): string[] => {
    const text = READY_CARD('fam-a', grouping, opened)
    card(root, `_backlog/bugs/${id}.md`, text)
    return classGateErrors(root, { id, text, fm: { family: 'fam-a', opened }, status: '修就绪' })
  }

  // backdating `opened` must not turn a third round into a first one
  const backdated = live('BUG-902', '2026-12-01', '## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 1\n- 升格: none\n')
  assert.match(backdated.join('; '), /declares 第几轮 1 but the ledger says 3/)
  assert.match(backdated.join('; '), /a third local patch is refused/)

  // a missing or malformed `opened` is refused here too, so both callers agree
  const undated = classGateErrors(root, {
    id: 'BUG-903',
    text: READY_CARD('fam-a', '## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 1\n- 升格: none\n'),
    fm: { family: 'fam-a' },
    status: '修就绪',
  })
  assert.match(undated.join('; '), /opened "missing" must be YYYY-MM-DD/)

  // an escalation asset must be a repo-relative regular file
  for (const [asset, pattern] of [
    ['.', /is not a regular file|resolves outside the repo/],
    ['../../etc/hosts', /escapes the repo/],
    ['/etc/hosts', /is absolute/],
    ['tests', /is not a regular file/],
  ] as const) {
    const errors = live('BUG-904', '2026-12-23', `## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: pbt\n- 升格资产: ${asset}\n`)
    assert.match(errors.join('; '), pattern, `asset ${asset} must be refused`)
  }

  // a class row whose asset does not exist is a name, not a defense
  ledger(root, { 'fam-a': { label: 'A', owner: 'o', asset: 'tests/gone.spec.ts', status: 'seeded' } })
  const ghost = live('BUG-905', '2026-12-23', '## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: pbt\n- 升格资产: tests/a.spec.ts\n')
  assert.match(ghost.join('; '), /families\["fam-a"\]\.asset "tests\/gone\.spec\.ts" does not exist/)

  // `类别` must equal frontmatter `family`
  ledger(root, { 'fam-a': { label: 'A', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' } })
  const mismatched = live('BUG-906', '2026-12-23', '## 修复编组\n- 编组: solo\n- 类别: some-other-class\n- 第几轮: 3\n- 升格: pbt\n- 升格资产: tests/a.spec.ts\n')
  assert.match(mismatched.join('; '), /类别 "some-other-class" disagrees with frontmatter family "fam-a"/)
})

test('a registry mapping that is not a usable class key is an error, not a silent fallback', () => {
  const root = tempRoot()
  ledger(root, { 'fam-a': { label: 'A', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' } }, { 'BUG-900': 'Round3-Wave-Scoped' })
  const loaded = loadClassLedger(root)
  assert.match((loaded.errors ?? []).join('\n'), /is not a usable class key/)
  assert.equal(loaded.bugs['BUG-900'], undefined)
  // the gate reports it as a red line instead of crashing on a malformed mapping
  const [message] = loaded.errors ?? []
  assert.ok(message && message.includes('Wave-Scoped'))
})

test('a class row may list several assets with + and a glob token must match', () => {
  const root = tempRoot()
  write(root, 'tests/a.spec.ts', '// a\n')
  write(root, 'tests/b.spec.ts', '// b\n')
  write(root, 'tests/contracts/dsh-whole-client-x.vitest.ts', '// glob\n')
  ledger(root, { 'fam-a': { label: 'A', owner: 'o', asset: 'tests/a.spec.ts + tests/b.spec.ts', status: 'seeded' } })
  assert.deepEqual(classAssetProblems(root, 'tests/a.spec.ts + tests/b.spec.ts'), [])
  assert.match(classAssetProblems(root, 'tests/a.spec.ts + tests/gone.spec.ts').join('; '), /tests\/gone\.spec\.ts" does not exist/)
  assert.deepEqual(classAssetProblems(root, 'tests/contracts/dsh-whole-client-*.vitest.ts'), [])
  assert.match(classAssetProblems(root, 'tests/contracts/nope-*.vitest.ts').join('; '), /matches no file/)
  assert.match(classAssetProblems(root, '../../etc/host*').join('; '), /escapes the repo/)
  assert.match(classAssetProblems(root, '').join('; '), /is empty/)
})

test('a live date coinciding with an archived date is one round, not two', () => {
  const root = tempRoot()
  ledger(root, { 'fam-a': { label: 'A', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' } })
  for (const [id, opened] of [['BUG-900', '2026-12-21'], ['BUG-901', '2026-12-22']] as const) {
    card(root, `_backlog/_archive/bugs/${id}.md`, `---
status: 已修
opened: ${opened}
severity: P1
fix: fix-${id}
family: fam-a
---

# ${id}

## 根因

r
`)
  }
  // a live card on an already-counted date is still round 2 (2 distinct dates)
  card(root, '_backlog/bugs/BUG-902.md', READY_CARD('fam-a', '## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 2\n- 升格: none\n', '2026-12-22'))
  const errors = classGateErrors(root, {
    id: 'BUG-902',
    text: READY_CARD('fam-a', '## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 2\n- 升格: none\n', '2026-12-22'),
    fm: { family: 'fam-a', opened: '2026-12-22' },
    status: '修就绪',
  })
  assert.doesNotMatch(errors.join('; '), /declares 第几轮/)
})

test('a duplicate class label is refused: one mechanism, one class', () => {
  const root = tempRoot()
  ledger(root, {
    'fam-a': { label: 'the same words', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' },
    'fam-aa': { label: 'the same words', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' },
  })
  card(root, '_backlog/bugs/BUG-902.md', READY_CARD('fam-aa', '## 修复编组\n- 编组: solo\n- 类别: fam-aa\n- 第几轮: 1\n- 升格: none\n'))
  const errors = classGateErrors(root, {
    id: 'BUG-902',
    text: READY_CARD('fam-aa', '## 修复编组\n- 编组: solo\n- 类别: fam-aa\n- 第几轮: 1\n- 升格: none\n'),
    fm: { family: 'fam-aa', opened: '2026-12-23' },
    status: '修就绪',
  })
  assert.match(errors.join('; '), /label duplicates families\["fam-a"\]\.label/)
})

test('the committed registry maps every archived card to a wave-free class with real metadata', () => {
  const loaded = loadClassLedger(ROOT)
  const cards = [...summarizeClasses(ROOT).values()].flatMap(summary => summary.cards)
  const archived = cards.filter(item => item.archived)
  // The archive hot window is metabolized by backlog:gc; the count moves, but
  // every card that is still on disk must resolve.
  assert.ok(archived.length > 0, 'the archive hot window should hold some cards')
  const unmapped = archived.filter(item => item.slug === 'unmapped')
  assert.deepEqual(unmapped.map(item => item.id), [], 'no archived card may stay unmapped')

  for (const [slug, def] of Object.entries(loaded.families)) {
    assert.equal(classSlugProblem(slug), null, `${slug} must be a wave-free class key`)
    assert.ok(def.label && def.label !== slug, `${slug}: label must not be the slug`)
    assert.ok(def.owner && def.owner !== '-', `${slug}: owner must be recorded`)
    assert.ok(def.asset && def.asset !== '-', `${slug}: asset must be recorded`)
    assert.ok(def.status && def.status !== 'live', `${slug}: status must not be bare live`)
  }
  for (const slug of Object.values(loaded.bugs)) {
    assert.ok(loaded.families[slug], `bugs map points at unregistered ${slug}`)
  }

  // After backlog:gc the card bodies move to the cold ledger, but escape-stats
  // keeps the class-keyed daily buckets: recurrence must still be visible there.
  const stats = JSON.parse(fs.readFileSync(path.join(ROOT, '_backlog/_archive/escape-stats.json'), 'utf8')) as {
    recentDailyBuckets?: Record<string, { byFamily?: Record<string, { count?: number }> }>
  }
  const datesByClass = new Map<string, Set<string>>()
  for (const [date, bucket] of Object.entries(stats.recentDailyBuckets ?? {})) {
    for (const slug of Object.keys(bucket.byFamily ?? {})) {
      if (!loaded.families[slug]) continue
      let set = datesByClass.get(slug)
      if (!set) {
        set = new Set()
        datesByClass.set(slug, set)
      }
      set.add(date)
    }
  }
  const recurring = [...datesByClass.values()].filter(set => set.size >= 2)
  assert.ok(recurring.length >= 20, `stable keys must expose cross-date recurrence (got ${recurring.length})`)
  assert.ok((datesByClass.get('host-grammar-parsegap')?.size ?? 0) >= 2, 'the shell parsegap class must span at least two dates')
})

test('the probe prints the round a card must declare and exits 2 on an unknown card', () => {
  const cli = path.join(ROOT, 'probes/analyze/defect-class.ts')
  const known = spawnSync(process.execPath, [cli, '--card', 'BUG-1160'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(known.status, 0, known.stderr)
  assert.match(known.stdout, /class: workspace-boundary-missing/)
  assert.match(known.stdout, /round: \d+ of \d+ card\(s\)/)

  const unknown = spawnSync(process.execPath, [cli, '--card', 'BUG-999999'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(unknown.status, 2)
  assert.match(unknown.stderr, /card not found/)

  const json = spawnSync(process.execPath, [cli, '--slug', 'workspace-boundary-missing', '--json'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(json.status, 0, json.stderr)
  const parsed = JSON.parse(json.stdout) as {
    classes: Array<{ slug: string; rounds: number; cardIds: string[]; count: number; allTimeCount: number }>
  }
  assert.equal(parsed.classes.length, 1)
  assert.equal(parsed.classes[0]?.slug, 'workspace-boundary-missing')
  assert.ok((parsed.classes[0]?.cardIds.length ?? 0) >= 1)
  assert.ok((parsed.classes[0]?.allTimeCount ?? 0) >= (parsed.classes[0]?.count ?? 0))

  const shell = spawnSync(process.execPath, [cli, '--slug', 'host-grammar-parsegap', '--json'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(shell.status, 0, shell.stderr)
  const shellRows = JSON.parse(shell.stdout) as { classes: Array<{ count: number; allTimeCount: number }> }
  assert.ok((shellRows.classes[0]?.allTimeCount ?? 0) > (shellRows.classes[0]?.count ?? 0), 'cold pruned cards must be visible as allTimeCount')

  // the analyzer writes nothing
  const before = fs.readdirSync(path.join(ROOT, 'probes/analyze')).sort()
  spawnSync(process.execPath, [cli], { cwd: ROOT, encoding: 'utf8' })
  assert.deepEqual(fs.readdirSync(path.join(ROOT, 'probes/analyze')).sort(), before)
})

test('sealed roundDates preserve recurrence across backlog:gc even when zero archived cards remain on disk', () => {
  const root = tempRoot()
  ledger(root, {
    'fam-gc': {
      label: 'GC-pruned recurring class',
      owner: 'o',
      asset: 'tests/a.spec.ts',
      status: 'seeded',
      roundDates: ['2026-12-21', '2026-12-22'],
    },
  })
  // No archived cards on disk; a new round-3 card on 2026-12-24 must still trip the round>=3 breaker
  const liveBody = READY_CARD('fam-gc', '## 修复编组\n- 编组: solo\n- 类别: fam-gc\n- 第几轮: 3\n- 升格: none\n', '2026-12-24')
  card(root, '_backlog/bugs/BUG-1200.md', liveBody)
  const summaries = summarizeClasses(root)
  const summary = summaries.get('fam-gc')
  assert.ok(summary)
  assert.deepEqual(summary.sealedDates, ['2026-12-21', '2026-12-22'])
  assert.equal(summary.rounds, 3)

  const errors = classGateErrors(root, {
    id: 'BUG-1200',
    text: liveBody,
    fm: { family: 'fam-gc', opened: '2026-12-24' },
    status: '修就绪',
  })
  assert.match(errors.join('; '), /in round 3: a third local patch is refused/)

  // Real committed repo must also surface multi-round recurrence directly from summarizeClasses(ROOT)
  const committed = summarizeClasses(ROOT)
  const multiRound = [...committed.values()].filter(s => s.slug !== 'unmapped' && s.rounds >= 2)
  assert.ok(multiRound.length >= 20, `summarizeClasses(ROOT) must retain >=20 multi-round classes after GC (got ${multiRound.length})`)
  assert.ok((committed.get('host-grammar-parsegap')?.rounds ?? 0) >= 3, 'host-grammar-parsegap must stay at >=3 rounds')
})

test('malformed roundDates in defect-families.json is reported as a ledger error', () => {
  const root = tempRoot()
  ledger(root, {
    'fam-bad': {
      label: 'Bad roundDates',
      owner: 'o',
      asset: 'tests/a.spec.ts',
      status: 'seeded',
      roundDates: ['not-a-date'],
    },
  })
  const loaded = loadClassLedger(root)
  assert.match((loaded.errors ?? []).join('; '), /roundDates must be an array of YYYY-MM-DD dates/)
})

const CLASS_ROW = { label: 'A class', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' }

function migratedReadyCard(grouping: string, opened = '2026-12-25'): string {
  return `---
status: 修就绪
opened: ${opened}
severity: P1
fix: none
family: fam-a
---

# BUG-1: sample

## 根因

r

## 修复编组

${grouping}

## 修好判据

- 永久回归: tests/a.spec.ts :: r
`
}

function archivedCard(id: string, opened: string): string {
  return `---
status: 已修
opened: ${opened}
severity: P1
fix: fix-${id}
family: fam-a
---

# ${id}

## 根因

r
`
}

test('class roundDates cover the escape-stats dates lost when archived cards were pruned', () => {
  const loaded = loadClassLedger(ROOT)
  const stats = JSON.parse(fs.readFileSync(path.join(ROOT, '_backlog/_archive/escape-stats.json'), 'utf8')) as {
    recentDailyBuckets?: Record<string, { byFamily?: Record<string, { count?: number }> }>
  }
  const missing: string[] = []
  for (const [date, bucket] of Object.entries(stats.recentDailyBuckets ?? {})) {
    for (const slug of Object.keys(bucket.byFamily ?? {})) {
      if (!loaded.families[slug]) continue
      if (!(loaded.families[slug].roundDates ?? []).includes(date)) missing.push(`${slug}@${date}`)
    }
  }
  assert.deepEqual(missing, [])
  assert.ok((loaded.families['host-tool-guard-boundary']?.roundDates ?? []).includes('2026-12-20'))
})

test('class asset containment rejects a repo symlink whose target is outside the repo', () => {
  const root = tempRoot()
  const outside = `${root}-outside.json`
  try {
    fs.writeFileSync(outside, '{"outside":true}\n')
    fs.mkdirSync(path.join(root, 'tests'), { recursive: true })
    fs.symlinkSync(outside, path.join(root, 'tests', 'link.spec.ts'))
    assert.match(classAssetProblems(root, 'tests/link.spec.ts').join('; '), /outside/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
    fs.rmSync(outside, { force: true })
  }
})

test('class asset glob containment rejects a character-class glob that matches outside the repo', () => {
  const parent = tempRoot()
  const root = path.join(parent, 'repo')
  const outside = path.join(parent, 'outside.spec.ts')
  try {
    fs.writeFileSync(outside, '// outside\n')
    write(root, 'tests/a.spec.ts', '// inside\n')
    assert.ok(classAssetProblems(root, '[.][.]/outside*.ts').length > 0)
  } finally {
    fs.rmSync(parent, { recursive: true, force: true })
  }
})

test('a null or non-string class ledger row becomes a ledger error instead of throwing', () => {
  const root = tempRoot()
  try {
    write(root, 'tests/a.spec.ts', '// class asset\n')
    write(root, CLASS_LEDGER_REL, JSON.stringify({
      schema: 1,
      families: {
        'fam-null': null,
        'fam-number': { ...CLASS_ROW, label: 42 },
        'fam-array': [],
      },
      bugs: {},
    }))
    const loaded = loadClassLedger(root)
    assert.ok((loaded.errors ?? []).length >= 2)
    assert.equal(loaded.families['fam-null'], undefined)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('backdating opened to an existing date cannot lower a live card round', () => {
  const root = tempRoot()
  try {
    ledger(root, { 'fam-a': CLASS_ROW })
    write(root, '_backlog/_archive/bugs/BUG-900.md', archivedCard('BUG-900', '2026-12-21'))
    write(root, '_backlog/_archive/bugs/BUG-901.md', archivedCard('BUG-901', '2026-12-22'))
    write(root, '_backlog/bugs/BUG-902.md', migratedReadyCard('', '2026-12-23'))
    const summary = summarizeClasses(root).get('fam-a')
    assert.ok(summary)
    const live = summary.cards.find(card => card.id.startsWith('BUG-902'))
    assert.ok(live)
    assert.equal(roundOrdinal(summary, live), 3)
    assert.equal(roundOrdinal(summary, { ...live, opened: '2026-12-21' }), 3)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a prototype-key family slug is not reported as a registered class', () => {
  const root = tempRoot()
  try {
    ledger(root, { 'fam-a': CLASS_ROW })
    write(root, '_backlog/bugs/BUG-903.md', migratedReadyCard('', '2026-12-25').replace('family: fam-a', 'family: constructor'))
    const summary = summarizeClasses(root).get('constructor')
    assert.ok(summary)
    assert.equal(summary.registered, false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('classGateErrors rejects a 编组 value other than solo or cluster', () => {
  const root = tempRoot()
  try {
    ledger(root, { 'fam-a': CLASS_ROW })
    const text = migratedReadyCard('- 编组: banana\n- 类别: fam-a\n- 第几轮: 1')
    const errors = classGateErrors(root, {
      id: 'BUG-904',
      text,
      fm: { family: 'fam-a', opened: '2026-12-25' },
      status: '修就绪',
    })
    assert.match(errors.join('; '), /编组.*(solo|cluster)/)
    const ok = classGateErrors(root, {
      id: 'BUG-904',
      text: migratedReadyCard('- 编组: solo\n- 类别: fam-a\n- 第几轮: 1'),
      fm: { family: 'fam-a', opened: '2026-12-25' },
      status: '修就绪',
    })
    assert.deepEqual(ok, [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('input-space-matrix is capped at round 2 and single-owner requires a real source owner file', () => {
  const root = tempRoot()
  ledger(root, { 'fam-a': CLASS_ROW })
  write(root, 'checks/gates/pack.ts', '// gate owner\n')
  write(root, 'packages/bizsim-pack/src/lib/state.ts', '// pack owner\n')
  write(root, 'tools/backlog/defect-class.ts', '// tool owner\n')
  write(root, 'tools/backlog/fake.test.ts', '// test under tools\n')
  write(root, 'checks/mutants/run.ts', '// mutant runner\n')
  write(root, 'docs/readme.md', '# not owner\n')
  fs.symlinkSync(path.join(root, 'docs/readme.md'), path.join(root, 'checks/gates/link.ts'))

  const errorsAt = (grouping: string, opened = '2026-12-23', id = 'BUG-912'): string => {
    const text = READY_CARD('fam-a', grouping, opened)
    card(root, `_backlog/bugs/${id}.md`, text)
    return classGateErrors(root, { id, text, fm: { family: 'fam-a', opened }, status: '修就绪' }).join('; ')
  }

  // Round 2 allows input-space-matrix targeting tests/.
  card(root, '_backlog/_archive/bugs/BUG-910.md', archivedCard('BUG-910', '2026-12-21'))
  assert.equal(
    errorsAt(
      '## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 2\n- 升格: input-space-matrix\n- 升格资产: tests/a.spec.ts\n',
      '2026-12-22',
      'BUG-911',
    ),
    '',
  )

  // Move to round 3.
  fs.rmSync(path.join(root, '_backlog/bugs/BUG-911.md'))
  card(root, '_backlog/_archive/bugs/BUG-911.md', archivedCard('BUG-911', '2026-12-22'))

  // Round 3 refuses input-space-matrix.
  assert.match(
    errorsAt('## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: input-space-matrix\n- 升格资产: tests/a.spec.ts\n'),
    /input-space-matrix.*capped at round 2/i,
  )

  // Round 3 allows single-owner pointing at real source owner files (including ./ prefix).
  for (const owner of ['./checks/gates/pack.ts', 'checks/gates/pack.ts', 'packages/bizsim-pack/src/lib/state.ts', 'tools/backlog/defect-class.ts']) {
    assert.equal(
      errorsAt(`## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: single-owner\n- 升格资产: ${owner}\n`),
      '',
      `single-owner should accept ${owner}`,
    )
  }

  // Round 3 refuses single-owner pointing at tests/, docs/, *.test.ts under tools/, or symlink to docs/.
  for (const badOwner of ['tests/a.spec.ts', 'tools/backlog/fake.test.ts', 'checks/gates/link.ts', 'docs/readme.md']) {
    assert.match(
      errorsAt(`## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: single-owner\n- 升格资产: ${badOwner}\n`),
      /single-owner.*source owner file/i,
      `single-owner must reject ${badOwner}`,
    )
  }

  // Test-level escalations still require tests/ files.
  for (const testEsc of ['differential-oracle', 'pbt', 'fault-matrix'] as const) {
    for (const badAsset of ['checks/gates/pack.ts', 'docs/readme.md']) {
      assert.match(
        errorsAt(`## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: ${testEsc}\n- 升格资产: ${badAsset}\n`),
        /must be a test file under tests\//,
        `${testEsc} must reject ${badAsset}`,
      )
    }
  }

  // Mutant accepts checks/mutants/run.ts and rejects non-mutant source or doc files.
  assert.equal(
    errorsAt('## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: mutant\n- 升格资产: checks/mutants/run.ts\n'),
    '',
  )
  for (const badMutant of ['checks/gates/pack.ts', 'docs/readme.md']) {
    assert.match(
      errorsAt(`## 修复编组\n- 编组: solo\n- 类别: fam-a\n- 第几轮: 3\n- 升格: mutant\n- 升格资产: ${badMutant}\n`),
      /mutant.*runner or test file/i,
      `mutant must reject ${badMutant}`,
    )
  }
})
