import fs from 'node:fs'
import path from 'node:path'
import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  CLASS_LEDGER_REL,
  classAssetProblems,
  classGateErrors,
  loadClassLedger,
  roundOrdinal,
  summarizeClasses,
} from '../../../tools/backlog/defect-class.ts'
import { ROOT, tempRoot, write } from '../../helpers/paths.ts'

function ledger(root: string, families: Record<string, unknown>, bugs: Record<string, string> = {}): void {
  write(root, 'tests/a.spec.ts', '// class asset\n')
  write(root, CLASS_LEDGER_REL, JSON.stringify({ schema: 1, families, bugs }))
}

const CLASS_ROW = { label: 'A class', owner: 'o', asset: 'tests/a.spec.ts', status: 'seeded' }

function readyCard(grouping: string, opened = '2026-12-25'): string {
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
  const root = tempRoot()
  const outside = path.join(path.dirname(root), `outside-${path.basename(root)}.spec.ts`)
  try {
    fs.writeFileSync(outside, '// outside\n')
    write(root, 'tests/a.spec.ts', '// inside\n')
    assert.ok(classAssetProblems(root, '[.][.]/outside*.ts').length > 0)
  } finally {
    fs.rmSync(outside, { force: true })
    fs.rmSync(root, { recursive: true, force: true })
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
    write(root, '_backlog/bugs/BUG-902.md', readyCard('', '2026-12-23'))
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
    write(root, '_backlog/bugs/BUG-903.md', readyCard('', '2026-12-25').replace('family: fam-a', 'family: constructor'))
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
    const text = readyCard('- 编组: banana\n- 类别: fam-a\n- 第几轮: 1')
    const errors = classGateErrors(root, {
      id: 'BUG-904',
      text,
      fm: { family: 'fam-a', opened: '2026-12-25' },
      status: '修就绪',
    })
    assert.match(errors.join('; '), /编组.*(solo|cluster)/)
    const ok = classGateErrors(root, {
      id: 'BUG-904',
      text: readyCard('- 编组: solo\n- 类别: fam-a\n- 第几轮: 1'),
      fm: { family: 'fam-a', opened: '2026-12-25' },
      status: '修就绪',
    })
    assert.deepEqual(ok, [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
