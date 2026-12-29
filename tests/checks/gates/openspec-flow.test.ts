import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  checkCardShape,
  checkChangeShape,
  conformsToErrors,
  deltaPollutionErrors,
  impactReconciliationErrors,
  isShippedPackPath,
  LADDER_FIELDS,
  mainSpecHealthErrors,
  parseConformsTo,
  removedRequirementErrors,
  resolveChangeModifiedFiles,
  resolveCli,
  seamProofErrors,
  skipSpecsRuntimeErrors,
  specPollutionFindings,
  testTitles,
} from '../../../checks/gates/openspec.ts'
import { execFileSync } from 'node:child_process'
import { tempRoot, write } from '../../helpers/paths.ts'

interface ProposalOptions {
  sourceIssue?: string
  changeCount?: string
  sections?: string | null
}

function proposal({ sourceIssue = '`card-1`', changeCount = '1', sections = null }: ProposalOptions = {}): string {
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
- evidence seam: tests/checks/gates/openspec-flow.test.mjs
- not in scope: product gates
- triggered policies: none: test fixture

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: check.mjs
- discovery entry: test fixture
- earliest capture layer: test fixture
`
  return body
}

interface ProtectedProposalOptions {
  approver?: string
  decision?: string
  rejectedImpact?: string
  decisionId?: string | null
  date?: string
  conditions?: string
}

function protectedProposal({
  approver = 'human: Alice',
  decision = 'approved',
  rejectedImpact = 'R-001',
  decisionId = null,
  date = '2026-10-22',
  conditions = 'approved the shape',
}: ProtectedProposalOptions = {}): string {
  const impactLine = rejectedImpact ? `\n- rejected_impact: ${rejectedImpact}` : ''
  const legacyLine = decisionId ? `\n- decision_id: ${decisionId}` : ''
  return proposal()
    .replace('- class: contract', '- class: protected')
    .replace(
      '- none: not a protected surface',
      `- approver: ${approver}\n- date: ${date}\n- decision: ${decision}\n- conditions: ${conditions}${impactLine}${legacyLine}`,
    )
}

function writeRejectedFixture(
  root: string,
  { activeIds = ['R-001'], supersededIds = [] }: { activeIds?: readonly string[]; supersededIds?: readonly string[] } = {},
): void {
  const active = activeIds.map((id) => {
    const anchor = id.toLowerCase()
    return `### <a id="${anchor}"></a>${id} — Refuse ${id}\n- **Seam**: \`governance\`\n- **Rejected**: route ${id}\n- **Why**: failure ${id}\n- **Instead**: canonical\n- **Reopen when**: never: invariant\n- **Origin**: \`2026-11-30-x\``
  }).join('\n\n') || '- none'
  const sup = supersededIds.length > 0
    ? ['| ID | Rejected route | Superseded by |', '|---|---|---|', ...supersededIds.map(id => `| <a id="${id.toLowerCase()}"></a>${id} | old ${id} | superseded by 2026-12-04-x: reopened |`)].join('\n')
    : '- none'
  write(root, 'openspec/rejected/repo.md', `# Rejected: repo\n\n## Scope\n\nScope.\n\n## Active\n\n${active}\n\n## Superseded\n\n${sup}\n`)
}

const TASKS = `# Tasks

## 1. Work

- [ ] 1.1 a test

## Delivery Record

- 外部行为: a test
- 影响面: \`checks/gates/openspec.mjs\`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: node --test
- 未执行的检查: none

## Deviation Register

- none: no deviation
`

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
`

interface MakeChangeOptions {
  proposalText?: string
  tasks?: string
  design?: string | null
  delta?: string | null
  metadata?: string
  syncCard?: boolean
}

function makeChange(
  root: string,
  name: string,
  {
    proposalText = proposal(),
    tasks = TASKS,
    design = DESIGN,
    delta = '## ADDED Requirements\n\n### Requirement: x\n\nText.\n\n#### Scenario: y\n\n- **WHEN** a\n- **THEN** b\n',
    metadata = 'schema: bizsim\n',
    syncCard = true,
  }: MakeChangeOptions = {},
): string {
  const dir = path.join(root, 'openspec/changes', name)
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'proposal.md'), proposalText, 'utf8')
  fs.writeFileSync(path.join(dir, 'tasks.md'), tasks, 'utf8')
  if (design !== null) fs.writeFileSync(path.join(dir, 'design.md'), design, 'utf8')
  fs.writeFileSync(path.join(dir, '.openspec.yaml'), metadata, 'utf8')
  if (delta !== null) write(root, `openspec/changes/${name}/specs/run-protocol/spec.md`, delta)
  if (syncCard) {
    const source = proposalText.match(/^- source_issue:\s*(.+)$/m)?.[1]?.replaceAll('`', '').trim()
    const candidates = [
      `_backlog/issues/${source}.md`,
      `_backlog/bugs/${source}.md`,
      `_backlog/_archive/issues/${source}.md`,
      `_backlog/_archive/bugs/${source}.md`,
    ]
    const cardPath = candidates.map(rel => path.join(root, rel)).find(file => fs.existsSync(file))
    if (cardPath) {
      const card = fs.readFileSync(cardPath, 'utf8')
      const synced = card
        .replace(/^- changes:.*$/m, `- changes: \`${name}\``)
        .replace(/^- change_count:.*$/m, '- change_count: 1')
      if (synced !== card) fs.writeFileSync(cardPath, synced, 'utf8')
    }
  }
  return dir
}

interface MakeCardOptions {
  status?: string
  changeCount?: string
  changes?: string
  body?: string
  type?: string
  review?: string | null
  archived?: boolean
}

function makeCard(
  root: string,
  name: string,
  {
    status = '待落地',
    changeCount = '1',
    changes = '`change-1`',
    body = '',
    type = 'Task',
    review = null,
    archived = false,
  }: MakeCardOptions = {},
): string {
  const reviewFields = review
    ? `review: ${review}\nreviewed: 2026-10-22\nreviewer: agent\nreview_note: reviewed\n`
    : ''
  const dir = archived ? '_backlog/_archive/issues' : '_backlog/issues'
  return write(root, `${dir}/${name}.md`, `---
status: ${status}
opened: 2026-10-22
type: ${type}
${reviewFields}---

# Issue: ${name}

## 问题与期望结果

Something.

## 方案与取舍

One option lost: complexity.

## 验收标准

- Something observable.

## OpenSpec 落点

- capability: \`openspec/specs/run/protocol\`
- 入口: \`pnpm test\`
- 看到: the guard passes
- 反例: the named test goes red
- 证据面: \`tests/fixture.spec.ts\`
- 明确不做: unrelated behavior

## Change map

- change_count: ${changeCount}
- changes: ${changes}
- why_this_many: one
- not_split_because: one
- landing_order: 1/1

${body}`)
}

test('a well-formed change passes the shape check', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const dir = makeChange(root, 'change-1')
  assert.deepEqual(checkChangeShape(root, dir), [])
})

test('a missing proposal section is reported', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const dir = makeChange(root, 'change-1', { proposalText: proposal().replace('## Routing', '## Ruoting') })
  const errors = checkChangeShape(root, dir)
  assert.match(errors.join('; '), /missing section: Routing/)
})

test('an empty Decomposition field is reported', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const dir = makeChange(root, 'change-1', { proposalText: proposal().replace('- why_this_many: one seam', '- why_this_many:') })
  assert.match(checkChangeShape(root, dir).join('; '), /Decomposition\.why_this_many is empty/)
})

test('a dangling source_issue is reported', () => {
  const root = tempRoot()
  const dir = makeChange(root, 'change-1')
  assert.match(checkChangeShape(root, dir).join('; '), /source_issue does not resolve: card-1/)
})

test('a behavior change without a delta spec is reported, and skip_specs excuses it', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const skip = proposal().replace(
    '### Modified Capabilities\n\n- `run-protocol`: one requirement.',
    '### Modified Capabilities\n\n- none: no spec-level behavior',
  )
  const dir = makeChange(root, 'change-1', { delta: null, proposalText: skip })
  assert.match(checkChangeShape(root, dir).join('; '), /no delta spec/)

  write(root, 'openspec/changes/change-1/.openspec.yaml', 'schema: bizsim\nskip_specs: true\n')
  assert.deepEqual(checkChangeShape(root, dir), [])
})

test('tasks without a Delivery Record are reported', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const dir = makeChange(root, 'change-1', { tasks: '# Tasks\n\n- [ ] 1.1 a test\n' })
  assert.match(checkChangeShape(root, dir).join('; '), /Delivery Record/)
})

test('a live issue card without a Change map is reported', () => {
  const root = tempRoot()
  const file = write(root, '_backlog/issues/bare.md', `---
status: 待落地
opened: 2026-10-22
type: Task
---

# Issue: bare

## 问题与期望结果

x

## 方案与取舍

y

## 验收标准

z
`)
  assert.match(checkCardShape(root, file).join('; '), /Change map/)
})

test('a ready issue without a real OpenSpec seed is reported by the shape gate', () => {
  const root = tempRoot()
  const file = makeCard(root, 'seeded-card')
  assert.deepEqual(checkCardShape(root, file), [])

  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/## OpenSpec 落点[\s\S]*?(?=\n## )/, ''), 'utf8')
  assert.match(checkCardShape(root, file).join('; '), /OpenSpec 落点/)

  const seeded = makeCard(root, 'seeded-card')
  fs.writeFileSync(file, fs.readFileSync(seeded, 'utf8').replace('- 看到: the guard passes', '- 看到: <result>'), 'utf8')
  assert.match(checkCardShape(root, file).join('; '), /OpenSpec 落点\.看到 is a placeholder/)
})

