import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { extractChangeDirFacts, readCard, reviewErrors, section } from '../../../tools/backlog/card.ts'
import { carriedCards, closeout, formatSkippedCarriedNotice } from '../../../tools/openspec/archive-change.ts'
import {
  applyCloseout,
  closeoutHistoryPath,
  formatStatusOutput,
  inspectCloseout,
  reviewBindingErrors,
  reviewBindingPath,
  renderReviewPacket,
  syncDeliveryRecord,
  writeReviewBinding,
} from '../../../tools/openspec/closeout.ts'
import { recordCommandReceipt } from '../../../tools/dev/closeout-receipt.ts'

function git(cwd: string, args: readonly string[]): void {
  const result = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`)
}

function write(root: string, rel: string, content: string): void {
  const full = path.join(root, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, content, 'utf8')
}

function makeRepoFixture({ seam = 'tooling', owner = 'tools/dev/sample.ts', carried = 'none' }: {
  seam?: string
  owner?: string
  carried?: string
} = {}): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-closeout-orch-'))
  git(root, ['init'])
  write(root, '.gitignore', 'runtime/\n')
  write(root, '_backlog/issues/issue-main.md', [
    '---',
    'status: 待落地',
    'opened: 2026-12-22',
    'type: Task',
    '---',
    '# Issue: Main',
    '## 验收标准',
    '- AC1: tools/dev/sample.ts works',
    '## Change map',
    '- change_count: 1',
    '- changes: chg-one',
    '- carried_by: none',
    '',
  ].join('\n'))
  git(root, ['add', '.'])
  git(root, ['commit', '-m', 'base'])
  write(root, 'tools/dev/sample.ts', 'export const ok = true\n')
  write(root, 'openspec/changes/chg-one/.openspec.yaml', 'schema: bizsim\ncreated: 2026-12-22\nskip_specs: true\nx-schema-rev: 4\n')
  write(root, 'openspec/changes/chg-one/proposal.md', [
    '# Proposal: chg-one',
    '## Why',
    'Tooling cleanup.',
    '## 可观察断言',
    '- 入口: cli',
    '- 看到: ok',
    '- 反例: fail',
    '## What Changes',
    '- update tool',
    '- 明确不做：product code',
    '## Capabilities',
    '### New Capabilities',
    '- none: tooling',
    '### Modified Capabilities',
    '- none: tooling',
    '## Impact',
    `- Owner files: \`${owner}\``,
    '- Compatibility: full',
    '- Acceptance: tests',
    '## Decomposition',
    '- source_issue: `issue-main`',
    '- change_count: 1',
    '- this_change: `chg-one`',
    `- carried_issues: ${carried}`,
    '- why_this_many: one',
    '- not_split_because: one',
    '- landing_order: 1/1',
    '## Change Focus',
    `- primary owner: \`${owner}\``,
    `- seam: ${seam}`,
    '- bounded question: q',
    '- adjacent contracts: none: self',
    '- evidence seam: test',
    '- not in scope: other',
    '- triggered policies: none: fixture',
    '## Approval',
    '- none: not a protected surface',
    '## Routing',
    '- class: contract',
    `- single home: \`${owner}\``,
    '- discovery entry: cli',
    '- earliest capture layer: test',
    '',
  ].join('\n'))
  write(root, 'openspec/changes/chg-one/design.md', [
    '# Design',
    '## Context',
    '- Checked rejected: none: fixture',
    '## Guard Decision Table',
    '| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |',
    '|---|---|---|---|---|---|---|',
    '| g | a | b | c | d | e | f |',
    '## Alternatives',
    '- Promote to openspec/rejected/: no (fixture)',
    '',
  ].join('\n'))
  write(root, 'openspec/changes/chg-one/tasks.md', [
    '# Tasks',
    '- [x] 1.1 done',
    '## Delivery Record',
    '- 外部行为: keep behavior',
    '- 影响面: pending',
    '- 验收面: L0',
    '- 证据等级: deterministic test',
    '- 失败类: tooling drift',
    '- 选层理由: direct unit seam',
    '- 台阶: n/a',
    '- 实际跑了什么: pending',
    '- 证据坐标: `tests/checks/dev/sample.test.ts`',
    '- 先红检查: proved red',
    '- 未执行的检查: pending',
    '- 归属文件: pending',
    '## Deviation Register',
    '- none: clean',
    '',
  ].join('\n'))
  git(root, ['add', '.'])
  git(root, ['commit', '-m', 'init'])
  return root
}

