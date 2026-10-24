import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkCardShape, checkChangeShape, resolveCli } from '../../checks/gates/openspec.mjs';

function tempRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-openspec-'));
  return root;
}

function write(root, rel, text) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return file;
}

function proposal({ sourceIssue = '`card-1`', changeCount = '1', sections = null } = {}) {
  const body = sections ?? `# Proposal: x

## Why

A problem.

## What Changes

- One behavior.

## Capabilities

### New Capabilities

### Modified Capabilities

- \`run-protocol\`: one requirement.

## Impact

- Owner files: check.mjs.

## Decomposition

- source_issue: ${sourceIssue}
- change_count: ${changeCount}
- why_this_many: one seam
- not_split_because: one landing
- landing_order: 1/1

## Change Focus

- primary owner: check.mjs
- triggered policies: none: test fixture

## Approval

- approver: operator
- date: 2026-10-22
- decision: approved
- conditions: none

## Routing

- class: contract
`;
  return body;
}

const TASKS = `# Tasks

## 1. Work

- [ ] 1.1 a test

## Delivery Record

- 外部行为:

## Deviation Register

- none: pending
`;

const DESIGN = `# Design

## Context

c

## Goals / Non-Goals

g

## Decisions

d

## Alternatives

- a — rejected

## Risks / Trade-offs

r
`;

function makeChange(root, name, { proposalText = proposal(), tasks = TASKS, design = DESIGN, delta = '## ADDED Requirements\n\n### Requirement: x\n\nText.\n\n#### Scenario: y\n\n- **WHEN** a\n- **THEN** b\n' } = {}) {
  const dir = path.join(root, 'openspec/changes', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'proposal.md'), proposalText, 'utf8');
  fs.writeFileSync(path.join(dir, 'tasks.md'), tasks, 'utf8');
  if (design !== null) fs.writeFileSync(path.join(dir, 'design.md'), design, 'utf8');
  if (delta !== null) write(root, `openspec/changes/${name}/specs/run-protocol/spec.md`, delta);
  return dir;
}

function makeCard(root, name, { graduated = false, changeCount = '1', changes = '`change-1`', body = '' } = {}) {
  write(root, `_backlog/issues/${name}.md`, `# Issue: ${name}

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Task | 毕业门: ${graduated ? '已过' : '未过'} | 可关闭: 否

## 问题与期望结果

Something.

## Change map

- change_count: ${changeCount}
- changes: ${changes}
- why_this_many: one
- not_split_because: one
- landing_order: 1/1

## 验收标准

- Something observable.

${body}`);
}

test('a well-formed change passes the shape check', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const dir = makeChange(root, 'change-1');
  assert.deepEqual(checkChangeShape(root, dir), []);
});

test('a missing proposal section is reported', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const dir = makeChange(root, 'change-1', { proposalText: proposal().replace('## Routing', '## Ruoting') });
  const errors = checkChangeShape(root, dir);
  assert.match(errors.join('; '), /missing section: Routing/);
});

test('an empty Decomposition field is reported', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const dir = makeChange(root, 'change-1', { proposalText: proposal().replace('- why_this_many: one seam', '- why_this_many:') });
  assert.match(checkChangeShape(root, dir).join('; '), /Decomposition\.why_this_many is empty/);
});

test('a dangling source_issue is reported', () => {
  const root = tempRoot();
  const dir = makeChange(root, 'change-1');
  assert.match(checkChangeShape(root, dir).join('; '), /source_issue does not resolve: card-1/);
});

test('a behavior change without a delta spec is reported, and skip_specs excuses it', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const dir = makeChange(root, 'change-1', { delta: null });
  assert.match(checkChangeShape(root, dir).join('; '), /no delta spec/);

  write(root, 'openspec/changes/change-1/.openspec.yaml', 'schema: spec-driven\nskip_specs: true\n');
  assert.deepEqual(checkChangeShape(root, dir), []);
});

test('tasks without a Delivery Record are reported', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const dir = makeChange(root, 'change-1', { tasks: '# Tasks\n\n- [ ] 1.1 a test\n' });
  assert.match(checkChangeShape(root, dir).join('; '), /Delivery Record/);
});

test('a live issue card without a Change map is reported', () => {
  const root = tempRoot();
  const file = write(root, '_backlog/issues/bare.md', '# Issue: bare\n\n> 立卡: 2026-10-22 | 状态: 推敲中 | 毕业门: 未过\n\n## 验收标准\n\n- x\n');
  assert.match(checkCardShape(root, file).join('; '), /Change map/);
});

test('a graduated card must name an existing change', () => {
  const root = tempRoot();
  makeCard(root, 'card-1', { graduated: true, changes: '`missing-change`' });
  const file = path.join(root, '_backlog/issues/card-1.md');
  assert.match(checkCardShape(root, file).join('; '), /missing change: missing-change/);

  makeChange(root, 'change-1');
  makeCard(root, 'card-1', { graduated: true, changes: '`change-1`' });
  assert.deepEqual(checkCardShape(root, file), []);
});

test('a graduated card cannot claim zero changes and name one', () => {
  const root = tempRoot();
  makeChange(root, 'change-1');
  makeCard(root, 'card-1', { graduated: true, changeCount: '0', changes: '`change-1`' });
  const file = path.join(root, '_backlog/issues/card-1.md');
  assert.match(checkCardShape(root, file).join('; '), /change_count: 0 but names changes/);
});