test('a closed card must be archived, name an archived change, and carry a landing line', () => {
  const root = tempRoot()
  const live = makeCard(root, 'closed-card', { status: '已结', review: 'agent' })
  assert.match(checkCardShape(root, live).join('; '), /must be archived/)

  const archived = makeCard(root, 'closed-card', { status: '已结', review: 'agent', archived: true })
  assert.match(checkCardShape(root, archived).join('; '), /named change not found: change-1/)

  fs.mkdirSync(path.join(root, 'openspec/changes/archive/2026-10-22-change-1'), { recursive: true })
  const withLanding = makeCard(root, 'closed-card', {
    status: '已结',
    review: 'agent',
    archived: true,
    body: '\n## 落地关联\n\n- change: `change-1` (archived 2026-10-22)\n',
  })
  assert.deepEqual(checkCardShape(root, withLanding), [])
})

test('a closed card cannot claim zero changes and name one', () => {
  const root = tempRoot()
  fs.mkdirSync(path.join(root, 'openspec/changes/archive/2026-10-22-change-1'), { recursive: true })
  const file = makeCard(root, 'card-1', {
    status: '已结',
    review: 'agent',
    archived: true,
    changeCount: '0',
    body: '\n## 落地关联\n\n- change: `change-1` (archived 2026-10-22)\n',
  })
  assert.match(checkCardShape(root, file).join('; '), /change_count: 0 but names changes/)
})

test('a bug card without repro or fix criteria is reported', () => {
  const root = tempRoot()
  const file = write(root, '_backlog/bugs/b.md', `---
status: 调查中
opened: 2026-10-22
severity: P1
fix: none
---

# BUG: x

## 症状

Nothing.
`)
  const errors = checkCardShape(root, file).join('; ')
  assert.match(errors, /missing 复现/)
  assert.match(errors, /missing 修好判据/)
  assert.match(errors, /missing 根因/)
})

test('a bug card source outside the source vocabulary is reported', () => {
  const root = tempRoot()
  const file = write(root, '_backlog/bugs/bad-source.md', `---
status: 调查中
opened: 2026-10-22
severity: P1
source: séance
fix: none
---

# BUG: x

## 症状

Nothing.
`)
  assert.match(checkCardShape(root, file).join('; '), /source "séance" is not one of runtime\|e2e\|contract\|audit\|toolchain\|gate/)
})

test('an unknown issue status is reported', () => {
  const root = tempRoot()
  const file = write(root, '_backlog/issues/bad-status.md', `---
status: 随便
opened: 2026-10-22
type: Task
---

# Issue: bad

## 问题与期望结果

x

## 方案与取舍

y

## 验收标准

z
`)
  assert.match(checkCardShape(root, file).join('; '), /status "随便" is not one of/)
})

test('an unknown bug status and a missing root cause are reported', () => {
  const root = tempRoot()
  const file = write(root, '_backlog/bugs/bad.md', `---
status: 待看
opened: 2026-10-22
severity: P1
fix: none
---

# BUG: x

## 症状

S.

## 复现

R.

## 修好判据

F.
`)
  const errors = checkCardShape(root, file).join('; ')
  assert.match(errors, /status "待看" is not one of/)
  assert.match(errors, /missing 根因/)
})

test('source_issue resolves inside the typed archive', () => {
  const root = tempRoot()
  write(root, '_backlog/_archive/bugs/card-2.md', '# BUG: x\n\n> 严重级别: P1 | 发现: 2026-10-22 | 状态: 修就绪\n\n## 症状\n\nS.\n\n## 根因\n\nR.\n\n## 复现\n\nR.\n\n## 修好判据\n\nF.\n\n## 修复关联\n\nE.\n')
  const dir = makeChange(root, 'change-2', { proposalText: proposal({ sourceIssue: '`card-2`' }) })
  assert.deepEqual(checkChangeShape(root, dir), [])
})

test('the gate prefers the locally pinned CLI', () => {
  const root = tempRoot()
  const bin = path.join(root, 'node_modules/.bin/openspec')
  fs.mkdirSync(path.dirname(bin), { recursive: true })
  fs.writeFileSync(bin, '#!/bin/sh\nexit 0\n', 'utf8')
  assert.equal(resolveCli(root), bin)
  assert.equal(resolveCli(tempRoot()), 'openspec')
})

test('a change must use the project schema', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const dir = makeChange(root, 'change-1', { metadata: 'schema: spec-driven\n' })
  assert.match(checkChangeShape(root, dir).join('; '), /schema must be bizsim/)
})

test('a contract change needs `- none:` and rejects a named approval', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const withApproval = makeChange(root, 'change-a', {
    proposalText: proposal().replace(
      '- none: not a protected surface',
      '- approver: human: Alice\n- date: 2026-10-22\n- decision: approved\n- conditions: approved\n- rejected_impact: R-001',
    ),
  })
  assert.match(checkChangeShape(root, withApproval).join('; '), /contract change must write `- none:/)
})

test('a protected change rejects operator, agent, placeholder, retired decision_id, and missing rejected_impact', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  writeRejectedFixture(root, { activeIds: ['R-001'] })

  const operator = makeChange(root, 'change-op', { proposalText: protectedProposal({ approver: 'human: operator' }) })
  assert.match(checkChangeShape(root, operator).join('; '), /must be a human, not an operator\/agent/)

  const agent = makeChange(root, 'change-agent', { proposalText: protectedProposal({ approver: 'agent' }) })
  assert.match(checkChangeShape(root, agent).join('; '), /approver: human:/)

  const placeholder = makeChange(root, 'change-placeholder', { proposalText: protectedProposal({ decision: 'approved | rejected' }) })
  assert.match(checkChangeShape(root, placeholder).join('; '), /decision: approved/)

  const missing = makeChange(root, 'change-missing', { proposalText: protectedProposal({ rejectedImpact: '' }) })
  assert.match(checkChangeShape(root, missing).join('; '), /Approval\.rejected_impact is empty/)

  const retiredLegacy = makeChange(root, 'change-legacy', { proposalText: protectedProposal({ rejectedImpact: 'none: no rejected route', decisionId: 'D1' }) })
  assert.match(checkChangeShape(root, retiredLegacy).join('; '), /Approval\.decision_id is retired/)
})

test('a protected change with a human and a resolvable rejected_impact or none reason passes', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  writeRejectedFixture(root, { activeIds: ['R-001', 'R-002'] })
  const dir = makeChange(root, 'change-human', { proposalText: protectedProposal({ rejectedImpact: 'R-001..R-002' }) })
  assert.deepEqual(checkChangeShape(root, dir), [])
  const noneDir = makeChange(root, 'change-none', { proposalText: protectedProposal({ rejectedImpact: 'none: pure schema boundary with no rejected route' }) })
  assert.deepEqual(checkChangeShape(root, noneDir), [])
})

test('a protected change cannot cite a superseded R-NNN unless declaring supersedes', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  writeRejectedFixture(root, { activeIds: ['R-001'], supersededIds: ['R-002'] })
  const dir = makeChange(root, 'change-retired', { proposalText: protectedProposal({ rejectedImpact: 'R-002' }) })
  assert.match(checkChangeShape(root, dir).join('; '), /cites superseded R-002/)
  const reopening = makeChange(root, 'change-reopen', { proposalText: protectedProposal({ rejectedImpact: 'supersedes R-002' }) })
  assert.deepEqual(checkChangeShape(root, reopening), [])
})

test('class picks the approval rule', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')

  assert.deepEqual(checkChangeShape(root, makeChange(root, 'change-ok')), [])

  const protectedNone = makeChange(root, 'change-protected', {
    proposalText: proposal().replace('- class: contract', '- class: protected'),
  })
  assert.match(checkChangeShape(root, protectedNone).join('; '), /protected change needs a named approval/)

  const badClass = makeChange(root, 'change-class', { proposalText: proposal().replace('- class: contract', '- class: L2') })
  assert.match(checkChangeShape(root, badClass).join('; '), /Routing\.class must be contract or protected/)
})

test('a comment-only design is rejected', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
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
`
  const dir = makeChange(root, 'change-empty-design', { design })
  const errors = checkChangeShape(root, dir).join('; ')
  assert.match(errors, /design\.md empty section: Context/)
  assert.match(errors, /design\.md empty section: Alternatives/)
})

test('a placeholder non-scope, impact, and capability declaration are reported', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const dir = makeChange(root, 'change-placeholders', {
    proposalText: proposal()
      .replace('- 明确不做：no product behavior.', '- 明确不做：<non-scope>')
      .replace('- Compatibility: none', '- Compatibility: <compatibility>')
      .replace('- `run-protocol`: one requirement.', '- `<capability>`: a placeholder'),
  })
  const errors = checkChangeShape(root, dir).join('; ')
  assert.match(errors, /What Changes non-scope is empty or a placeholder/)
  assert.match(errors, /Impact\.Compatibility is a placeholder/)
  assert.match(errors, /Capabilities contains a placeholder/)
})

