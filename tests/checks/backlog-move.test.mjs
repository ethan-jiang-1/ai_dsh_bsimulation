import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { findCard, moveCard } from '../../checks/backlog/move.mjs';

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-backlog-move-'));
}

function write(root, rel, text) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return file;
}

function issue(root, id, status = '推敲中') {
  return write(root, `_backlog/issues/${id}.md`, `# Issue: ${id}

> 立卡: 2026-10-22 | 状态: ${status} | 类型: Task | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

x

## 落地关联

- change: none
- note: keep me
`);
}

test('a status transition rewrites the header and keeps the card in place', () => {
  const root = tempRoot();
  const file = issue(root, 'card-a');
  const result = moveCard(root, { id: 'card-a', status: '已完备' });
  assert.equal(result.archived, false);
  assert.equal(result.file, file);
  assert.match(fs.readFileSync(file, 'utf8'), /状态: 已完备 /);
});

test('archiving requires the terminal status', () => {
  const root = tempRoot();
  const file = issue(root, 'card-a');
  const before = fs.readFileSync(file, 'utf8');
  assert.throws(() => moveCard(root, { id: 'card-a', status: '已完备', archive: true }), /reach 已结 first/);
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'a rejected archive must not rewrite the card');
});

test('archiving moves the card into its pool and keeps the other bullets', () => {
  const root = tempRoot();
  fs.mkdirSync(path.join(root, 'openspec/changes/archive/change-a'), { recursive: true });
  issue(root, 'card-a');
  const result = moveCard(root, { id: 'card-a', status: '已结', change: 'change-a', archive: true, date: '2026-10-23' });
  assert.equal(result.archived, true);
  assert.equal(result.file, path.join(root, '_backlog/_archive/issues/card-a.md'));
  assert.equal(fs.existsSync(path.join(root, '_backlog/issues/card-a.md')), false);
  const text = fs.readFileSync(result.file, 'utf8');
  assert.match(text, /状态: 已结 /);
  assert.match(text, /- change: `change-a` \(archived 2026-10-23\)/);
  assert.match(text, /- note: keep me/);
});

test('a dated archived change resolves by its stem', () => {
  const root = tempRoot();
  fs.mkdirSync(path.join(root, 'openspec/changes/archive/2026-10-22-change-a'), { recursive: true });
  issue(root, 'card-a');
  const result = moveCard(root, { id: 'card-a', status: '已结', change: 'change-a', archive: true, date: '2026-10-23' });
  const text = fs.readFileSync(result.file, 'utf8');
  assert.match(text, /- change: `change-a` \(archived 2026-10-22\)/);
});

test('a multi-change card keeps every link when one more change closes', () => {
  const root = tempRoot();
  for (const id of ['change-a', 'change-b', 'change-c']) {
    fs.mkdirSync(path.join(root, 'openspec/changes', id), { recursive: true });
  }
  const file = write(root, '_backlog/issues/card-m.md', `# Issue: card-m

> 立卡: 2026-10-22 | 状态: 已完备 | 类型: Task | 毕业门: 已过 | 可关闭: 否

## 落地关联

- change: \`change-a\` (archived 2026-10-22)
- change: \`change-b\` (archived 2026-10-22)
`);
  moveCard(root, { id: 'card-m', status: '已完备', change: 'change-a,change-b,change-c' });
  const once = fs.readFileSync(file, 'utf8');
  assert.match(once, /- change: `change-a`/);
  assert.match(once, /- change: `change-b`/);
  assert.match(once, /- change: `change-c` \(proposed\)/);
  moveCard(root, { id: 'card-m', status: '已完备', change: 'change-a,change-b,change-c' });
  const twice = fs.readFileSync(file, 'utf8');
  assert.equal((twice.match(/^- change:/gm) ?? []).length, 3, 'a repeated close must not duplicate links');
  assert.equal((twice.match(/`change-c`/g) ?? []).length, 1, 'a repeated close must not duplicate change-c');
});

test('archiving refuses to overwrite an existing archived card', () => {
  const root = tempRoot();
  fs.mkdirSync(path.join(root, 'openspec/changes/change-a'), { recursive: true });
  issue(root, 'card-a');
  const archived = write(root, '_backlog/_archive/issues/card-a.md', 'OLD CARD\n');
  assert.throws(
    () => moveCard(root, { id: 'card-a', status: '已结', change: 'change-a', archive: true }),
    /already exists|refus/i,
  );
  assert.equal(fs.readFileSync(archived, 'utf8'), 'OLD CARD\n');
  assert.equal(fs.existsSync(path.join(root, '_backlog/issues/card-a.md')), true);
});

