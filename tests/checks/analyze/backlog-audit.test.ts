import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { auditBacklog } from '../../../probes/analyze/backlog.mjs'
import { tempRoot, write } from '../../helpers/paths.mjs'

interface BacklogCardSummary {
  pool: string
  id: string
  status: string | null
  severity: string | null
  fix: string | null
  changeCount: string | null
  changes: string | null
  carriedBy: string | null
  pending: boolean
  planned: string[]
  next?: string
  graduation?: string
}

interface BacklogReport {
  cards: BacklogCardSummary[]
  triggers: Array<{ id: string }>
  changes: string[]
  research: Array<{ thread: string; status: string | null; next: string; candidates: string[] }>
}

const runAuditBacklog = auditBacklog as (root: string) => BacklogReport

test('audit separates live cards, active triggers, and active changes', () => {
  const root = tempRoot()
  write(root, '_backlog/issues/a.md', `---
status: 待落地
opened: 2026-10-22
type: Task
---

# Issue: a

## 问题与期望结果

x

## 方案与取舍

y

## 验收标准

z

## Change map

- change_count: 1
- changes: \`change-a\`
- why_this_many: one
- not_split_because: one
- landing_order: 1/1
`)
  write(root, '_backlog/bugs/b.md', `---
status: 已落修
opened: 2026-10-22
severity: P1
fix: change-b
---

# Bug: b

## 症状
s

## 根因
r

## 复现
p

## 修好判据
f

## 修复关联
evidence
`)
  write(root, '_backlog/issues/README.md', '# Issues\n')
  write(root, 'openspec/triggers.md', `| id | decision deferred | observable trigger | re-open action | status |
|---|---|---|---|---|
| T-001 | one | when x | create issue | active |
| T-002 | two | when y | create issue | retired |
`)
  fs.mkdirSync(path.join(root, 'openspec/changes/change-a'), { recursive: true })
  fs.mkdirSync(path.join(root, 'openspec/changes/archive'), { recursive: true })

  const report = runAuditBacklog(root)
  assert.deepEqual(report.cards.map(card => card.id).sort(), ['a', 'b'])
  const issue = report.cards.find(card => card.pool === 'issues')
  assert.ok(issue)
  assert.equal(issue.status, '待落地')
  assert.equal(issue.changeCount, '1')
  assert.equal(issue.changes, 'change-a')
  assert.match(issue.next ?? '', /apply\/verify/)
  const bug = report.cards.find(card => card.pool === 'bugs')
  assert.ok(bug)
  assert.equal(bug.severity, 'P1')
  assert.equal(bug.fix, 'change-b')
  assert.match(bug.next ?? '', /review/)

  assert.deepEqual(report.triggers.map(trigger => trigger.id), ['T-001'])
  assert.deepEqual(report.changes, ['change-a'])
})

test('audit reports pending and carried cards without a graduation field', () => {
  const root = tempRoot()
  write(root, '_backlog/issues/pending.md', `---
status: 推敲中
opened: 2026-10-25
type: Task
---

# Issue: pending

## 问题与期望结果

x

## Change map

- change_count: pending
- changes: none
- why_this_many: capability boundary not decided
- not_split_because: not applicable yet
- landing_order: not applicable yet
`)
  write(root, '_backlog/issues/carried.md', `---
status: 待落地
opened: 2026-10-25
type: Task
---

# Issue: carried

## 问题与期望结果

x

## 方案与取舍

y

## 验收标准

z

## Change map

- change_count: 0
- changes: none
- carried_by: carrier
- why_this_many: carried by another card's change
- not_split_because: one component
- landing_order: carried
`)
  fs.mkdirSync(path.join(root, 'openspec/changes/carrier'), { recursive: true })
  const report = runAuditBacklog(root)
  const pending = report.cards.find(card => card.id === 'pending')
  const carried = report.cards.find(card => card.id === 'carried')
  assert.ok(pending)
  assert.ok(carried)
  assert.equal(pending.pending, true)
  assert.equal(pending.graduation, undefined)
  assert.equal(carried.carriedBy, 'carrier')
  assert.deepEqual(carried.planned, [])
  assert.match(carried.next ?? '', /apply\/verify carrier/)
})

test('audit lists research threads, status, and candidate drafts', () => {
  const root = tempRoot()
  write(root, '_backlog/research/README.md', '# research\n')
  write(root, '_backlog/research/2026-10-29-topic/README.md', `---
status: 已定性
opened: 2026-10-29
---

# topic：一句话

> 问题：q
> 消费者：—
> 产出的卡：—
> 结论：答案是 x
> 归档：—
`)
  write(root, '_backlog/research/2026-10-29-topic/2026-10-29-analysis.md', '---\ntopic: topic\nintent: analysis\n---\n# body\n')
  write(root, '_backlog/research/2026-10-29-topic/candidates/2026-10-29-candidate-a.md', '# a\n')
  write(root, '_backlog/research/2026-10-29-quiet/README.md', `---
status: 调研中
opened: 2026-10-29
---

# quiet

> 问题：q2
> 消费者：—
> 产出的卡：—
> 结论：—
> 归档：—
`)

  const report = runAuditBacklog(root)
  assert.deepEqual(report.research.map(thread => thread.thread).sort(), ['2026-10-29-quiet', '2026-10-29-topic'])
  const topic = report.research.find(thread => thread.thread === '2026-10-29-topic')
  assert.ok(topic)
  assert.equal(topic.status, '已定性')
  assert.match(topic.next, /archive/)
  assert.deepEqual(topic.candidates, ['2026-10-29-candidate-a'])
  const quiet = report.research.find(thread => thread.thread === '2026-10-29-quiet')
  assert.ok(quiet)
  assert.deepEqual(quiet.candidates, [])
  assert.match(quiet.next, /research/)
})
