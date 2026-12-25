import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { charterDetectorProblems, charterDetectorRows } from '../../../checks/gates/charter-detectors.ts'
import { complexityProblems } from '../../../checks/gates/complexity.ts'
import { checkChangeShape } from '../../../checks/gates/openspec.ts'
import { exemptionLockErrors } from '../../../checks/quality/coverage-gate.ts'
import { tempRoot, write } from '../../helpers/paths.ts'

function chartered(charter: string): string {
  const root = tempRoot()
  write(root, 'CHARTER.md', charter)
  write(root, 'package.json', JSON.stringify({ scripts: { verify: 'true' } }))
  write(root, 'tests/demo.spec.ts', '// a test\n')
  write(root, 'checks/gates/demo.ts', '// a gate\n')
  return root
}

function rows() {
  return [{ key: 'a.ts::f', file: 'a.ts', name: 'f', line: 1, complexity: 5 }]
}

test('exemptionLockErrors names non-string owner or expiry instead of throwing a TypeError', () => {
  const badOwner = exemptionLockErrors('x', { owner: 42, expires: '2027-03-31' }, { now: '2026-12-23' })
  assert.ok(badOwner.some(error => /owner/.test(error) && /human:<name>/.test(error)), badOwner.join('; '))
  const badExpires = exemptionLockErrors('x', { owner: 'human:bowhead', expires: ['2027-03-31'] }, { now: '2026-12-23' })
  assert.ok(badExpires.some(error => /expires/.test(error) && /YYYY-MM-DD/.test(error)), badExpires.join('; '))
})

test('a level-3 numbered invariant and accumulated detector lines keep their own rows', () => {
  const root = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Detector:** the reviewer looks at it.\n\n### 2. Two\n\n- **Invariant:** y.\n- **Detector:** `pnpm verify`.\n')
  const parsed = charterDetectorRows(root)
  assert.equal(parsed.length, 2)
  assert.equal(parsed[0]?.enforced, false)
  assert.equal(parsed[1]?.enforced, true)
  assert.match(charterDetectorProblems(root).join('\n'), /§1 \(One\)/)

  const twoLines = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Detector:** `pnpm verify`.\n- **Detector:** prose only.\n')
  assert.equal(charterDetectorRows(twoLines)[0]?.enforced, true)
})

test('an explicit 无 declaration wins over backticked words in its reason', () => {
  const root = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Detector:** 无（the `pnpm verify` gate does not cover this）.\n')
  const row = charterDetectorRows(root)[0]
  assert.equal(row?.enforced, false)
  assert.equal(row?.declaresNone, true)
  assert.equal(row?.refs.length, 0)
  assert.deepEqual(charterDetectorProblems(root), [])
})

test('a combined Owner / Detector line does not treat its Owner doc link as a detector', () => {
  const root = chartered('# CHARTER\n\n## 1. One\n\n- **Invariant:** x.\n- **Owner / Detector:** [spec-trace](docs/reference/spec-trace.md) + `checks/gates/demo.ts` (seamProofErrors).\n')
  write(root, 'docs/reference/spec-trace.md', '# spec trace\n')
  const row = charterDetectorRows(root)[0]
  assert.equal(row?.enforced, true)
  assert.deepEqual(charterDetectorProblems(root), [])
})

test('exemption owners reject placeholders, teams and roles but accept a named human', () => {
  for (const owner of ['human: TBD', 'human: <name>', 'human: team:platform', 'human: agent']) {
    const errors = exemptionLockErrors('x', { owner, expires: '2027-03-31' }, { now: '2026-12-23' })
    assert.ok(errors.some(error => /must be human:<name>/.test(error)), owner)
  }
  assert.deepEqual(exemptionLockErrors('x', { owner: 'human:bowhead', expires: '2027-03-31' }, { now: '2026-12-23' }), [])
})

test('complexityProblems requires a reason on allowlist entries', () => {
  const missingReason = complexityProblems(rows(), {
    max: 3,
    allow: { 'a.ts::f': { limit: 5, owner: 'human:bowhead', approver: 'human:bowhead', expires: '2027-03-31' } },
  }, { now: '2026-12-23' })
  assert.ok(missingReason.some(error => /needs a reason/.test(error)), missingReason.join('; '))
  assert.deepEqual(complexityProblems(rows(), {
    max: 3,
    allow: {
      'a.ts::f': { limit: 5, reason: 'kept debt', owner: 'human:bowhead', approver: 'human:bowhead', expires: '2027-03-31' },
    },
  }, { now: '2026-12-23' }), [])
})

test('the default expiry clock follows the local calendar day, not UTC', () => {
  const previous = process.env.TZ
  process.env.TZ = 'Asia/Shanghai'
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2026-12-24T20:19:00.000Z'))
    const errors = exemptionLockErrors('x', { owner: 'human:bowhead', expires: '2026-12-24' })
    assert.ok(errors.some(error => /expired on 2026-12-24/.test(error)), errors.join('; '))
  } finally {
    vi.useRealTimers()
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})