test('a declared capability without a delta, and a delta without a declaration, are reported', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const missingDelta = makeChange(root, 'change-missing-delta', {
    proposalText: proposal().replace('- `run-protocol`: one requirement.', '- `legacy-runs`: one requirement'),
  })
  assert.match(checkChangeShape(root, missingDelta).join('; '), /declared capability has no delta spec: legacy-runs/)

  const missingDeclaration = makeChange(root, 'change-missing-decl', {
    proposalText: proposal().replace(
      '### Modified Capabilities\n\n- `run-protocol`: one requirement.',
      '### Modified Capabilities\n\n- none: no spec-level behavior',
    ),
  })
  assert.match(checkChangeShape(root, missingDeclaration).join('; '), /delta capability is not declared in proposal: run-protocol/)
})

test('a design without its required sections is reported', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const dir = makeChange(root, 'change-1', { design: '# Design\n\n## Context\n\nonly context\n' })
  const errors = checkChangeShape(root, dir).join('; ')
  assert.match(errors, /design\.md missing section: Alternatives/)
  assert.match(errors, /design\.md missing section: Risks \/ Trade-offs/)
})

test('a change above the envelope is rejected', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const requirement = (name: string): string => `### Requirement: ${name}\n\nText.\n\n#### Scenario: s\n\n- **WHEN** a\n- **THEN** b`
  const five = ['a', 'b', 'c', 'd', 'e'].map(requirement).join('\n\n')
  const wide = makeChange(root, 'change-wide', { delta: `## ADDED Requirements\n\n${five}\n` })
  assert.match(checkChangeShape(root, wide).join('; '), /5 added\/modified requirements; at most 4/)

  const threeCaps = makeChange(root, 'change-caps', { delta: '## ADDED Requirements\n\n' + requirement('x') + '\n' })
  write(root, 'openspec/changes/change-caps/specs/cockpit/spec.md', '## ADDED Requirements\n\n' + requirement('y') + '\n')
  write(root, 'openspec/changes/change-caps/specs/assessment/spec.md', '## ADDED Requirements\n\n' + requirement('z') + '\n')
  assert.match(checkChangeShape(root, threeCaps).join('; '), /3 capabilities .*at most 2/)
})

test('a triggered policy path must resolve', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const dir = makeChange(root, 'change-1', {
    proposalText: proposal().replace('none: test fixture', 'openspec/policies/does-not-exist.md'),
  })
  assert.match(checkChangeShape(root, dir).join('; '), /triggered policy does not resolve/)
})

interface CardWithMapOptions {
  status?: string
  count?: string
  changes?: string
  carriedBy?: string | null
  why?: string
  notSplit?: string
  order?: string
  acceptance?: string
  landing?: string
  review?: string | null
  archived?: boolean
}

function cardWithMap(root: string, id: string, {
  status = '待落地',
  count = '1',
  changes = '`change-1`',
  carriedBy = null,
  why = 'one seam',
  notSplit = 'one landing',
  order = '1/1',
  acceptance = '- Something observable.',
  landing = '',
  review = null,
  archived = false,
}: CardWithMapOptions = {}): string {
  const reviewFields = review
    ? `review: ${review}\nreviewed: 2026-10-22\nreviewer: agent\nreview_note: reviewed\n`
    : ''
  const dir = archived ? '_backlog/_archive/issues' : '_backlog/issues'
  return write(root, `${dir}/${id}.md`, `---
status: ${status}
opened: 2026-10-22
type: Task
${reviewFields}---

# Issue: ${id}

## 问题与期望结果

Something.

## 方案与取舍

One option lost.

## 验收标准

${acceptance}

## OpenSpec 落点

- capability: \`openspec/specs/run/protocol\`
- 入口: \`pnpm test\`
- 看到: the guard passes
- 反例: the named test goes red
- 证据面: \`tests/fixture.spec.ts\`
- 明确不做: unrelated behavior

## Change map

- change_count: ${count}
- changes: ${changes}
${carriedBy ? `- carried_by: ${carriedBy}\n` : ''}- why_this_many: ${why}
- not_split_because: ${notSplit}
- landing_order: ${order}

${landing}`)
}

test('a pending map is legal while the capability boundary is open', () => {
  const root = tempRoot()
  const card = cardWithMap(root, 'pending-card', {
    status: '推敲中',
    count: 'pending',
    changes: 'none',
    why: 'capability boundary inventory is not decided',
    notSplit: 'not applicable until the boundary is settled',
    order: 'not applicable yet',
  })
  assert.deepEqual(checkCardShape(root, card), [])
})

test('a pending map cannot close a card', () => {
  const root = tempRoot()
  const card = cardWithMap(root, 'pending-card', {
    status: '已结',
    archived: true,
    review: 'agent',
    count: 'pending',
    changes: 'none',
    why: 'capability boundary inventory is not decided',
    notSplit: 'not applicable until the boundary is settled',
    order: 'not applicable yet',
    landing: '\n## 落地关联\n\n- change: none (not applicable)\n',
  })
  assert.match(checkCardShape(root, card).join('; '), /Change map is pending/)
})

test('a carried card is legal before its carrier exists, but not at close', () => {
  const root = tempRoot()
  const open = cardWithMap(root, 'carried-card', {
    count: '0',
    changes: 'none',
    carriedBy: 'carrier',
    why: 'delivered by the carrier card',
    notSplit: 'one component',
    order: 'carried by carrier',
  })
  assert.deepEqual(checkCardShape(root, open), [])

  const close = cardWithMap(root, 'carried-card', {
    status: '已结',
    archived: true,
    review: 'agent',
    count: '0',
    changes: 'none',
    carriedBy: 'carrier',
    why: 'delivered by the carrier card',
    notSplit: 'one component',
    order: 'carried by carrier',
    landing: '\n## 落地关联\n\n- change: `carrier` (archived 2026-10-22)\n',
  })
  assert.match(checkCardShape(root, close).join('; '), /named change not found: carrier/)
})

test('a closed card needs a landing line and every named change', () => {
  const root = tempRoot()
  fs.mkdirSync(path.join(root, 'openspec/changes/archive/2026-10-22-change-1'), { recursive: true })
  const noLanding = cardWithMap(root, 'closed-card', { status: '已结', archived: true, review: 'agent', landing: '' })
  assert.match(checkCardShape(root, noLanding).join('; '), /落地关联/)

  const withLanding = cardWithMap(root, 'closed-card', {
    status: '已结',
    archived: true,
    review: 'agent',
    landing: '\n## 落地关联\n\n- change: `change-1` (archived 2026-10-22)\n',
  })
  assert.deepEqual(checkCardShape(root, withLanding), [])
})

test('a map without its rationale is not a map', () => {
  const root = tempRoot()
  const card = cardWithMap(root, 'thin-map', {
    count: '0',
    changes: 'none',
    why: 'direct: no behavior delta',
    notSplit: '',
    order: '',
  })
  const errors = checkCardShape(root, card).join('; ')
  assert.match(errors, /Change map\.not_split_because is empty/)
  assert.match(errors, /Change map\.landing_order is empty/)
})

test('a comment-only acceptance and a TBD rationale are rejected', () => {
  const root = tempRoot()
  const card = cardWithMap(root, 'bad-content', {
    count: '1',
    changes: '`change-1`',
    why: '待定',
    acceptance: '<!-- todo -->',
  })
  const errors = checkCardShape(root, card).join('; ')
  assert.match(errors, /验收标准/)
  assert.match(errors, /why_this_many is a placeholder/)
})

test('a pending source card cannot open a change', () => {
  const root = tempRoot()
  cardWithMap(root, 'pending-source', {
    status: '推敲中',
    count: 'pending',
    changes: 'none',
    why: 'capability boundary inventory is not decided',
    notSplit: 'not applicable',
    order: 'not applicable',
  })
  const dir = makeChange(root, 'change-x', { proposalText: proposal({ sourceIssue: '`pending-source`' }), syncCard: false })
  const errors = checkChangeShape(root, dir).join('; ')
  assert.match(errors, /source issue pending-source is not 待落地/)
  assert.match(errors, /source issue pending-source has a pending Change map/)
})

test('a source card must name the change and a multi-change proposal needs this_change', () => {
  const root = tempRoot()
  cardWithMap(root, 'card-a', { count: '1', changes: '`other-change`' })
  const missing = makeChange(root, 'change-1', { proposalText: proposal({ sourceIssue: '`card-a`' }), syncCard: false })
  assert.match(checkChangeShape(root, missing).join('; '), /does not name this change/)

  cardWithMap(root, 'card-a', { count: '2', changes: '`other-change`, `change-1`' })
  const multi = makeChange(root, 'change-1', { proposalText: proposal({ sourceIssue: '`card-a`', changeCount: '2' }), syncCard: false })
  assert.match(checkChangeShape(root, multi).join('; '), /this_change is empty/)
})

test('a carried_issues proposal and a matching carried_by card pass', () => {
  const root = tempRoot()
  cardWithMap(root, 'carrier-source', { count: '1', changes: '`carrier`' })
  cardWithMap(root, 'carried-a', {
    count: '0',
    changes: 'none',
    carriedBy: 'carrier',
    why: 'delivered by the carrier',
    notSplit: 'one component',
    order: 'carried',
  })
  const dir = makeChange(root, 'carrier', {
    proposalText: proposal({ sourceIssue: '`carrier-source`' }).replace('- landing_order: 1/1', '- landing_order: 1/1\n- carried_issues: `carried-a`'),
    syncCard: false,
  })
  assert.deepEqual(checkChangeShape(root, dir), [])
})

