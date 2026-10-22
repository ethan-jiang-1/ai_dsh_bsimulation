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
  assert.equal(issue.graduation, '未过');
  assert.equal(issue.changeCount, '1');
  assert.equal(issue.changes, '`change-a`');
  const bug = report.cards.find((card) => card.pool === 'bugs');
  assert.equal(bug.severity, 'P1');
  assert.equal(bug.fix, 'change-b');

  assert.deepEqual(report.triggers.map((trigger) => trigger.id), ['T-001']);
  assert.deepEqual(report.changes, ['live-change']);
});
