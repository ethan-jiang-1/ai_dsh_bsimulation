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
- 明确不做：no product behavior.

## Capabilities

### New Capabilities

### Modified Capabilities

- \`run-protocol\`: one requirement.

## Impact

- Owner files: check.mjs
- Compatibility: none
- Acceptance: shape test

## Decomposition

- source_issue: ${sourceIssue}
- change_count: ${changeCount}
- why_this_many: one seam
- not_split_because: one landing
- landing_order: 1/1

## Change Focus

- primary owner: check.mjs
- seam: gate
- bounded question: can the gate prove it?
- adjacent contracts: config.yaml
- evidence seam: tests/checks/openspec-flow.test.mjs
- not in scope: product gates
- triggered policies: none: test fixture

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: check.mjs
- discovery entry: test fixture
- earliest capture layer: test fixture
`;
  return body;
}

function protectedProposal({ approver = 'human: Alice', decision = 'approved', decisionId = 'D1', date = '2026-10-22', conditions = 'approved the shape' } = {}) {
  const decisionLine = decisionId ? `\n- decision_id: ${decisionId}` : '';
  return proposal()
    .replace('- class: contract', '- class: protected')
    .replace(
      '- none: not a protected surface',
      `- approver: ${approver}\n- date: ${date}\n- decision: ${decision}\n- conditions: ${conditions}${decisionLine}`,
    );
}

const TASKS = `# Tasks

## 1. Work

- [ ] 1.1 a test

## Delivery Record

- 外部行为: a test
- 影响面: none
- 实际跑了什么: node --test
- 未执行的检查: none

## Deviation Register

- none: no deviation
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

function makeChange(root, name, { proposalText = proposal(), tasks = TASKS, design = DESIGN, delta = '## ADDED Requirements\n\n### Requirement: x\n\nText.\n\n#### Scenario: y\n\n- **WHEN** a\n- **THEN** b\n', metadata = 'schema: bizsim\n' } = {}) {
  const dir = path.join(root, 'openspec/changes', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'proposal.md'), proposalText, 'utf8');
  fs.writeFileSync(path.join(dir, 'tasks.md'), tasks, 'utf8');
  if (design !== null) fs.writeFileSync(path.join(dir, 'design.md'), design, 'utf8');
  fs.writeFileSync(path.join(dir, '.openspec.yaml'), metadata, 'utf8');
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
  const skip = proposal().replace(
    '### Modified Capabilities\n\n- `run-protocol`: one requirement.',
    '### Modified Capabilities\n\n- none: no spec-level behavior',
  );
  const dir = makeChange(root, 'change-1', { delta: null, proposalText: skip });
  assert.match(checkChangeShape(root, dir).join('; '), /no delta spec/);

  write(root, 'openspec/changes/change-1/.openspec.yaml', 'schema: bizsim\nskip_specs: true\n');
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

test('a graduated card resolves a dated archived change', () => {
  const root = tempRoot();
  makeChange(root, 'change-1');
  const archived = path.join(root, 'openspec/changes/archive/2026-10-22-change-1');
  fs.mkdirSync(path.dirname(archived), { recursive: true });
  fs.renameSync(path.join(root, 'openspec/changes/change-1'), archived);
  makeCard(root, 'card-1', { graduated: true, changes: '`change-1`' });
  const file = path.join(root, '_backlog/issues/card-1.md');
  assert.deepEqual(checkCardShape(root, file), []);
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

test('a change must use the project schema', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const dir = makeChange(root, 'change-1', { metadata: 'schema: spec-driven\n' });
  assert.match(checkChangeShape(root, dir).join('; '), /schema must be bizsim/);
});

test('a contract change needs `- none:` and rejects a named approval', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const withApproval = makeChange(root, 'change-a', {
    proposalText: proposal().replace(
      '- none: not a protected surface',
      '- approver: human: Alice\n- date: 2026-10-22\n- decision: approved\n- conditions: approved\n- decision_id: D1',
    ),
  });
  assert.match(checkChangeShape(root, withApproval).join('; '), /contract change must write `- none:/);
});