test('seam: tooling/docs allow review: skipped on non-guarded paths, while CHARTER.md or checks/gates/ still require independent review', () => {
  const toolingRoot = makeRepoFixture({ seam: 'tooling', owner: 'tools/dev/sample.ts' })
  const docsRoot = makeRepoFixture({ seam: 'docs', owner: 'docs/guide.md' })
  const charterRoot = makeRepoFixture({ seam: 'tooling', owner: 'CHARTER.md' })
  const gateRoot = makeRepoFixture({ seam: 'tooling', owner: 'checks/gates/openspec.ts' })
  try {
    const toolingFacts = extractChangeDirFacts(toolingRoot, path.join(toolingRoot, 'openspec/changes/chg-one'))
    assert.equal(toolingFacts.seam, 'tooling')
    assert.equal(toolingFacts.independentReviewRequired, false)

    const docsFacts = extractChangeDirFacts(docsRoot, path.join(docsRoot, 'openspec/changes/chg-one'))
    assert.equal(docsFacts.seam, 'docs')
    assert.equal(docsFacts.independentReviewRequired, false)

    const charterFacts = extractChangeDirFacts(charterRoot, path.join(charterRoot, 'openspec/changes/chg-one'))
    assert.equal(charterFacts.independentReviewRequired, true)

    const gateFacts = extractChangeDirFacts(gateRoot, path.join(gateRoot, 'openspec/changes/chg-one'))
    assert.equal(gateFacts.independentReviewRequired, true)

    const toolingCard = readCard(toolingRoot, 'issue-main')
    const docsCard = readCard(docsRoot, 'issue-main')
    const charterCard = readCard(charterRoot, 'issue-main')
    const gateCard = readCard(gateRoot, 'issue-main')
    assert.ok(toolingCard && docsCard && charterCard && gateCard)
    assert.deepEqual(
      reviewErrors(toolingRoot, toolingCard, {
        review: 'skipped',
        reviewed: '2026-12-22',
        review_note: 'AC1: tools/dev/sample.ts',
      }),
      [],
    )
    assert.deepEqual(
      reviewErrors(docsRoot, docsCard, {
        review: 'skipped',
        reviewed: '2026-12-22',
        review_note: 'AC1: docs/guide.md',
      }),
      [],
    )
    for (const [label, r, card] of [
      ['CHARTER.md', charterRoot, charterCard],
      ['checks/gates/openspec.ts', gateRoot, gateCard],
    ] as const) {
      assert.match(
        reviewErrors(r, card, {
          review: 'skipped',
          reviewed: '2026-12-22',
          review_note: `AC1: ${label}`,
        }).join('; '),
        /independent review|subagent|human/i,
        `${label} must still require independent review`,
      )
    }
  } finally {
    fs.rmSync(toolingRoot, { recursive: true, force: true })
    fs.rmSync(docsRoot, { recursive: true, force: true })
    fs.rmSync(charterRoot, { recursive: true, force: true })
    fs.rmSync(gateRoot, { recursive: true, force: true })
  }
})