test('a named change must exist', () => {
  const root = tempRoot();
  issue(root, 'card-a');
  assert.throws(() => moveCard(root, { id: 'card-a', status: '已结', change: 'ghost', archive: true }), /change not found: ghost/);
});

test('an unknown status or card is refused', () => {
  const root = tempRoot();
  issue(root, 'card-a');
  assert.throws(() => moveCard(root, { id: 'card-a', status: 'done' }), /not one of/);
  assert.throws(() => moveCard(root, { id: 'missing', status: '已结' }), /card not found/);
});

test('a bug must reach 已修 before it is archived, and records the fix', () => {
  const root = tempRoot();
  fs.mkdirSync(path.join(root, 'openspec/changes/fix-a'), { recursive: true });
  const file = write(root, '_backlog/bugs/bug-a.md', `# BUG: a

> 严重级别: P1 | 发现: 2026-10-22 | 状态: 调查中
> 修复: none

## 症状

x

## 根因

y

## 复现

z

## 修好判据

w

## 修复关联

`);
  assert.throws(() => moveCard(root, { id: 'bug-a', status: '修就绪', archive: true }), /reach 已修 first/);
  const result = moveCard(root, { id: 'bug-a', status: '已修', change: 'fix-a', archive: true, date: '2026-10-23' });
  assert.equal(result.file, path.join(root, '_backlog/_archive/bugs/bug-a.md'));
  const text = fs.readFileSync(result.file, 'utf8');
  assert.match(text, /> 修复: fix-a/);
  assert.equal(findCard(root, 'bug-a').archived, true);
});

test('a research note moves without a status', () => {
  const root = tempRoot();
  write(root, '_backlog/research/note-a.md', '# Note\n\nbody\n');
  assert.throws(() => moveCard(root, { id: 'note-a', status: '已结' }), /no status/);
  const result = moveCard(root, { id: 'note-a', archive: true });
  assert.equal(result.file, path.join(root, '_backlog/_archive/research/note-a.md'));
});

function mapCard(root, id, { count = '1', changes = '`change-a`', carriedBy = null, status = '已完备' } = {}) {
  return write(root, `_backlog/issues/${id}.md`, `# Issue: ${id}

> 立卡: 2026-10-22 | 状态: ${status} | 类型: Task

## 问题与期望结果

x

## Change map

- change_count: ${count}
- changes: ${changes}
${carriedBy ? `- carried_by: ${carriedBy}\n` : ''}- why_this_many: one
- not_split_because: one
- landing_order: 1/1

## 验收标准

- x
`);
}

test('a change not named by the card map is refused', () => {
  const root = tempRoot();
  fs.mkdirSync(path.join(root, 'openspec/changes/change-a'), { recursive: true });
  fs.mkdirSync(path.join(root, 'openspec/changes/change-b'), { recursive: true });
  const file = mapCard(root, 'card-a');
  assert.throws(
    () => moveCard(root, { id: 'card-a', status: '已完备', change: 'change-b' }),
    /not in card-a's Change map/,
  );
  assert.equal(fs.readFileSync(file, 'utf8').includes('change-b'), false);
});

test('archiving a multi-change card requires every named change', () => {
  const root = tempRoot();
  fs.mkdirSync(path.join(root, 'openspec/changes/change-a'), { recursive: true });
  const file = mapCard(root, 'card-m', { count: '2', changes: '`change-a`, `change-b`' });
  assert.throws(
    () => moveCard(root, { id: 'card-m', status: '已结', change: 'change-a', archive: true }),
    /cannot archive card-m: change not found: change-b/,
  );
  assert.equal(fs.existsSync(file), true);
});

test('a pending map refuses a link', () => {
  const root = tempRoot();
  fs.mkdirSync(path.join(root, 'openspec/changes/change-a'), { recursive: true });
  mapCard(root, 'card-p', { count: 'pending', changes: 'none' });
  assert.throws(
    () => moveCard(root, { id: 'card-p', status: '已完备', change: 'change-a' }),
    /Change map is pending/,
  );
});

test('a carried card may link its carrier', () => {
  const root = tempRoot();
  fs.mkdirSync(path.join(root, 'openspec/changes/carrier'), { recursive: true });
  const file = mapCard(root, 'card-c', { count: '0', changes: 'none', carriedBy: 'carrier' });
  moveCard(root, { id: 'card-c', status: '已完备', change: 'carrier' });
  assert.match(fs.readFileSync(file, 'utf8'), /- change: `carrier` \(proposed\)/);
});