test('the envelope counts removed blocks as well as added and modified', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const requirement = (name: string): string => `### Requirement: ${name}\n\nText.\n\n#### Scenario: s\n\n- **WHEN** a\n- **THEN** b`
  const ten = Array.from({ length: 10 }, (_, i) => requirement(`removed-${i}`)).join('\n\n')
  const removed = makeChange(root, 'change-removed', {
    delta: `## REMOVED Requirements\n\n${ten}\n`,
  })
  assert.match(checkChangeShape(root, removed).join('; '), /10 requirement blocks .*at most 6/)

  const six = ['a', 'b', 'c'].map(requirement).join('\n\n')
  const move = makeChange(root, 'change-move', {
    delta: `## ADDED Requirements\n\n${six}\n\n## REMOVED Requirements\n\n${six}\n`,
  })
  assert.deepEqual(checkChangeShape(root, move), [])
})

test('a removed requirement left in the main spec is reported', () => {
  const root = tempRoot()
  assert.deepEqual(removedRequirementErrors(root), [], 'no archive is not an error')
  write(root, 'openspec/changes/archive/2026-01-01-old/specs/deployment/spec.md',
    '## REMOVED Requirements\n\n### Requirement: Old setup\n\nReason: gone\n')
  write(root, 'openspec/specs/deployment/spec.md', '### Requirement: Old setup\n\nstill here\n')
  const errors = removedRequirementErrors(root)
  assert.equal(errors.length, 1)
  assert.match(errors[0] ?? '', /removed requirement "Old setup" still exists/)
  write(root, 'openspec/specs/deployment/spec.md', '### Requirement: New setup\n')
  assert.deepEqual(removedRequirementErrors(root), [])
})

test('Delivery Record rejects a bad acceptance face or evidence class', () => {
  const root = tempRoot()
  const dir = path.join(root, 'openspec/changes/check')
  write(root, 'openspec/changes/check/proposal.md', proposal())
  write(root, 'openspec/changes/check/design.md', DESIGN)
  write(root, 'openspec/changes/check/tasks.md', TASKS.replace('- 验收面: L0', '- 验收面: L9').replace('- 证据等级: deterministic test', '- 证据等级: vibes'))
  write(root, 'openspec/changes/check/.openspec.yaml', 'schema: bizsim\nskip_specs: true\n')
  write(root, 'openspec/changes/check/specs/.gitkeep', '')
  const errors = checkChangeShape(root, dir).join('; ')
  assert.match(errors, /验收面 must be none or L0\.\.L4/)
  assert.match(errors, /证据等级 must use/)
})

/**
 * x-schema-rev 3 asks the author two questions the earlier record could not:
 * which failure class the change can break, and why the chosen lane is the
 * lowest one that sees it. The fields are gated by revision so an archived or
 * older live change is not retroactively red.
 */
test('a revision-3 change must name its failure class, lane reason, and rung', () => {
  const root = tempRoot()
  const errors = checkChangeShape(root, v2Change(root, { revision: 3 })).join('; ')
  for (const label of LADDER_FIELDS) {
    assert.match(errors, new RegExp(`Delivery Record\\.${label} is empty`), `rev 3 must require ${label}`)
  }
})

test('a revision-2 change keeps passing without the ladder fields', () => {
  const root = tempRoot()
  assert.deepEqual(checkChangeShape(root, v2Change(root, { revision: 2 })), [])
})

test('a revision-3 change may answer `n/a` for the rung, but not a placeholder', () => {
  const nA = LADDER_RECORD.replace(/^- 台阶: .*$/m, '- 台阶: n/a (documentation-only)')
  const root = tempRoot()
  assert.deepEqual(checkChangeShape(root, v2Change(root, { revision: 3, ladder: nA })), [])

  const root2 = tempRoot()
  const rewritten = LADDER_RECORD.replace(/^- 台阶: .*$/m, '- 台阶: TBD')
  assert.notEqual(rewritten, LADDER_RECORD, 'the rung label must still be the one the record writes')
  const placeholder = checkChangeShape(root2, v2Change(root2, {
    revision: 3,
    ladder: rewritten,
  })).join('; ')
  assert.match(placeholder, /Delivery Record\.台阶 is a placeholder/)
})

test('a revision-3 change with the ladder fields passes, and a placeholder fails', () => {
  const root = tempRoot()
  assert.deepEqual(checkChangeShape(root, v2Change(root, { revision: 3, ladder: LADDER_RECORD })), [])

  const root2 = tempRoot()
  const placeholder = checkChangeShape(root2, v2Change(root2, {
    revision: 3,
    ladder: LADDER_RECORD.replace(/^- 失败类: .*$/m, '- 失败类: TBD'),
  })).join('; ')
  assert.match(placeholder, /Delivery Record\.失败类 is a placeholder/)
})

function tasksWith({ boxes = '- [ ] 1.1 a test', unrun = 'none', impact = '`checks/gates/openspec.mjs`', delivery = '' } = {}) {
  return `# Tasks

## 1. Work

${boxes}

## Delivery Record

- 外部行为: a test
- 影响面: ${impact}
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: node --test
${delivery}- 未执行的检查: ${unrun}

## Deviation Register

- none: no deviation
`
}

function skipSpecsChange(root: string, tasksText: string): string {
  makeCard(root, 'card-1')
  return makeChange(root, 'check', {
    proposalText: proposal().replace('- `run-protocol`: one requirement.', '- none: tooling change'),
    tasks: tasksText,
    delta: null,
    metadata: 'schema: bizsim\nskip_specs: true\n',
  })
}

test('the record may not name its own checked task as unrun', () => {
  const root = tempRoot()
  const dir = skipSpecsChange(root, tasksWith({
    boxes: '- [x] 1.1 a test\n- [x] 2.4 live page',
    unrun: 'the value-persist + H0-use step of 2.4',
  }))
  const errors = checkChangeShape(root, dir).join('; ')
  assert.match(errors, /未执行的检查 names task 2\.4, which is checked/)
})

test('the same record without the id passes', () => {
  const root = tempRoot()
  const dir = skipSpecsChange(root, tasksWith({
    boxes: '- [x] 1.1 a test\n- [x] 2.4 live page',
    unrun: 'the H0 live run on a signed-in home',
  }))
  assert.deepEqual(checkChangeShape(root, dir), [])
})

test('a checked task may not say it was not exercised', () => {
  const root = tempRoot()
  const dir = skipSpecsChange(root, tasksWith({ boxes: '- [x] 2.4 live page not exercised' }))
  assert.match(checkChangeShape(root, dir).join('; '), /task 2\.4 is checked but says it was not run/)
})

test('an open task that says not exercised is not a contradiction', () => {
  const root = tempRoot()
  const dir = skipSpecsChange(root, tasksWith({ boxes: '- [ ] 2.4 live page not exercised' }))
  assert.deepEqual(checkChangeShape(root, dir), [])
})

test('a checked task that only quotes the phrase is a reference, not a claim', () => {
  const root = tempRoot()
  const dir = skipSpecsChange(root, tasksWith({ boxes: '- [x] 2.4 assert `not exercised` is rejected' }))
  assert.deepEqual(checkChangeShape(root, dir), [])
})


test('a change that names only backlog paths must declare delivery: docs', () => {
  const root = tempRoot()
  const dir = skipSpecsChange(root, tasksWith({ impact: '`_backlog/issues/card.md`' }))
  assert.match(checkChangeShape(root, dir).join('; '), /names no system path/)
})

test('the same record passes with an explicit delivery: docs line', () => {
  const root = tempRoot()
  const dir = skipSpecsChange(root, tasksWith({
    impact: '`_backlog/issues/card.md`',
    delivery: '- delivery: docs (wording only)\n',
  }))
  assert.deepEqual(checkChangeShape(root, dir), [])
})


const LADDER_RECORD = [
  '- 失败类: 规则漂移（SSOT 与投影不一致）',
  '- 选层理由: in-process text predicate; a child process adds only cost',
  '- 台阶: 2 (行为 spec)',
].join('\n') + '\n'

function v2Change(
  root: string,
  { claim = true, boxes = '- [ ] 1.1 a test', coordinate = 'runtime/e2e/cases.png', ladder = '', revision = 2 } = {},
): string {
  makeCard(root, 'card-1')
  const base = proposal().replace('- \u0060run-protocol\u0060: one requirement.', '- none: tooling change')
  const observable = '\n## 可观察断言\n\n- 入口: the Cases chip in the right sidebar\n- 看到: 案件 · 1\n- 反例: drop the closed filter; the count test goes red\n'
  const proposalText = claim ? base.replace('## What Changes', observable + '\n## What Changes') : base
  const tasks = '# Tasks\n\n## 1. Work\n\n' + boxes + '\n\n## Delivery Record\n\n- 外部行为: a test\n- 影响面: \u0060checks/gates/openspec.mjs\u0060\n- 验收面: L0\n- 证据等级: deterministic test\n- 实际跑了什么: node --test\n- 证据坐标: ' + coordinate + '\n- 先红检查: drop the filter; the count test goes red\n' + ladder + '- 未执行的检查: none\n\n## Deviation Register\n\n- none: x\n'
  return makeChange(root, 'check', { proposalText, tasks, delta: null, metadata: `schema: bizsim\nskip_specs: true\nx-schema-rev: ${revision}\n` })
}