test('a bug card without repro or fix criteria is reported', () => {
  const root = tempRoot();
  const file = write(root, '_backlog/bugs/b.md', '# BUG: x\n\n> 严重级别: P1 | 发现: 2026-10-22 | 状态: 调查中\n\n## 症状\n\nNothing.\n');
  const errors = checkCardShape(root, file).join('; ');
  assert.match(errors, /missing 复现/);
  assert.match(errors, /missing 修好判据/);
});

test('an unknown issue status is reported', () => {
  const root = tempRoot();
  const file = write(root, '_backlog/issues/bad-status.md', `# Issue: bad

> 立卡: 2026-10-22 | 状态: 随便 | 类型: Task | 毕业门: 未过 | 可关闭: 否

## Change map

- change_count: 0
- changes: none

## 验收标准

- x
`);
  assert.match(checkCardShape(root, file).join('; '), /status "随便" is not one of/);
});

test('an unknown bug status and a missing root cause are reported', () => {
  const root = tempRoot();
  const file = write(root, '_backlog/bugs/bad.md', `# BUG: x

> 严重级别: P1 | 发现: 2026-10-22 | 状态: 待看

## 症状

S.

## 复现

R.

## 修好判据

F.
`);
  const errors = checkCardShape(root, file).join('; ');
  assert.match(errors, /status "待看" is not one of/);
  assert.match(errors, /missing 根因/);
});

test('source_issue resolves inside the typed archive', () => {
  const root = tempRoot();
  write(root, '_backlog/_archive/bugs/card-2.md', '# BUG: x\n\n> 严重级别: P1 | 发现: 2026-10-22 | 状态: 已修\n\n## 症状\n\nS.\n\n## 根因\n\nR.\n\n## 复现\n\nR.\n\n## 修好判据\n\nF.\n');
  const dir = makeChange(root, 'change-2', { proposalText: proposal({ sourceIssue: '`card-2`' }) });
  assert.deepEqual(checkChangeShape(root, dir), []);
});

test('the gate prefers the locally pinned CLI', () => {
  const root = tempRoot();
  const bin = path.join(root, 'node_modules/.bin/openspec');
  fs.mkdirSync(path.dirname(bin), { recursive: true });
  fs.writeFileSync(bin, '#!/bin/sh\nexit 0\n', 'utf8');
  assert.equal(resolveCli(root), bin);
  assert.equal(resolveCli(tempRoot()), 'openspec');
});

test('approval names a real approver when it is not waived', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const pending = makeChange(root, 'change-a', { proposalText: proposal().replace('- approver: operator', '- approver: pending') });
  assert.match(checkChangeShape(root, pending).join('; '), /Approval\.approver must name a person/);
});

test('class picks the approval rule', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');

  const waived = proposal().replace(
    '- approver: operator\n- date: 2026-10-22\n- decision: approved\n- conditions: none',
    '- none: not a protected surface',
  );
  assert.deepEqual(checkChangeShape(root, makeChange(root, 'change-ok', { proposalText: waived })), []);

  const protectedNone = makeChange(root, 'change-protected', {
    proposalText: waived.replace('- class: contract', '- class: protected'),
  });
  assert.match(checkChangeShape(root, protectedNone).join('; '), /protected change needs a named approval/);

  const badClass = makeChange(root, 'change-class', { proposalText: proposal().replace('- class: contract', '- class: L2') });
  assert.match(checkChangeShape(root, badClass).join('; '), /Routing\.class must be contract or protected/);
});

test('a design without its required sections is reported', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const dir = makeChange(root, 'change-1', { design: '# Design\n\n## Context\n\nonly context\n' });
  const errors = checkChangeShape(root, dir).join('; ');
  assert.match(errors, /design\.md missing section: Alternatives/);
  assert.match(errors, /design\.md missing section: Risks \/ Trade-offs/);
});

test('a change above the envelope is rejected', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const requirement = (name) => `### Requirement: ${name}\n\nText.\n\n#### Scenario: s\n\n- **WHEN** a\n- **THEN** b`;
  const five = ['a', 'b', 'c', 'd', 'e'].map(requirement).join('\n\n');
  const wide = makeChange(root, 'change-wide', { delta: `## ADDED Requirements\n\n${five}\n` });
  assert.match(checkChangeShape(root, wide).join('; '), /5 added\/modified requirements; at most 4/);

  const threeCaps = makeChange(root, 'change-caps', { delta: '## ADDED Requirements\n\n' + requirement('x') + '\n' });
  write(root, 'openspec/changes/change-caps/specs/cockpit/spec.md', '## ADDED Requirements\n\n' + requirement('y') + '\n');
  write(root, 'openspec/changes/change-caps/specs/assessment/spec.md', '## ADDED Requirements\n\n' + requirement('z') + '\n');
  assert.match(checkChangeShape(root, threeCaps).join('; '), /3 capabilities .*at most 2/);
});

test('a triggered policy path must resolve', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const dir = makeChange(root, 'change-1', {
    proposalText: proposal().replace('none: test fixture', 'openspec/policies/does-not-exist.md'),
  });
  assert.match(checkChangeShape(root, dir).join('; '), /triggered policy does not resolve/);
});

test('change_count must equal the number of named changes', () => {
  const root = tempRoot();
  const file = write(root, '_backlog/issues/card-count.md', `# Issue: card-count

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Task | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

x

## Change map

- change_count: 1
- changes: \`a\`, \`b\`
- why_this_many: x
- not_split_because: y
- landing_order: 1/1

## 验收标准

- x
`);
  assert.match(checkCardShape(root, file).join('; '), /change_count is 1 but names 2/);
});