test('a protected change rejects operator, agent, placeholder, and missing D', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  write(root, 'docs/decisions.md', '| D1 | x | 2026-10-22 | `shape-v2-closeout` |\n');

  const operator = makeChange(root, 'change-op', { proposalText: protectedProposal({ approver: 'human: operator' }) });
  assert.match(checkChangeShape(root, operator).join('; '), /must be a human, not an operator\/agent/);

  const agent = makeChange(root, 'change-agent', { proposalText: protectedProposal({ approver: 'agent' }) });
  assert.match(checkChangeShape(root, agent).join('; '), /approver: human:/);

  const placeholder = makeChange(root, 'change-placeholder', { proposalText: protectedProposal({ decision: 'approved | rejected' }) });
  assert.match(checkChangeShape(root, placeholder).join('; '), /decision: approved/);

  const missing = makeChange(root, 'change-missing', { proposalText: protectedProposal({ decisionId: '' }) });
  assert.match(checkChangeShape(root, missing).join('; '), /Approval\.decision_id is empty/);
});

test('a protected change with a human and a resolvable D line passes', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  write(root, 'docs/decisions.md', '| D1 | x | 2026-10-22 | `shape-v2-closeout` |\n');
  const dir = makeChange(root, 'change-human', { proposalText: protectedProposal() });
  assert.deepEqual(checkChangeShape(root, dir), []);
});

test('class picks the approval rule', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');

  assert.deepEqual(checkChangeShape(root, makeChange(root, 'change-ok')), []);

  const protectedNone = makeChange(root, 'change-protected', {
    proposalText: proposal().replace('- class: contract', '- class: protected'),
  });
  assert.match(checkChangeShape(root, protectedNone).join('; '), /protected change needs a named approval/);

  const badClass = makeChange(root, 'change-class', { proposalText: proposal().replace('- class: contract', '- class: L2') });
  assert.match(checkChangeShape(root, badClass).join('; '), /Routing\.class must be contract or protected/);
});

test('a comment-only design is rejected', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const design = `# Design

## Context

<!-- todo -->

## Goals / Non-Goals

<!-- todo -->

## Decisions

<!-- todo -->

## Alternatives

<!-- todo -->

## Risks / Trade-offs

<!-- todo -->
`;
  const dir = makeChange(root, 'change-empty-design', { design });
  const errors = checkChangeShape(root, dir).join('; ');
  assert.match(errors, /design\.md empty section: Context/);
  assert.match(errors, /design\.md empty section: Alternatives/);
});

test('a placeholder non-scope, impact, and capability declaration are reported', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const dir = makeChange(root, 'change-placeholders', {
    proposalText: proposal()
      .replace('- 明确不做：no product behavior.', '- 明确不做：<non-scope>')
      .replace('- Compatibility: none', '- Compatibility: <compatibility>')
      .replace('- `run-protocol`: one requirement.', '- `<capability>`: a placeholder'),
  });
  const errors = checkChangeShape(root, dir).join('; ');
  assert.match(errors, /What Changes non-scope is empty or a placeholder/);
  assert.match(errors, /Impact\.Compatibility is a placeholder/);
  assert.match(errors, /Capabilities contains a placeholder/);
});

test('a declared capability without a delta, and a delta without a declaration, are reported', () => {
  const root = tempRoot();
  makeCard(root, 'card-1');
  const missingDelta = makeChange(root, 'change-missing-delta', {
    proposalText: proposal().replace('- `run-protocol`: one requirement.', '- `legacy-runs`: one requirement'),
  });
  assert.match(checkChangeShape(root, missingDelta).join('; '), /declared capability has no delta spec: legacy-runs/);

  const missingDeclaration = makeChange(root, 'change-missing-decl', {
    proposalText: proposal().replace(
      '### Modified Capabilities\n\n- `run-protocol`: one requirement.',
      '### Modified Capabilities\n\n- none: no spec-level behavior',
    ),
  });
  assert.match(checkChangeShape(root, missingDeclaration).join('; '), /delta capability is not declared in proposal: run-protocol/);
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