test('a v2 change without the observable claim is reported', () => {
  const root = tempRoot()
  const dir = v2Change(root, { claim: false })
  assert.match(checkChangeShape(root, dir).join('; '), /missing ## 可观察断言/)
})

test('a v2 change with the claim, a coordinate, and a falsifier passes', () => {
  const root = tempRoot()
  const dir = v2Change(root)
  assert.deepEqual(checkChangeShape(root, dir), [])
})

test('an applied v2 change may not say the evidence was not collected', () => {
  const root = tempRoot()
  const dir = v2Change(root, { boxes: '- [x] 1.1 a test', coordinate: 'Not collected: planned' })
  assert.match(checkChangeShape(root, dir).join('; '), /not collected, but every task is checked/)
})

test('a renamed requirement left under its old name is reported', () => {
  const root = tempRoot()
  write(root, 'openspec/changes/archive/2026-01-01-rename/specs/deployment/spec.md',
    '## RENAMED Requirements\n\n- FROM: `Old setup`\n- TO: `New setup`\n')
  write(root, 'openspec/specs/deployment/spec.md', '### Requirement: Old setup\n')
  const errors = removedRequirementErrors(root)
  assert.equal(errors.length, 1)
  assert.match(errors[0] ?? '', /renamed requirement "Old setup" still exists/)
  write(root, 'openspec/specs/deployment/spec.md', '### Requirement: New setup\n')
  assert.deepEqual(removedRequirementErrors(root), [])
})

const BUG_HEAD = `---
status: 修就绪
opened: 2026-11-13
severity: P1
fix: none
---

# BUG: x

## 症状

S.

## 根因

R.

## 复现

R.

`

test('a new P0/P1 bug card must answer which check should have been red', () => {
  const root = tempRoot()
  const file = write(root, '_backlog/bugs/new-p1.md', `${BUG_HEAD}## 修好判据\n\nF.\n\n## 修复关联\n\nE.\n`)
  const errors = checkCardShape(root, file).join('; ')
  assert.match(errors, /missing 本该红的检查/)
  assert.match(errors, /needs ## 本该红的检查/)
})

test('a fixed P1 card names a permanent regression that exists', () => {
  const root = tempRoot()
  fs.mkdirSync(path.join(root, 'openspec/changes/fix-x'), { recursive: true })
  write(root, 'tests/demo.spec.mjs', "import test from 'node:test';\ntest('a demo regression', () => {});\n")
  write(root, 'probes/analyze/defect-families.json', JSON.stringify({
    schema: 1,
    families: {
      'placeholder-predicate-gap': {
        label: 'gate tests emptiness instead of the shared placeholder predicate',
        owner: 'packages/bizsim-pack/src/lib/document.ts',
        asset: 'tests/demo.spec.mjs',
        status: 'seeded',
      },
    },
    bugs: {},
  }))
  // the class row's asset must exist before the card is judged
  write(root, 'tests/demo.spec.mjs', "import test from 'node:test';\ntest('a demo regression', () => {});\n")
  const card = (line: string, fix = 'fix-x'): string => `---
status: 已落修
opened: 2026-11-13
severity: P1
fix: ${fix}
family: placeholder-predicate-gap
---

# BUG: x

## 症状

S.

## 根因

R.

## 复现

R.

## 修复编组

- 编组: solo
- 类别: placeholder-predicate-gap
- 第几轮: 1
- 升格: none

## 本该红的检查

- 断言面：the old test asserted the accepting path only.

## 修好判据

- 永久回归: ${line}

## 红绿证据

- 先红: \`node --test\` -> not ok
- 后绿: \`node --test\` -> pass
- 变异: \`pnpm backlog:prove-red ok\`

\`\`\`diff
--- a/tests/demo.spec.mjs
+++ b/tests/demo.spec.mjs
@@ -1 +1 @@
-test('a demo regression', () => {});
+test('a demo regression', () => { throw new Error('mutated'); });
\`\`\`

## 修复关联

\`tests/demo.spec.mjs\`
`
  const ok = write(root, '_backlog/bugs/ok.md', card('tests/demo.spec.mjs :: a demo regression'))
  assert.deepEqual(checkCardShape(root, ok), [])
  const missing = write(root, '_backlog/bugs/missing.md', card('tests/gone.spec.mjs :: a demo regression'))
  assert.match(checkCardShape(root, missing).join('; '), /does not exist: tests\/gone\.spec\.mjs/)
  const wrong = write(root, '_backlog/bugs/wrong.md', card('tests/demo.spec.mjs :: no such test'))
  assert.match(checkCardShape(root, wrong).join('; '), /title not found in tests\/demo\.spec\.mjs/)
  const direct = write(root, '_backlog/bugs/direct.md', card('tests/demo.spec.mjs :: a demo regression', 'direct'))
  assert.match(checkCardShape(root, direct).join('; '), /fix: direct is retired/)
  const directRegression = write(root, '_backlog/bugs/direct-regression.md', card('direct: the old suite is the regression'))
  assert.match(checkCardShape(root, directRegression).join('; '), /must name a test/)
})

test('cards opened before the guard date are not re-graded', () => {
  const root = tempRoot()
  const file = write(root, '_backlog/bugs/old.md', `---
status: 已落修
opened: 2026-10-22
severity: P1
fix: direct
---

# BUG: old

## 症状

S.

## 根因

R.

## 复现

R.

## 修好判据

F.

## 修复关联

E.
`)
  assert.doesNotMatch(checkCardShape(root, file).join('; '), /本该红的检查|永久回归/)
})

test('skip_specs: true is rejected when touching or declaring packages/bizsim-pack/src/ runtime code', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const skipProposal = proposal()
    .replace('### Modified Capabilities\n\n- `run-protocol`: one requirement.', '### Modified Capabilities\n\n- none: tooling only')
    .replace('- Owner files: check.mjs', '- Owner files: `packages/bizsim-pack/src/lib/gates/panel.mjs`')
  const dir = makeChange(root, 'change-1', {
    delta: null,
    metadata: 'schema: bizsim\nskip_specs: true\n',
    proposalText: skipProposal,
  })
  assert.match(checkChangeShape(root, dir).join('; '), /skip_specs.*packages\/bizsim-pack\/src\//)

  // Even if proposal hides it, actual git changedFiles touching src/ fails skip_specs.
  const cleanSkip = skipProposal.replace('- Owner files: `packages/bizsim-pack/src/lib/gates/panel.mjs`', '- Owner files: `checks/gates/openspec.mjs`')
  fs.writeFileSync(path.join(dir, 'proposal.md'), cleanSkip, 'utf8')
  assert.deepEqual(checkChangeShape(root, dir, { changedFiles: ['checks/gates/openspec.mjs'] }), [])
  assert.match(
    checkChangeShape(root, dir, { changedFiles: ['packages/bizsim-pack/src/lib/document.mjs'] }).join('; '),
    /skip_specs.*packages\/bizsim-pack\/src\//,
  )
  assert.match(
    skipSpecsRuntimeErrors(cleanSkip, TASKS, ['src/lib/md.mjs']).join('; '),
    /skip_specs/,
  )
})

test('applied Delivery Record.影响面 must reconcile bidirectionally with changedFiles', () => {
  const appliedTasks = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace('- 影响面: `checks/gates/openspec.mjs`', '- 影响面: `checks/gates/openspec.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`')

  // Claiming untouched panel.mjs fails once tasks are checked.
  const phantom = impactReconciliationErrors(appliedTasks, ['checks/gates/openspec.mjs'])
  assert.match(phantom.join('; '), /untouched.*panel\.mjs/)

  // Omitting modified core runtime/gate file fails once tasks are checked.
  const omitted = impactReconciliationErrors(
    TASKS.replace('- [ ] 1.1 a test', '- [x] 1.1 a test'),
    ['checks/gates/openspec.mjs', 'packages/bizsim-pack/src/lib/document.mjs'],
  )
  assert.match(omitted.join('; '), /omits.*packages\/bizsim-pack\/src\/lib\/document\.mjs/)

  // Matching impact passes, and open tasks are not prematurely flagged.
  assert.deepEqual(
    impactReconciliationErrors(appliedTasks, ['checks/gates/openspec.mjs', 'packages/bizsim-pack/src/lib/gates/panel.mjs']),
    [],
  )
  assert.deepEqual(impactReconciliationErrors(TASKS, []), [])

  // C1: multiline Delivery Record.影响面 continuation lines must not drop phantom untouched paths.
  const multilineTasks = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace(
      '- 影响面: `checks/gates/openspec.mjs`',
      '- 影响面: `checks/gates/openspec.mjs`,\n  `src/lib/gates/`,\n  `packages/bizsim-pack/src/lib/gates/panel.mjs`',
    )
  assert.match(
    impactReconciliationErrors(multilineTasks, ['checks/gates/openspec.mjs']).join('; '),
    /untouched.*src\/lib\/gates/,
  )

  // M1: globs (`*`), mixed unbackticked paths, and broad ancestor directories (`packages/`, `checks/`) cannot mask bypasses.
  const globTasks = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace('- 影响面: `checks/gates/openspec.mjs`', '- 影响面: `checks/gates/openspec.mjs`, `src/lib/gates/*`')
  assert.ok(impactReconciliationErrors(globTasks, ['checks/gates/openspec.mjs']).length > 0, 'wildcard globs in 影响面 must fail')

  const mixedTasks = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace('- 影响面: `checks/gates/openspec.mjs`', '- 影响面: `checks/gates/openspec.mjs`, packages/bizsim-pack/src/lib/gates/panel.mjs')
  assert.match(
    impactReconciliationErrors(mixedTasks, ['checks/gates/openspec.mjs']).join('; '),
    /untouched.*panel\.mjs/,
  )

  const broadDirTasks = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace('- 影响面: `checks/gates/openspec.mjs`', '- 影响面: `packages/`')
  assert.match(
    impactReconciliationErrors(broadDirTasks, ['packages/bizsim-pack/README.md', 'packages/bizsim-pack/src/lib/document.mjs']).join('; '),
    /omits.*packages\/bizsim-pack\/src\/lib\/document\.mjs/,
  )

  // skipSpecsRuntimeErrors also catches multiline Owner files, globs, and bare packages/bizsim-pack/src.
  const multilineSkip = proposal()
    .replace('- `run-protocol`: one requirement.', '- none: tooling')
    .replace('- Owner files: check.mjs', '- Owner files: `docs/README.md`,\n  `packages/bizsim-pack/src`')
  assert.match(skipSpecsRuntimeErrors(multilineSkip, TASKS, []).join('; '), /skip_specs/)
})

test('a Delivery Record must name a modified release gate or release act', () => {
  const applied = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace('- 影响面: `checks/gates/openspec.mjs`', '- 影响面: `docs/README.md`')
  // The release verdict (`checks/release/`) and the act that writes the record
  // (`tools/release/`) were outside the hand-maintained core set.
  const omitted = impactReconciliationErrors(
    applied,
    ['docs/README.md', 'checks/release/artifact.mjs', 'tools/release/export-dist.ts'],
  )
  assert.match(omitted.join('; '), /omits modified core file `checks\/release\/artifact\.mjs`/)
  assert.match(omitted.join('; '), /omits modified core file `tools\/release\/export-dist\.ts`/)

  // A narrow directory declaration covers the act's directory; a doc-only change
  // is not core; the whole face is still too broad to declare.
  const declared = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace('- 影响面: `checks/gates/openspec.mjs`', '- 影响面: `checks/release/`, `docs/distribution/release.md`')
  assert.deepEqual(
    impactReconciliationErrors(declared, ['checks/release/artifact.mjs', 'docs/distribution/release.md']),
    [],
  )
  const broad = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace('- 影响面: `checks/gates/openspec.mjs`', '- 影响面: `checks/`')
  assert.match(
    impactReconciliationErrors(broad, ['checks/release/artifact.mjs']).join('; '),
    /omits modified core file `checks\/release\/artifact\.mjs`/,
  )
})

test('a glob inside a fixture does not hide the following test titles', () => {
  // `checks/probe/*.mjs` inside a fixture string used to open a block comment and
  // swallow every following title (BUG-104).
  const source = [
    "test('first', () => {});",
    "const token = 'checks/probe/*.mjs';",
    "test('second', () => {});",
    '/* a later real comment closes the naive block comment */',
  ].join('\n')
  assert.deepEqual(testTitles(source), ['first', 'second'])
  // A real comment still hides its quoted test, and a `//` inside a string is text.
  const commented = "/* test('hidden', () => {}) */\ntest('visible', () => {});\nconst url = 'https://x/y';"
  assert.deepEqual(testTitles(commented), ['visible'])
  // A regex literal may contain quotes; they must not open a string either.
  const regexSource = "const r = /['\"]/g;\ntest('after-regex', () => {});"
  assert.deepEqual(testTitles(regexSource), ['after-regex'])
})

test('seamProofErrors rejects run-gates trace rows and mutant suites pointing at internal helper suites', () => {
  const root = tempRoot()
  write(root, 'docs/reference/spec-trace.md', [
    '| Capability | Requirement | Proof |',
    '|---|---|---|',
    '| run-gates | The artifact grammar is one contract | `./tests/lib/method/document.spec.mjs` :: grammar rules |',
  ].join('\n'))
  write(
    root,
    'checks/mutants/run.ts',
    'export const MUTANTS = [\n  { suite: "./tests/lib/method/document.spec.mjs", id: "M1" },\n  { id: \'M2\', suite: \'tests/lib/gates/artifact-gates.spec.mjs\' },\n];\n',
  )
  const errors = seamProofErrors(root)
  assert.match(errors.join('; '), /spec-trace.*run-gates.*internal helper suite.*document\.spec\.mjs/)
  assert.match(errors.join('; '), /mutant.*internal helper suite.*document\.spec\.mjs/)

  // A public CLI suite may share a basename with an internal helper (`calc`,
  // `env`): only `tests/lib/**` is in scope, so the CLI proof must stay legal.
  write(root, 'docs/reference/spec-trace.md', [
    '| Capability | Requirement | Proof |',
    '|---|---|---|',
    '| run-gates | The artifact grammar is one contract | `tests/lib/gates/artifact-gates.spec.mjs` :: grammar rules |',
    '| run-gates | The calculator has a public door | `tests/cli/calc.e2e.ts` :: calc is registered |',
  ].join('\n'))
  write(root, 'checks/mutants/run.ts', 'export const MUTANTS = [\n  { id: \'M1\', suite: \'tests/lib/gates/artifact-gates.spec.mjs\' },\n];\n')
  assert.deepEqual(seamProofErrors(root), [])

  // A composite proof hides a second suite after the first; every path counts.
  write(root, 'docs/reference/spec-trace.md', [
    '| Capability | Requirement | Proof |',
    '|---|---|---|',
    '| run-gates | Two paths in one cell | `tests/lib/gates/artifact-gates.spec.mjs` :: ok and `tests/lib/method/document.spec.mjs` |',
  ].join('\n'))
  assert.match(seamProofErrors(root).join('; '), /internal helper suite \(tests\/lib\/method\/document\.spec\.mjs\)/)
})

test('guarded issue close requires itemized AC coordinates and subagent/user review on gate seam', () => {
  const root = tempRoot()
  write(root, 'openspec/changes/archive/2026-11-14-change-1/.openspec.yaml', 'schema: bizsim\nskip_specs: true\n')
  write(root, 'openspec/changes/archive/2026-11-14-change-1/proposal.md', proposal().replace('- `run-protocol`: one requirement.', '- none: governance').replace('- seam: gate', '- seam: config').replace('- Owner files: check.mjs', '- Owner files: `checks/gates`'))

  const closedCard = ({ review = 'agent', reviewer = 'agent', note = '' }): string => write(root, '_backlog/_archive/issues/guarded.md', `---
status: 已结
opened: 2026-11-14
type: Task
review: ${review}
reviewed: 2026-11-14
${reviewer ? `reviewer: ${reviewer}\n` : ''}review_note: ${note}
---

# Issue: guarded

## 问题与期望结果

x

## 方案与取舍

y

## 验收标准

- **AC1（守卫一）**：门禁拦截 A。
- **AC2（守卫二）**：门禁拦截 B。

## Change map

- change_count: 1
- changes: \`change-1\`
- why_this_many: one
- not_split_because: one
- landing_order: 1/1

## 落地关联

- change: \`change-1\` (archived 2026-11-14)
`)

  // Self-stamped `reviewer: agent` (even via `checks/gates` without trailing `/`) and range shorthand `AC1-AC2` both fail.
  const bad = checkCardShape(root, closedCard({ reviewer: 'agent', note: 'AC1-AC2 all good' })).join('; ')
  assert.match(bad, /AC1/)
  assert.match(bad, /subagent:/)

  // C2: `review: skipped` on a skip_specs guarded change must NOT bypass independent review!
  const skipped = checkCardShape(root, closedCard({
    review: 'skipped',
    reviewer: '',
    note: 'AC1: checks/gates/openspec.mjs; AC2: tests/contracts/spec-trace.spec.mjs',
  })).join('; ')
  assert.match(skipped, /subagent:|review: user/)

  // M2: placeholder words (`none`, `todo`, `` `n/a` ``) and chained empty `AC1: AC2: path` must fail!
  for (const bogus of [
    'AC1: none; AC2: tests/contracts/spec-trace.spec.mjs',
    'AC1: todo; AC2: tests/contracts/spec-trace.spec.mjs',
    'AC1: `n/a`; AC2: tests/contracts/spec-trace.spec.mjs',
    'AC1: AC2: tests/contracts/spec-trace.spec.mjs',
    'AC1: , AC2: tests/contracts/spec-trace.spec.mjs',
  ]) {
    const err = checkCardShape(root, closedCard({ reviewer: 'subagent:adversarial-verifier', note: bogus })).join('; ')
    assert.match(err, /AC1/, `expected placeholder/chained note "${bogus}" to fail AC1`)
  }

  // m2: 2026-11-14+ issue at 待落地 with owned changes must declare numbered AC1..ACn.
  const readyWithoutAc = write(root, '_backlog/issues/no-ac.md', `---
status: 待落地
opened: 2026-11-14
type: Task
---

# Issue: no-ac

## 问题与期望结果

x

## 方案与取舍

y

## 验收标准

- unnumbered bullet only

## Change map

- change_count: 1
- changes: \`change-1\`
- why_this_many: one
- not_split_because: one
- landing_order: 1/1
`)
  assert.match(checkCardShape(root, readyWithoutAc).join('; '), /AC1/)

  // Independent subagent + itemized AC1/AC2 coordinates pass.
  const good = checkCardShape(
    root,
    closedCard({
      reviewer: 'subagent:adversarial-verifier',
      note: 'AC1: checks/gates/openspec.mjs PASS; AC2: tests/contracts/spec-trace.spec.mjs PASS',
    }),
  )
  assert.deepEqual(good, [])
})

/**
 * A reopened change re-adds `.openspec.yaml` when its directory comes back from
 * the archive. The baseline must stay the commit that introduced the change;
 * taking the latest add makes baseline HEAD, the diff empty, and every declared
 * impact a phantom — the archive then refuses with "names untouched file".
 */
test('a reopened change keeps its original baseline, not the reopen commit', () => {
  const root = tempRoot()
  execFileSync('git', ['init'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: root, stdio: 'ignore' })
  const meta = 'openspec/changes/ch1/.openspec.yaml'
  write(root, meta, 'schema: bizsim\n')
  write(root, 'docs/first.md', 'one\n')
  execFileSync('git', ['add', '.'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['commit', '-m', 'open'], { cwd: root, stdio: 'ignore' })
  write(root, 'docs/second.md', 'two\n')
  execFileSync('git', ['add', '.'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['commit', '-m', 'land'], { cwd: root, stdio: 'ignore' })

  // Archive (move away), then reopen (move back) — the reopen re-adds the metadata.
  fs.mkdirSync(path.join(root, 'openspec/changes/archive'), { recursive: true })
  execFileSync('git', ['mv', 'openspec/changes/ch1', 'openspec/changes/archive/ch1'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['commit', '-m', 'archive'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['mv', 'openspec/changes/archive/ch1', 'openspec/changes/ch1'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['commit', '-m', 'reopen'], { cwd: root, stdio: 'ignore' })

  const files = resolveChangeModifiedFiles(root, path.join(root, 'openspec/changes/ch1'))
  assert.ok(files !== null && files.includes('docs/first.md') && files.includes('docs/second.md'),
    `a reopened change must still see its own diff, got ${JSON.stringify(files)}`)
})

test('resolveChangeModifiedFiles handles root commits and non-ASCII paths without quotePath distortion', () => {
  const root = tempRoot()
  execFileSync('git', ['init'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: root, stdio: 'ignore' })
  write(root, 'openspec/changes/ch1/.openspec.yaml', 'schema: bizsim\n')
  write(root, '_dist/安装手册.md', '# 安装手册\n')
  execFileSync('git', ['add', '.'], { cwd: root, stdio: 'ignore' })
  execFileSync('git', ['commit', '-m', 'open'], { cwd: root, stdio: 'ignore' })
  const files = resolveChangeModifiedFiles(root, path.join(root, 'openspec/changes/ch1'))
  assert.ok(Array.isArray(files))
  assert.ok(files.includes('_dist/安装手册.md'), `expected _dist/安装手册.md in ${JSON.stringify(files)}`)
})

test('skip_specs and core impact cover full shipped pack surface including presets, scaffold, scripts, and cordis patch', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const cleanSkip = proposal()
    .replace('### Modified Capabilities\n\n- `run-protocol`: one requirement.', '### Modified Capabilities\n\n- none: tooling only')
    .replace('- Owner files: check.mjs', '- Owner files: `checks/gates/openspec.mjs`')
  const dir = makeChange(root, 'change-1', {
    delta: null,
    metadata: 'schema: bizsim\nskip_specs: true\n',
    proposalText: cleanSkip,
  })

  const shippedTargets = [
    'packages/bizsim-pack/presets/lead/preset.patch.yml',
    'packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md',
    'packages/bizsim-pack/scaffold/AGENTS.md',
    'packages/bizsim-pack/scripts/bsim/cli.mjs',
    'packages/bizsim-pack/cordis.patch.yml',
    'packages/bizsim-pack/src/client/index.ts',
    'packages/bizsim-pack/lib/client.js',
    'packages/bizsim-pack/locale/zh.json',
    'packages/bizsim-pack/package.json',
  ]
  for (const target of shippedTargets) {
    assert.equal(isShippedPackPath(target, root), true, `expected shipped surface match for ${target}`)
    assert.match(
      checkChangeShape(root, dir, { changedFiles: [target] }).join('; '),
      /skip_specs: true cannot modify shipped pack surface/,
      `expected skip_specs rejection for ${target}`,
    )
  }

  // Non-behavior pack docs and root workspace package.json remain exempt.
  assert.equal(isShippedPackPath('packages/bizsim-pack/README.md', root), false)
  assert.equal(isShippedPackPath('packages/bizsim-pack/CHANGELOG.md', root), false)
  assert.equal(isShippedPackPath('packages/bizsim-pack/LICENSE', root), false)
  assert.equal(isShippedPackPath('package.json', root), false)
  assert.deepEqual(checkChangeShape(root, dir, { changedFiles: ['packages/bizsim-pack/README.md'] }), [])

  // Directory prefixes (`src/`, `lib/`) and pack-relative Owner files shorthand are also caught.
  for (const shorthand of ['packages/bizsim-pack/lib/', 'lib/', 'packages/bizsim-pack/src/', 'src/', 'presets/lead/preset.patch.yml', 'scaffold/AGENTS.md', 'cordis.patch.yml']) {
    assert.equal(isShippedPackPath(shorthand, root), true, `expected shipped surface match for ${shorthand}`)
  }

  // Core impact reconciliation also catches omitted prompt/scaffold/CLI/patch edits.
  const applied = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace('- 影响面: `checks/gates/openspec.mjs`', '- 影响面: `docs/README.md`')
  const omitted = impactReconciliationErrors(
    applied,
    ['docs/README.md', 'packages/bizsim-pack/presets/lead/preset.patch.yml', 'packages/bizsim-pack/scaffold/AGENTS.md'],
    { root },
  )
  assert.match(omitted.join('; '), /omits modified core file `packages\/bizsim-pack\/presets\/lead\/preset\.patch\.yml`/)
  assert.match(omitted.join('; '), /omits modified core file `packages\/bizsim-pack\/scaffold\/AGENTS\.md`/)

  const narrowDeclared = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace('- 影响面: `checks/gates/openspec.mjs`', '- 影响面: `packages/bizsim-pack/presets/lead/`, `packages/bizsim-pack/scaffold/`')
  assert.deepEqual(
    impactReconciliationErrors(
      narrowDeclared,
      ['packages/bizsim-pack/presets/lead/preset.patch.yml', 'packages/bizsim-pack/scaffold/AGENTS.md'],
      { root },
    ),
    [],
  )
})

test('x-conforms-to validates targets (flat and nested), permits shipped pack bugfixes, and requires test evidence when applied', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  write(root, 'openspec/specs/run-protocol/spec.md', '## Requirements\n\n### Requirement: Session binding ownership\n\nText.\n')
  write(root, 'openspec/specs/cockpit/ui/spec.md', '## Requirements\n\n### Requirement: Sidebar case list\n\nText.\n')

  const skipProposal = proposal()
    .replace('### Modified Capabilities\n\n- `run-protocol`: one requirement.', '### Modified Capabilities\n\n- none: contract-conforming fix')
    .replace('- Owner files: check.mjs', '- Owner files: `packages/bizsim-pack/presets/lead/preset.patch.yml`')
  const appliedTasks = TASKS
    .replace('- [ ] 1.1 a test', '- [x] 1.1 a test')
    .replace('- 影响面: `checks/gates/openspec.mjs`', '- 影响面: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `tests/contracts/presets.spec.mjs`')

  // Scalar and YAML list targets pass when they resolve and test evidence is present.
  const dir = makeChange(root, 'change-1', {
    delta: null,
    proposalText: skipProposal,
    tasks: appliedTasks,
    metadata: 'schema: bizsim\nskip_specs: true\nx-conforms-to:\n  - run-protocol::Session binding ownership\n  - cockpit/ui::Sidebar case list\n',
  })
  assert.deepEqual(
    checkChangeShape(root, dir, { changedFiles: ['packages/bizsim-pack/presets/lead/preset.patch.yml', 'tests/contracts/presets.spec.mjs'] }),
    [],
  )

  // Missing capability, missing requirement, placeholder, duplicate, and missing skip_specs all fail.
  assert.match(conformsToErrors(root, 'skip_specs: true\nx-conforms-to: ghost/cap::Rule\n').join('; '), /capability does not exist/)
  assert.match(conformsToErrors(root, 'skip_specs: true\nx-conforms-to: run-protocol::No such rule\n').join('; '), /requirement not found/)
  assert.match(conformsToErrors(root, 'skip_specs: true\nx-conforms-to: <cap>::<req>\n').join('; '), /placeholder|invalid/)
  assert.match(conformsToErrors(root, 'skip_specs: true\nx-conforms-to:\n  - run-protocol::Session binding ownership\n  - run-protocol::Session binding ownership\n').join('; '), /repeats target/)
  assert.match(conformsToErrors(root, 'x-conforms-to: run-protocol::Session binding ownership\n').join('; '), /requires skip_specs: true/)

  // Quote-aware YAML parsing: `#` inside quotes, commas inside inline arrays, escaped `\"` / `''`, and fail-closed on unclosed quotes.
  const quotedHash = parseConformsTo('skip_specs: true\nx-conforms-to: "run-protocol::Fix #1" # trailing comment\n')
  assert.deepEqual(quotedHash, { declared: true, targets: ['run-protocol::Fix #1'], parseErrors: [] })

  const blockHash = parseConformsTo('skip_specs: true\nx-conforms-to:\n  - "run-protocol::Fix #1" # trailing\n  - "run-protocol::Handle \\"raw\\" mode"\n')
  assert.deepEqual(blockHash, { declared: true, targets: ['run-protocol::Fix #1', 'run-protocol::Handle "raw" mode'], parseErrors: [] })

  const inlineComma = parseConformsTo('skip_specs: true\nx-conforms-to: ["run-protocol::Archive, restore, and purge are explicit lifecycle commands", \'cockpit/ui::It\'\'s #1\']\n')
  assert.deepEqual(inlineComma, {
    declared: true,
    targets: ['run-protocol::Archive, restore, and purge are explicit lifecycle commands', "cockpit/ui::It's #1"],
    parseErrors: [],
  })

  const multilineFlow = parseConformsTo('skip_specs: true\nx-conforms-to: [\n  "run-protocol::Fix \\u00231",\n  "cockpit/ui::It\'s #1"\n]\n')
  assert.deepEqual(multilineFlow, {
    declared: true,
    targets: ['run-protocol::Fix #1', "cockpit/ui::It's #1"],
    parseErrors: [],
  })

  assert.match(parseConformsTo('skip_specs: true\nx-conforms-to: "run-protocol::Unclosed\n').parseErrors.join('; '), /invalid YAML|Missing closing|quote/i)
  assert.match(parseConformsTo('skip_specs: true\nx-conforms-to: ["run-protocol::Unclosed]\n').parseErrors.join('; '), /invalid YAML|Missing closing|quote|flow/i)
  assert.match(parseConformsTo('skip_specs: true\n"x-conforms-to": [unclosed\n').parseErrors.join('; '), /invalid YAML/i)
  assert.match(parseConformsTo("skip_specs: true\n'x-conforms-to': [unclosed\n").parseErrors.join('; '), /invalid YAML/i)

  // Applied x-conforms-to change without deterministic test evidence fails.
  const noTestTasks = appliedTasks
    .replace('- 影响面: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `tests/contracts/presets.spec.mjs`', '- 影响面: `packages/bizsim-pack/presets/lead/preset.patch.yml`')
    .replace('- 实际跑了什么: node --test', '- 实际跑了什么: manual inspection only')
  assert.match(
    conformsToErrors(root, 'skip_specs: true\nx-conforms-to: run-protocol::Session binding ownership\n', noTestTasks, {
      applied: true,
      changedFiles: ['packages/bizsim-pack/presets/lead/preset.patch.yml'],
    }).join('; '),
    /deterministic regression test evidence/,
  )
})

test('anti-pollution and capacity gates reject polluted deltas, enforce ceilings/ratchets, and avoid false positives', () => {
  // Legitimate non-run-schema version tokens must not trigger dead-schema pollution.
  const cleanFindings = specPollutionFindings([
    'Reads `sessions/<g>/<uuid>/session.v4.jsonl` (v3/v4 generations).',
    'Calls `calc.runway.v1` and emits `basis_digest_version = 1` for a v7+ run.',
  ].join('\n'), { minSchemaVersion: 7 })
  assert.deepEqual(cleanFindings, { ticketIds: [], repoPaths: [], deadSchemaVersions: [] })

  // Spaced `run_schema_version: <N>` / `= <N>` / `: v<N>` forms below minSchemaVersion must be caught.
  const spacedDead = specPollutionFindings(
    'WHEN a run has `run_schema_version: 5`, run_schema_version = 4, or `run_schema_version`: v3.',
    { minSchemaVersion: 7 },
  )
  assert.equal(spacedDead.deadSchemaVersions.length, 3, `expected 3 spaced dead schema hits, got ${JSON.stringify(spacedDead.deadSchemaVersions)}`)

  // Active delta rejects ticket IDs, repo checks/tests paths, and dead v0..v6 run clauses in ADDED/MODIFIED,
  // while allowing them in REMOVED blocks (cleanup deltas).
  const root = tempRoot()
  write(root, 'openspec/changes/ch1/specs/cockpit/ui/spec.md', [
    '## ADDED Requirements',
    '',
    '### Requirement: Polluted rule',
    'Fixed in BUG-321 via `checks/gates/document-only.mjs` for a v5+ run.',
    '',
    '## REMOVED Requirements',
    '',
    '### Requirement: Old rule from BUG-100',
    'Reason: drops v2+ run check in `tests/lib/old.spec.mjs`.',
  ].join('\n'))
  const deltaErrs = deltaPollutionErrors(path.join(root, 'openspec/changes/ch1/specs'), { minSchemaVersion: 7 }).join('; ')
  assert.match(deltaErrs, /BUG-321/)
  assert.match(deltaErrs, /checks\/gates\/document-only\.mjs/)
  assert.match(deltaErrs, /v5\+ run/)
  assert.doesNotMatch(deltaErrs, /BUG-100|v2\+ run|tests\/lib\/old\.spec\.mjs/)

  // Main spec health enforces default ceiling (<=25 reqs, <=500 non-empty lines, 0 pollution) and ratchet.
  const reqBlock = (i: number): string => `### Requirement: R${i}\n\nSHALL hold.\n`
  write(root, 'openspec/specs/cockpit/ui/spec.md', Array.from({ length: 26 }, (_, i) => reqBlock(i)).join('\n'))
  const overCap = mainSpecHealthErrors(root, { ratchet: {}, minSchemaVersion: 7 }).join('; ')
  assert.match(overCap, /cockpit\/ui\/spec\.md has 26 requirements \(ceiling 25\)/)

  // Ratchet allows exact baseline (26) and rejects growth to 27.
  assert.deepEqual(mainSpecHealthErrors(root, { ratchet: { 'cockpit/ui': { reqs: 26 } }, minSchemaVersion: 7 }), [])
  write(root, 'openspec/specs/cockpit/ui/spec.md', Array.from({ length: 27 }, (_, i) => reqBlock(i)).join('\n'))
  assert.match(
    mainSpecHealthErrors(root, { ratchet: { 'cockpit/ui': { reqs: 26 } }, minSchemaVersion: 7 }).join('; '),
    /27 requirements \(ceiling 26\)/,
  )
})

test('nested domain/capability paths work across checkChangeShape, removedRequirementErrors, and seamProofErrors', () => {
  const root = tempRoot()
  makeCard(root, 'card-1')
  const nestedProposal = proposal().replace('- `run-protocol`: one requirement.', '- `cockpit/ui`: one requirement.')
  const dir = makeChange(root, 'change-1', { delta: null, proposalText: nestedProposal })
  write(root, 'openspec/changes/change-1/specs/cockpit/ui/spec.md', '## ADDED Requirements\n\n### Requirement: Nested rule\n\nText.\n\n#### Scenario: s\n\n- **WHEN** a\n- **THEN** b\n')
  assert.deepEqual(checkChangeShape(root, dir), [])

  // removedRequirementErrors catches nested leftovers and skips retired/moved flat specs cleanly.
  write(root, 'openspec/changes/archive/2026-11-30-retire/specs/old-flat/spec.md', '## REMOVED Requirements\n\n### Requirement: Retired\n')
  write(root, 'openspec/changes/archive/2026-11-30-nested/specs/cockpit/ui/spec.md', '## REMOVED Requirements\n\n### Requirement: Stale nested\n')
  write(root, 'openspec/specs/cockpit/ui/spec.md', '### Requirement: Stale nested\n')
  const removed = removedRequirementErrors(root)
  assert.equal(removed.length, 1)
  assert.match(removed[0] ?? '', /cockpit\/ui\/spec\.md/)

  // seamProofErrors covers nested run/gates rows too.
  write(root, 'docs/reference/spec-trace.md', '| Capability | Requirement | Proof |\n|---|---|---|\n| run/gates | Grammar | `tests/lib/method/document.spec.mjs` :: grammar |\n')
  assert.match(seamProofErrors(root).join('; '), /run\/gates :: Grammar.*internal helper suite/)
})

test('new-change CLI --conforms-to rejects unknown targets fail-closed before creating any directory', () => {
  const repo = path.resolve(fileURLToPath(new URL('../../..', import.meta.url)))
  assert.throws(
    () => execFileSync('node', [
      path.join(repo, 'tools/openspec/new-change.ts'),
      'tmp-nonexistent-conforms-check',
      '--no-issue',
      '--conforms-to',
      'ghost/cap::Missing requirement',
    ], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }),
    (error: unknown) => {
      assert.ok(typeof error === 'object' && error !== null && 'status' in error && 'stderr' in error)
      assert.equal(error.status, 2)
      assert.match(String(error.stderr), /invalid --conforms-to.*capability does not exist/)
      return true
    },
  )
  assert.equal(fs.existsSync(path.join(repo, 'openspec/changes/tmp-nonexistent-conforms-check')), false)
})