// A complete rev-4 change that checkChangeShape accepts; only 删除项 varies.
const TRIGGERS = '# Triggers\n\n| id | decision deferred | observable trigger | re-open action | status |\n|---|---|---|---|---|\n| T-001 | Split Finance | Finance needs a calculator | create issue | active |\n'
const DELIVERY_HEAD = ['# Tasks', '', '- [ ] 1.1 test', '', '## Delivery Record', '',
  '- 外部行为: none', '- 影响面: `checks/gates/openspec.mjs`', '- 验收面: L0',
  '- 证据等级: deterministic test', '- 失败类: rule drift', '- 选层理由: unit', '- 台阶: n/a',
  '- 实际跑了什么: test', '- 证据坐标: test', '- 先红检查: test', '- 未执行的检查: none', ''].join('\n')
const DELIVERY_TAIL = '\n## Deviation Register\n\n- none: ok\n'

function makeRev4Root(tasks: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r8-rev4-'))
  write(root, 'openspec/triggers.md', TRIGGERS)
  write(root, 'openspec/rejected/README.md', '# Rejected\n\n## Four-quadrant\nopenspec/specs/ openspec/triggers.md openspec/policies/\n\n## Admission\nok\n\n## Reopen\nok\n')
  write(root, 'openspec/rejected/cockpit.md', '# Rejected: cockpit\n\n## Scope\n\nCockpit rejected routes.\n\n## Active\n\n### <a id="r-001"></a>R-001 — No overlay\n- **Seam**: `ui`\n- **Rejected**: overlay\n- **Why**: duplicates\n- **Instead**: additive slot\n- **Reopen when**: `T-001`\n- **Origin**: `2026-12-04-x`\n\n## Superseded\n\n- none\n')
  write(root, '_backlog/issues/card-1.md', ['---', 'status: 待落地', 'opened: 2026-12-04', 'type: Task', '---', '', '# Issue: Card 1', '## 问题与期望结果\nReal problem.\n## 方案与取舍\nChecked R-001.\n## 验收标准\n- AC1: works\n## Change map\n- change_count: 1\n- changes: rev4-change\n- why_this_many: one\n- not_split_because: one\n- landing_order: 1/1\n'].join('\n'))
  const dir = path.join(root, 'openspec/changes/rev4-change')
  write(root, 'openspec/changes/rev4-change/.openspec.yaml', 'schema: bizsim\nskip_specs: true\nx-schema-rev: 4\n')
  write(root, 'openspec/changes/rev4-change/proposal.md', ['# Proposal: rev4-change', '## Why\nFix.\n## 可观察断言\n- 入口: cli\n- 看到: pass\n- 反例: fail\n## What Changes\n- fix\n- 明确不做：other\n## Capabilities\n### New Capabilities\n- none: tooling\n### Modified Capabilities\n- none: tooling\n## Impact\n- Owner files: checks/gates/openspec.mjs\n- Compatibility: full\n- Acceptance: tests\n## Decomposition\n- source_issue: `card-1`\n- change_count: 1\n- this_change: none\n- carried_issues: none\n- why_this_many: one\n- not_split_because: one\n- landing_order: 1/1\n## Change Focus\n- primary owner: checks\n- seam: gate\n- bounded question: q\n- adjacent contracts: none: self\n- evidence seam: test\n- not in scope: other\n- triggered policies: none: fixture\n## Approval\n- none: not a protected surface\n## Routing\n- class: contract\n- single home: checks\n- discovery entry: cli\n- earliest capture layer: unit\n'].join('\n'))
  write(root, 'openspec/changes/rev4-change/design.md', '# Design\n\n## Context\n\n- Checked rejected: none: no route\n\n## Goals / Non-Goals\n\nGoal.\n\n## Decisions\n\nD.\n\n## Alternatives\n\n- A: lost\n- Promote to openspec/rejected/: no (not a rejected route)\n\n## Risks / Trade-offs\n\nR.\n')
  write(root, 'openspec/changes/rev4-change/tasks.md', tasks)
  return dir
}

test('the 删除项 gate rejects dashes, TODO, bare none, fenced examples and borrowed continuation lines', () => {
  const variants = [
    `${DELIVERY_HEAD}- 删除项: —\n${DELIVERY_TAIL}`,
    `${DELIVERY_HEAD}- 删除项: TODO\n${DELIVERY_TAIL}`,
    `${DELIVERY_HEAD}- 删除项: none\n${DELIVERY_TAIL}`,
    `${DELIVERY_HEAD}\`\`\`\n- 删除项: deleted a rule\n\`\`\`\n${DELIVERY_TAIL}`,
    `${DELIVERY_HEAD}- 删除项:\n  - 影响面: \`x.ts\`\n${DELIVERY_TAIL}`,
  ]
  for (const tasks of variants) {
    const dir = makeRev4Root(tasks)
    assert.ok(checkChangeShape(path.dirname(path.dirname(path.dirname(dir))), dir).length > 0, 'placeholder 删除项 must be red')
  }
  const good = makeRev4Root(`${DELIVERY_HEAD}- 删除项: deleted the old rule\n${DELIVERY_TAIL}`)
  assert.deepEqual(checkChangeShape(path.dirname(path.dirname(path.dirname(good))), good), [])
})
