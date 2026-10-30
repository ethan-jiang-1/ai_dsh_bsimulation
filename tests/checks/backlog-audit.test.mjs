import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auditBacklog } from '../../checks/audit/backlog.mjs';

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-backlog-'));
}

function write(root, rel, text) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
}

test('audit separates live cards, active triggers, and active changes', () => {
  const root = tempRoot();
  write(root, '_backlog/issues/a.md', `# Issue: a

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Task | 毕业门: 未过 | 可关闭: 否

## Change map

- change_count: 1
- changes: \`change-a\`

## 验收标准

- x
`);
  write(root, '_backlog/bugs/b.md', `# BUG: b

> 严重级别: P1 | 发现: 2026-10-22 | 状态: 已修
> 修复: change-b

## 症状
`);
  write(root, '_backlog/issues/README.md', '# Issues\n');
  write(root, '_backlog/triggers.md', `| id | decision deferred | observable trigger | re-open action | status |
|---|---|---|---|---|
| T-001 | one | when x | create issue | active |
| T-002 | two | when y | create issue | retired |
`);
  fs.mkdirSync(path.join(root, 'openspec/changes/live-change'), { recursive: true });
  fs.mkdirSync(path.join(root, 'openspec/changes/archive'), { recursive: true });

  const report = auditBacklog(root);
  assert.deepEqual(report.cards.map((card) => card.id).sort(), ['a', 'b']);
  const issue = report.cards.find((card) => card.pool === 'issues');
  assert.equal(issue.status, '推敲中');
  assert.equal(issue.changeCount, '1');
  assert.equal(issue.changeCount, '1');
  assert.equal(issue.changes, 'change-a');
  const bug = report.cards.find((card) => card.pool === 'bugs');
  assert.equal(bug.severity, 'P1');
  assert.equal(bug.fix, 'change-b');

  assert.deepEqual(report.triggers.map((trigger) => trigger.id), ['T-001']);
  assert.deepEqual(report.changes, ['live-change']);
});

test('audit reports pending and carried cards without a graduation field', () => {
  const root = tempRoot();
  write(root, '_backlog/issues/pending.md', `# Issue: pending

> 立卡: 2026-10-25 | 状态: 推敲中 | 类型: Task

## Change map

- change_count: pending
- changes: none
- why_this_many: capability boundary not decided
- not_split_because: not applicable yet
- landing_order: not applicable yet

## 验收标准

- x
`);
  write(root, '_backlog/issues/carried.md', `# Issue: carried

> 立卡: 2026-10-25 | 状态: 已完备 | 类型: Task

## 问题与期望结果

x

## Change map

- change_count: 0
- changes: none
- carried_by: carrier
- why_this_many: carried by another card's change
- not_split_because: one component
- landing_order: carried

## 验收标准

- x
`);
  fs.mkdirSync(path.join(root, 'openspec/changes/carrier'), { recursive: true });
  const report = auditBacklog(root);
  const pending = report.cards.find((card) => card.id === 'pending');
  const carried = report.cards.find((card) => card.id === 'carried');
  assert.equal(pending.pending, true);
  assert.equal(pending.graduation, undefined);
  assert.equal(carried.carriedBy, 'carrier');
  assert.deepEqual(carried.planned, []);
});

test('audit lists research threads and their candidate drafts', () => {
  const root = tempRoot();
  write(root, '_backlog/research/README.md', '# research\n');
  write(root, '_backlog/research/2026-10-29-topic/README.md', `# topic

> 问题：q
> 消费者：—
`);
  write(root, '_backlog/research/2026-10-29-topic/2026-10-29-analysis.md', '# body\n');
  write(root, '_backlog/research/2026-10-29-topic/candidates/2026-10-29-candidate-a.md', '# a\n');
  write(root, '_backlog/research/2026-10-29-quiet/README.md', '# quiet\n');

  const report = auditBacklog(root);
  assert.deepEqual(report.research.map((thread) => thread.thread).sort(), ['2026-10-29-quiet', '2026-10-29-topic']);
  const topic = report.research.find((thread) => thread.thread === '2026-10-29-topic');
  assert.deepEqual(topic.candidates, ['2026-10-29-candidate-a']);
  const quiet = report.research.find((thread) => thread.thread === '2026-10-29-quiet');
  assert.deepEqual(quiet.candidates, []);
});
