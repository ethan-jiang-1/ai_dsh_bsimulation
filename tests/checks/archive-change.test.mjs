import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { closeout } from '../../checks/openspec/archive-change.mjs';

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-archive-change-'));
}

function write(root, rel, text) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return file;
}

function card(root, id, changes) {
  return write(root, `_backlog/issues/${id}.md`, `# Issue: ${id}

> 立卡: 2026-10-25 | 状态: 已完备 | 类型: Task | 毕业门: 未过 | 可关闭: 否

## 落地关联

- change: none

## Change map

- change_count: ${changes.length}
- changes: ${changes.map((change) => `\`${change}\``).join(', ')}
- why_this_many: x
- not_split_because: y
- landing_order: 1/${changes.length}
`);
}

function activeChange(root, id) {
  fs.mkdirSync(path.join(root, 'openspec/changes', id), { recursive: true });
}

function tasks(root, id, open = false) {
  return write(root, `openspec/changes/${id}/tasks.md`, `# Tasks\n\n- [${open ? ' ' : 'x'}] 1.1 x\n`);
}

function archiveChange(root, id, date = '2026-10-22') {
  const active = path.join(root, 'openspec/changes', id);
  const archived = path.join(root, 'openspec/changes/archive', `${date}-${id}`);
  fs.mkdirSync(path.dirname(archived), { recursive: true });
  fs.renameSync(active, archived);
}

const gateOk = () => ({ ok: true, errors: [] });
const noIndex = () => {};

test('a single-change card closes after the archive is dated', () => {
  const root = tempRoot();
  activeChange(root, 'change-a');
  tasks(root, 'change-a');
  card(root, 'card-a', ['change-a']);
  const result = closeout(root, {
    id: 'change-a',
    issue: 'card-a',
    close: true,
    gateFn: gateOk,
    indexFn: noIndex,
    archiveFn: (r, id) => archiveChange(r, id),
  });
  assert.equal(result.closed, true);
  const archived = path.join(root, '_backlog/_archive/issues/card-a.md');
  assert.equal(fs.existsSync(archived), true);
  const text = fs.readFileSync(archived, 'utf8');
  assert.match(text, /状态: 已结 /);
  assert.match(text, /- change: `change-a` \(archived 2026-10-22\)/);
});

test('a multi-change card refuses to close while a named change is missing', () => {
  const root = tempRoot();
  activeChange(root, 'change-a');
  tasks(root, 'change-a');
  card(root, 'card-m', ['change-a', 'change-b']);
  let archived = false;
  assert.throws(
    () => closeout(root, {
      id: 'change-a',
      issue: 'card-m',
      close: true,
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: (r, id) => { archived = true; archiveChange(r, id); },
    }),
    /change not found: change-b/,
  );
  assert.equal(archived, false, 'a refused close must not archive the change first');
});

test('a gate failure aborts before the archive', () => {
  const root = tempRoot();
  activeChange(root, 'change-a');
  tasks(root, 'change-a');
  card(root, 'card-a', ['change-a']);
  let archived = false;
  assert.throws(
    () => closeout(root, {
      id: 'change-a',
      issue: 'card-a',
      close: true,
      gateFn: () => ({ ok: false, errors: ['shape'] }),
      indexFn: noIndex,
      archiveFn: () => { archived = true; },
    }),
    /repository gate failed: shape/,
  );
  assert.equal(archived, false);
});

test('link-only leaves the card live and records the archived change', () => {
  const root = tempRoot();
  activeChange(root, 'change-a');
  tasks(root, 'change-a');
  const file = card(root, 'card-a', ['change-a']);
  closeout(root, {
    id: 'change-a',
    issue: 'card-a',
    close: false,
    gateFn: gateOk,
    indexFn: noIndex,
    archiveFn: (r, id) => archiveChange(r, id),
  });
  assert.equal(fs.existsSync(file), true);
  assert.match(fs.readFileSync(file, 'utf8'), /- change: `change-a` \(archived 2026-10-22\)/);
});

test('an open task box refuses the archive', () => {
  const root = tempRoot();
  activeChange(root, 'change-a');
  tasks(root, 'change-a', true);
  card(root, 'card-a', ['change-a']);
  let archived = false;
  assert.throws(
    () => closeout(root, {
      id: 'change-a',
      issue: 'card-a',
      close: true,
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: () => { archived = true; },
    }),
    /open task box/,
  );
  assert.equal(archived, false);
});