test('carriedCards enforces ownership and strict per-card prove-red mutation evidence (R-050)', () => {
  const root = makeRepoFixture({ carried: '`BUG-101`, `BUG-102`, `BUG-103`, `BUG-104`, `issue-main.md`' })
  try {
    // Every carried card is a landed bug, so each must name a registered class
    // and answer the recurrence questions (tools/backlog/defect-class.ts).
    write(root, 'probes/analyze/defect-families.json', JSON.stringify({
      schema: 1,
      families: {
        'shell-guard-parsegap': { label: 'shell guard parsegap', owner: 'src/lib/shell.ts', asset: 'tests/hitl/bash-differential.e2e.ts', status: 'seeded' },
      },
      bugs: {},
    }))
    const grouping = [
      '## 修复编组',
      '- 编组: solo',
      '- 类别: shell-guard-parsegap',
      '- 第几轮: 1',
      '- 升格: none',
      '',
    ].join('\n')
    write(root, 'tests/checks/dev/sample.test.ts', "test('works', () => {})\n")
    write(root, 'tests/hitl/bash-differential.e2e.ts', '// class asset\n')
    write(root, '_backlog/bugs/BUG-101.md', [
      '---',
      'status: 已落修',
      'opened: 2026-12-22',
      'severity: P1',
      'source: test',
      'fix: chg-one',
      'family: shell-guard-parsegap',
      '---',
      '# BUG-101: with proof',
      grouping,
      '## 修好判据',
      '- 永久回归: `tests/checks/dev/sample.test.ts` :: works',
      '## 红绿证据',
      '- 先红: `vitest run` -> FAIL',
      '- 后绿: `vitest run` -> PASS',
      '- 变异: `pnpm backlog:prove-red BUG-101` -> RED then GREEN',
      '```diff',
      '--- a/tools/dev/sample.ts',
      '+++ b/tools/dev/sample.ts',
      '@@ -1 +1 @@',
      '-export const ok = true',
      '+export const ok = false',
      '```',
      '## 修复关联',
      '- `tests/checks/dev/sample.test.ts`, `tools/dev/sample.ts`',
      '',
    ].join('\n'))
    write(root, '_backlog/bugs/BUG-102.md', [
      '---',
      'status: 已落修',
      'opened: 2026-12-22',
      'severity: P1',
      'source: test',
      'fix: chg-one',
      'family: shell-guard-parsegap',
      '---',
      '# BUG-102: pending mutation with RED/GREEN in other lines',
      grouping,
      '## 红绿证据',
      '- 先红: RED',
      '- 后绿: GREEN',
      '- 变异: `pnpm backlog:prove-red BUG-102` -> pending',
      '## 修复关联',
      '- `tests/checks/dev/sample.test.ts`, `tools/dev/sample.ts`',
      '',
    ].join('\n'))
    write(root, '_backlog/bugs/BUG-103.md', [
      '---',
      'status: 已落修',
      'opened: 2026-12-22',
      'severity: P1',
      'source: test',
      'fix: other-change',
      'family: shell-guard-parsegap',
      '---',
      '# BUG-103: owned by another change',
      grouping,
      '## 红绿证据',
      '- 变异: `pnpm backlog:prove-red BUG-103` -> RED then GREEN',
      '',
    ].join('\n'))
    write(root, '_backlog/bugs/BUG-104.md', [
      '---',
      'status: 已落修',
      'opened: 2026-12-22',
      'severity: P1',
      'source: test',
      'fix: chg-one',
      'family: shell-guard-parsegap',
      '---',
      '# BUG-104: template placeholder in mutation line',
      grouping,
      '## 红绿证据',
      '- 变异: `pnpm backlog:prove-red <card-id>` -> RED then GREEN',
      '',
    ].join('\n'))
    const found = carriedCards(root, 'chg-one', 'issue-main.md').map(c => c.id)
    assert.deepEqual(found.sort(), ['BUG-101', 'BUG-102', 'BUG-104'])
    const tasksFile = path.join(root, 'openspec/changes/chg-one/tasks.md')
    fs.writeFileSync(
      tasksFile,
      fs.readFileSync(tasksFile, 'utf8')
        .replace('- 影响面: pending', '- 影响面: `tools/dev/sample.ts`')
        .replace('- 归属文件: pending', '- 归属文件: `tools/dev/sample.ts`'),
      'utf8',
    )

    const res = closeout(root, {
      id: 'chg-one',
      skipSpecs: true,
      issue: 'issue-main',
      close: true,
      review: 'skipped',
      note: 'AC1: tools/dev/sample.ts verified',
      changedFiles: ['tools/dev/sample.ts'],
      gateFn: () => ({ ok: true, errors: [] }),
      structureFn: () => ({ ok: true, errors: [] }),
      indexFn: () => {},
      archiveFn: (r, id) => {
        fs.mkdirSync(path.join(r, 'openspec/changes/archive'), { recursive: true })
        fs.renameSync(path.join(r, 'openspec/changes', id), path.join(r, 'openspec/changes/archive', `2026-12-22-${id}`))
      },
    })
    assert.deepEqual(res.closedCarried, ['BUG-101'])
    assert.deepEqual(res.skippedCarried?.sort(), ['BUG-102', 'BUG-104'])
    assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/bugs/BUG-101.md')), true)
    const archivedBug = fs.readFileSync(path.join(root, '_backlog/_archive/bugs/BUG-101.md'), 'utf8')
    assert.match(archivedBug, /backlog:prove-red BUG-101.*RED.*GREEN/)
    assert.equal(fs.existsSync(path.join(root, '_backlog/bugs/BUG-102.md')), true, 'pending mutation line must never close even if RED/GREEN appear elsewhere')
    assert.equal(fs.existsSync(path.join(root, '_backlog/bugs/BUG-103.md')), true, 'bug owned by another change must never close')
    assert.equal(fs.existsSync(path.join(root, '_backlog/bugs/BUG-104.md')), true, 'placeholder mutation line must never close')
    const skippedNotice = formatSkippedCarriedNotice(res.skippedCarried)
    assert.ok(skippedNotice, 'non-empty skippedCarried must be named as not closed')
    assert.match(skippedNotice, /skippedCarried/)
    assert.match(skippedNotice, /not closed/)
    assert.match(skippedNotice, /BUG-102/)
    assert.match(skippedNotice, /BUG-104/)
    assert.doesNotMatch(skippedNotice, /BUG-101/)
    const skipped102 = fs.readFileSync(path.join(root, '_backlog/bugs/BUG-102.md'), 'utf8')
    assert.doesNotMatch(skipped102, /AC1: tools\/dev\/sample\.ts verified/, 'skipped carried cards must not inherit the primary note')
    assert.equal(formatSkippedCarriedNotice([]), null)
    assert.equal(formatSkippedCarriedNotice(undefined), null)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('closeout CLI helpers support --status, --sync-record preservation, --review-packet, and --apply telemetry', () => {
  const root = makeRepoFixture()
  const cleanEnv = { ...process.env }
  delete cleanEnv.CI
  try {
    write(root, 'tools/dev/sample.ts', 'export const ok = 2\n')
    assert.equal(recordCommandReceipt(root, 'verify:fast', { env: cleanEnv }), true)

    const info = inspectCloseout(root, 'chg-one', { base: null, env: cleanEnv })
    assert.equal(info.plan.profile, 'checks')
    assert.match(formatStatusOutput(info), /verify:fast=HIT/)

    const packetBefore = renderReviewPacket(root, 'chg-one', { base: null, env: cleanEnv })
    assert.match(packetBefore, /# Review Packet: chg-one/)
    assert.match(packetBefore, /## Guard Decision Table/)
    assert.match(packetBefore, /`verify:fast`: HIT/)
    assert.match(packetBefore, /## Dual-Axis Fresh-Context Review/)
    assert.match(packetBefore, /### Axis 1 — Spec & Behavioral Truth \(`<= 400 words`\)/)
    assert.match(packetBefore, /### Axis 2 — Engineering Standards & Code Smells \(`<= 400 words`\)/)
    assert.match(packetBefore, /non-vacuous falsifiers/)
    assert.match(packetBefore, /dsh-prose-standard.*dsh-trim-cot-leakage/)

    const synced = syncDeliveryRecord(root, 'chg-one', { base: null, env: cleanEnv })
    assert.equal(synced.updated, true)
    const tasksAfter = fs.readFileSync(path.join(root, 'openspec/changes/chg-one/tasks.md'), 'utf8')
    assert.match(tasksAfter, /- 影响面: `tools\/dev\/sample\.ts`/)
    assert.match(tasksAfter, /- 归属文件: `tools\/dev\/sample\.ts`/)
    assert.match(tasksAfter, /- 实际跑了什么: `pnpm verify:fast` \(receipt HIT\)/)
    assert.match(tasksAfter, /- 未执行的检查: `test:checks`/)
    // Judgment fields stay untouched.
    assert.match(tasksAfter, /- 外部行为: keep behavior/)
    assert.match(tasksAfter, /- 失败类: tooling drift/)
    assert.match(tasksAfter, /- 选层理由: direct unit seam/)
    assert.match(tasksAfter, /- 证据坐标: `tests\/checks\/dev\/sample\.test\.ts`/)
    assert.match(tasksAfter, /- 先红检查: proved red/)

    // Editing tasks.md shifted docsDigest honestly, so re-record verify:fast for the apply step.
    assert.equal(recordCommandReceipt(root, 'verify:fast', { env: cleanEnv }), true)

    // Dry-run emits no history file and does not mutate tasks/archive.
    const dry = applyCloseout(root, {
      changeId: 'chg-one',
      issue: 'issue-main',
      review: 'skipped',
      note: 'AC1: tools/dev/sample.ts',
      skipSpecs: true,
      dryRun: true,
      base: null,
      env: cleanEnv,
    })
    assert.equal(dry.dryRun, true)
    assert.equal(fs.existsSync(closeoutHistoryPath(root)), false)

    // Real fixture apply runs stubbed plan, closes card, and writes history.jsonl.
    const applied = applyCloseout(root, {
      changeId: 'chg-one',
      issue: 'issue-main',
      review: 'skipped',
      note: 'AC1: tools/dev/sample.ts',
      skipSpecs: true,
      base: null,
      env: cleanEnv,
      runPlanFn: (plan, opts) => {
        const callbacks = typeof opts === 'string' || opts === undefined ? {} : opts
        for (const cmd of plan.commands) {
          if (callbacks.skipCommand?.(cmd)) callbacks.onCommandSkipped?.(cmd)
          else callbacks.onCommandPassed?.(cmd)
        }
        return 0
      },
      docMapsFn: () => true,
      closeoutFn: () => ({ id: 'chg-one', issue: 'issue-main', closed: true }),
      postCheckFn: () => ({ ok: true, errors: [] }),
    })
    assert.equal(applied.ok, true)
    assert.equal(applied.row.receiptHits, 1)
    assert.equal(applied.row.receiptMisses, 1)
    assert.equal(applied.row.commandsRun, 1)
    const rows = fs.readFileSync(closeoutHistoryPath(root), 'utf8').trim().split('\n').map(l => JSON.parse(l) as { changeId: string; ok: boolean })
    assert.equal(rows.length, 1)
    assert.equal(rows[0]?.changeId, 'chg-one')
    assert.equal(rows[0]?.ok, true)

    // Foreign untracked file is excluded under committed scope (--isolated).
    write(root, 'packages/bizsim-pack/src/foreign.ts', 'export const foreign = true\n')
    const committedInfo = inspectCloseout(root, 'chg-one', { base: null, scope: 'committed', env: cleanEnv })
    assert.equal(committedInfo.changedFiles?.includes('packages/bizsim-pack/src/foreign.ts'), false)
    assert.equal(committedInfo.plan.profile, 'checks')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }

  // Non-git directory fails safe to `full` profile (never `empty`).
  const nonGit = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-closeout-nogit-'))
  try {
    write(nonGit, 'openspec/changes/chg-one/proposal.md', '# Proposal\n')
    write(nonGit, 'openspec/changes/chg-one/tasks.md', '# Tasks\n## Delivery Record\n- 影响面: `tools/dev/sample.ts`\n- 归属文件: `tools/dev/sample.ts`\n')
    const noGitInfo = inspectCloseout(nonGit, 'chg-one', { base: null, env: cleanEnv })
    assert.equal(noGitInfo.changedFiles, null)
    assert.equal(noGitInfo.plan.profile, 'full')
    const noGitSync = syncDeliveryRecord(nonGit, 'chg-one', { base: null, env: cleanEnv })
    assert.match(
      fs.readFileSync(path.join(nonGit, 'openspec/changes/chg-one/tasks.md'), 'utf8'),
      /- 影响面: `tools\/dev\/sample\.ts`/,
      'git failure must not overwrite 影响面 with none',
    )
    assert.deepEqual(noGitSync.touched, [])
  } finally {
    fs.rmSync(nonGit, { recursive: true, force: true })
  }
})

test('review binding expires when code changes after the packet; legacy and isolated paths stay valid', () => {
  const root = makeRepoFixture()
  const cleanEnv = { ...process.env }
  delete cleanEnv.CI
  try {
    assert.deepEqual(reviewBindingErrors(root, 'chg-one'), [], 'no record on an old change is grandfathered')
    assert.equal(writeReviewBinding(root, 'chg-one'), reviewBindingPath(root, 'chg-one'))
    assert.deepEqual(reviewBindingErrors(root, 'chg-one'), [])

    write(root, 'tools/dev/sample.ts', 'export const ok = 3\n')
    const expired = reviewBindingErrors(root, 'chg-one').join('; ')
    assert.match(expired, /review expired/)
    assert.match(expired, /review-packet chg-one/)
    const applyOnce = (extra: Record<string, unknown> = {}) => applyCloseout(root, {
      changeId: 'chg-one',
      issue: 'issue-main',
      review: 'skipped',
      note: 'AC1: tools/dev/sample.ts',
      skipSpecs: true,
      base: null,
      env: cleanEnv,
      dryRun: true,
      ...extra,
    })
    assert.throws(() => applyOnce(), /review expired/)
    // Review binding is not a verification cache: --no-cache and CI do not bypass it.
    assert.throws(() => applyOnce({ noCache: true }), /review expired/)
    assert.throws(() => applyOnce({ env: { ...cleanEnv, CI: 'true' } }), /review expired/)

    // Re-running the review packet refreshes the binding to the new code.
    writeReviewBinding(root, 'chg-one')
    assert.deepEqual(reviewBindingErrors(root, 'chg-one'), [])

    // A grandfathered (old-change) record without a digest is accepted even after code moves.
    fs.writeFileSync(reviewBindingPath(root, 'chg-one'), JSON.stringify({
      version: 1,
      changeId: 'chg-one',
      codeDigest: null,
      committedCodeDigest: null,
      recordedAt: '',
    }))
    write(root, 'tools/dev/sample.ts', 'export const ok = 4\n')
    assert.deepEqual(reviewBindingErrors(root, 'chg-one'), [])

    // --isolated compares the committed-scope digest, so a foreign untracked file does not expire it.
    writeReviewBinding(root, 'chg-one')
    write(root, 'packages/bizsim-pack/src/foreign.ts', 'export const foreign = true\n')
    assert.ok(reviewBindingErrors(root, 'chg-one').length > 0)
    assert.deepEqual(reviewBindingErrors(root, 'chg-one', { isolated: true }), [])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('a change created on/after the cutoff must have a review binding; an uncomputable digest fails closed', () => {
  const root = makeRepoFixture()
  try {
    const metaFile = path.join(root, 'openspec/changes/chg-one/.openspec.yaml')
    fs.writeFileSync(metaFile, fs.readFileSync(metaFile, 'utf8').replace('created: 2026-12-22', 'created: 2026-12-27'))
    assert.match(reviewBindingErrors(root, 'chg-one').join('; '), /missing review binding/)
    assert.match(reviewBindingErrors(root, 'chg-one').join('; '), /review-packet chg-one/)
    assert.throws(() => applyCloseout(root, {
      changeId: 'chg-one',
      issue: 'issue-main',
      review: 'skipped',
      note: 'AC1: tools/dev/sample.ts',
      skipSpecs: true,
      base: null,
      dryRun: true,
    }), /missing review binding/)

    writeReviewBinding(root, 'chg-one')
    assert.deepEqual(reviewBindingErrors(root, 'chg-one'), [])

    // A new change's binding without a digest is not grandfathered.
    fs.writeFileSync(reviewBindingPath(root, 'chg-one'), JSON.stringify({
      version: 1,
      changeId: 'chg-one',
      codeDigest: null,
      committedCodeDigest: null,
      recordedAt: '',
    }))
    assert.match(reviewBindingErrors(root, 'chg-one').join('; '), /records no codeDigest/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }

  // A record that exists but cannot be compared (no git -> no current digest) must fail closed.
  const noGit = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-review-binding-nogit-'))
  try {
    write(noGit, 'openspec/changes/chg-one/.openspec.yaml', 'schema: bizsim\ncreated: 2026-12-27\n')
    write(noGit, 'openspec/changes/chg-one/review-binding.json', JSON.stringify({
      version: 1,
      changeId: 'chg-one',
      codeDigest: 'a'.repeat(64),
      committedCodeDigest: 'a'.repeat(64),
      recordedAt: '',
    }))
    assert.match(reviewBindingErrors(noGit, 'chg-one').join('; '), /cannot be verified/)
  } finally {
    fs.rmSync(noGit, { recursive: true, force: true })
  }
})

test('review packet renders structured Attention and Dropped sections plus its machine binding', () => {
  const root = makeRepoFixture()
  const cleanEnv = { ...process.env }
  delete cleanEnv.CI
  try {
    const tasksFile = path.join(root, 'openspec/changes/chg-one/tasks.md')
    fs.writeFileSync(tasksFile, fs.readFileSync(tasksFile, 'utf8')
      .replace('- 归属文件: pending', '- 删除项: retired the prose-only lane gate\n- 归属文件: pending')
      .replace(
        '## Deviation Register\n- none: clean',
        '## Deviation Register\n- none: clean\n- deviation: swapped lane evidence to receipts',
      ))
    assert.equal(fs.existsSync(reviewBindingPath(root, 'chg-one')), false, 'rendering alone is read-only')
    const packet = renderReviewPacket(root, 'chg-one', { base: null, env: cleanEnv })
    const attention = section(packet, 'Attention') ?? ''
    assert.match(attention, /- 未执行的检查: pending/)
    assert.match(attention, /- 失败类: tooling drift/)
    assert.match(attention, /- Deviation Register: 1/)
    assert.match(attention, /swapped lane evidence to receipts/)
    assert.match(attention, /- Guard Decision Table: present/)
    const dropped = section(packet, 'Dropped') ?? ''
    assert.match(dropped, /- 删除项: retired the prose-only lane gate/)
    assert.match(dropped, /- not in scope: other/)
    const binding = section(packet, 'Review Binding') ?? ''
    assert.match(binding, /codeDigest: `[0-9a-f]{64}`/)
    assert.match(binding, /review-binding\.json/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the no-git closeout fallback plan runs test instead of test:coverage', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-closeout-fallback-'))
  try {
    write(root, 'openspec/changes/chg-one/.openspec.yaml', 'schema: bizsim\nskip_specs: true\n')
    write(root, 'openspec/changes/chg-one/tasks.md', '# Tasks\n\n## Delivery Record\n\n- 影响面: `tools/x.ts`\n')
    write(root, 'openspec/changes/chg-one/proposal.md', '# Proposal\n\n## Decomposition\n\n- source_issue: none\n')
    const commands = inspectCloseout(root, 'chg-one', { env: { ...process.env, CI: '' } }).plan.commands.map(c => c.join(' '))
    assert.ok(commands.includes('test'))
    assert.equal(commands.includes('test:coverage'), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
