import { test } from 'vitest'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { queryRejected, formatRejectedReport, type RejectedQuery } from '../../../probes/analyze/rejected.ts'
import { designRejectedErrors, checkChangeShape } from '../../../checks/gates/openspec.ts'
import { closeout } from '../../../tools/openspec/archive-change.ts'
import { ROOT, tempRoot, write } from '../../helpers/paths.ts'

type RejectedQueryResult = RejectedQuery

const runQueryRejected = queryRejected as (
  root: string,
  opts?: { domain?: string | null; seam?: string | null; cap?: string | null },
) => RejectedQueryResult

interface CloseoutGateOutcome {
  ok: boolean
  errors?: string[] | undefined
  warnings?: string[] | undefined
}

interface CloseoutTestOptions {
  id: string
  skipSpecs?: boolean | undefined
  gateFn?: ((root: string, opts?: { skipArchiveIndex?: boolean }) => CloseoutGateOutcome) | undefined
  structureFn?: ((root: string) => { ok: boolean; errors?: string[] | undefined }) | undefined
  archiveFn?: ((root: string, id: string, opts?: { skipSpecs?: boolean }) => void) | undefined
  indexFn?: ((root: string) => void) | undefined
  changedFiles?: string[] | undefined
}

const runCloseout = closeout as (root: string, opts?: CloseoutTestOptions) => ReturnType<typeof closeout>

const TRIGGERS = `# Triggers

| id | decision deferred | observable trigger | re-open action | status |
|---|---|---|---|---|
| T-001 | Split Finance into its own preset | Finance needs a calculator tool face | create issue + change | active |
| T-002 | Add UI cockpit | Done | create P5 | resolved 2026-10-22 |
| T-029 | Bind composer input to pending ask | Vendor bump lets composer bind | small change | active |
`

function seedRejectedRepo(
  root: string,
  {
    cockpitActive = true,
    supersededCockpit = false,
    promotedChangeId = null,
  }: { cockpitActive?: boolean; supersededCockpit?: boolean; promotedChangeId?: string | null } = {},
): string {
  write(root, 'openspec/triggers.md', TRIGGERS)
  write(root, 'openspec/rejected/README.md', '# Rejected\n\n## Four-quadrant\nopenspec/specs/ openspec/triggers.md openspec/policies/\n\n## Admission\nok\n\n## Reopen\nok\n')
  const cockpitActiveBlocks: string[] = []
  if (cockpitActive) {
    cockpitActiveBlocks.push([
      '### <a id="r-001"></a>R-001 — No composer overlay takeover',
      '- **Seam**: `ui`',
      '- **Rejected**: Replacing DSH InputBar with conversation.composer overlay',
      '- **Why**: Duplicates attachment/accessibility behaviors and breaks on DSH upgrades',
      '- **Instead**: Use additive conversation.input.dock slot',
      '- **Reopen when**: Upstream removes additive slots (`T-029`)',
      '- **Origin**: `2026-12-04-concierge-intake-ui-and-lead-triage`',
    ].join('\n'))
  }
  if (promotedChangeId) {
    cockpitActiveBlocks.push([
      '### <a id="r-003"></a>R-003 — Promoted guardrail',
      '- **Seam**: `ui`',
      '- **Rejected**: Custom modal fork',
      '- **Why**: Creates shadow state',
      '- **Instead**: Native tab',
      '- **Reopen when**: never: invariant',
      `- **Origin**: \`${promotedChangeId}\``,
    ].join('\n'))
  }
  const cockpitSup = supersededCockpit
    ? '| ID | Rejected route | Superseded by |\n|---|---|---|\n| <a id="r-001"></a>R-001 | Composer overlay | superseded by `2026-12-05-reopen`: host slot retired |\n| <a id="r-002"></a>R-002 | Old form | superseded by `2026-11-01-x`: unified entry |'
    : '| ID | Rejected route | Superseded by |\n|---|---|---|\n| <a id="r-002"></a>R-002 | Old form | superseded by `2026-11-01-x`: unified entry |'
  write(
    root,
    'openspec/rejected/cockpit.md',
    `# Rejected: cockpit\n\n## Scope\n\nCockpit rejected routes.\n\n## Active\n\n${cockpitActiveBlocks.join('\n\n') || '- none'}\n\n## Superseded\n\n${cockpitSup}\n`,
  )
  write(
    root,
    'openspec/rejected/agent.md',
    [
      '# Rejected: agent',
      '',
      '## Scope',
      '',
      'Agent rejected routes.',
      '',
      '## Active',
      '',
      '### <a id="r-004"></a>R-004 — No Finance preset in v1',
      '- **Seam**: `skill`',
      '- **Rejected**: Splitting finance into a dedicated preset',
      '- **Why**: Inflates resident context budget',
      '- **Instead**: Keep 5-role roster',
      '- **Reopen when**: `T-001` fires in `openspec/triggers.md`',
      '- **Origin**: `2026-11-11-worker-topology`',
      '',
      '## Superseded',
      '',
      '- none',
      '',
    ].join('\n'),
  )
  return root
}

test('queryRejected filters by domain, seam, and capability and joins linked active triggers', () => {
  const root = seedRejectedRepo(tempRoot())
  const byDomain = runQueryRejected(root, { domain: 'cockpit' })
  assert.equal(byDomain.ok, true)
  assert.deepEqual(byDomain.entries.map(e => e.id), ['R-001'])
  assert.deepEqual(byDomain.triggers.map(t => t.id), ['T-029'])

  const byCap = runQueryRejected(root, { cap: 'agent/orchestration' })
  assert.equal(byCap.ok, true)
  assert.deepEqual(byCap.entries.map(e => e.id), ['R-004'])
  assert.deepEqual(byCap.triggers.map(t => t.id), ['T-001'])

  const bySeam = runQueryRejected(root, { seam: 'ui' })
  assert.deepEqual(bySeam.entries.map(e => e.id), ['R-001'])

  const formatted = formatRejectedReport(byDomain)
  assert.match(formatted, /R-001/)
  assert.match(formatted, /T-029/)

  const missingCorpus = runQueryRejected(tempRoot(), { domain: 'cockpit' })
  assert.equal(missingCorpus.ok, false)
  assert.match(missingCorpus.error ?? '', /missing openspec\/rejected/i)
})

test('probes/analyze/rejected.ts CLI supports --domain, --seam, --json, --help and rejects bad flags', () => {
  const cli = path.join(ROOT, 'probes/analyze/rejected.ts')
  const runCli = (args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd: ROOT, encoding: 'utf8' })

  const help = runCli(['--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /--domain/)

  const cockpit = runCli(['--domain', 'cockpit'])
  assert.equal(cockpit.status, 0, cockpit.stderr)
  assert.match(cockpit.stdout, /R-037/)

  const asJson = runCli(['--seam', 'gate', '--json'])
  assert.equal(asJson.status, 0, asJson.stderr)
  const parsed = JSON.parse(asJson.stdout) as { ok: boolean; entries: unknown[] }
  assert.equal(parsed.ok, true)
  assert.ok(parsed.entries.length > 0)

  const badDomain = runCli(['--domain', 'bogus'])
  assert.equal(badDomain.status, 2)
  assert.match(badDomain.stderr, /unknown domain/i)

  const badSeam = runCli(['--seam', 'bogus'])
  assert.equal(badSeam.status, 2)
  assert.match(badSeam.stderr, /unknown seam/i)

  const missingVal = runCli(['--domain'])
  assert.equal(missingVal.status, 2)
  assert.match(missingVal.stderr, /missing value/i)

  const unknownFlag = runCli(['--bogus'])
  assert.equal(unknownFlag.status, 2)
  assert.match(unknownFlag.stderr, /unknown option/i)

  const conflict = runQueryRejected(seedRejectedRepo(tempRoot()), { domain: 'cockpit', cap: 'agent/orchestration' })
  assert.equal(conflict.ok, false)
  assert.match(conflict.error ?? '', /conflicts with capability/i)
})

test('designRejectedErrors skips revision <= 3 and enforces revision >= 4 reconciliation', () => {
  const root = seedRejectedRepo(tempRoot())
  const oldDesign = '# Design\n\n## Context\n\nLegacy.\n\n## Alternatives\n\n- A: rejected\n'
  assert.deepEqual(
    designRejectedErrors(root, oldDesign, { changeId: 'x', revision: 3, seam: 'ui', skipSpecs: false }),
    [],
  )

  const missing = designRejectedErrors(root, oldDesign, { changeId: 'x', revision: 4, seam: 'ui', skipSpecs: false })
  assert.match(missing.join('; '), /Checked rejected/)
  assert.match(missing.join('; '), /Promote to openspec\/rejected\//)

  const valid = '# Design\n\n## Context\n\n- Checked rejected: R-001\n\n## Alternatives\n\n- Option A: rejected\n- Promote to openspec/rejected/: no (local fix only)\n'
  assert.deepEqual(
    designRejectedErrors(root, valid, { changeId: 'x', revision: 4, seam: 'ui', skipSpecs: false }),
    [],
  )
})

test('designRejectedErrors rejects superseded R-NNN in Checked rejected and unknown domain in Promote', () => {
  const root = seedRejectedRepo(tempRoot())
  const citesSuperseded = '# Design\n\n## Context\n\n- Checked rejected: R-002\n\n## Alternatives\n\n- Promote to openspec/rejected/: no (local only)\n'
  assert.match(
    designRejectedErrors(root, citesSuperseded, { changeId: 'x', revision: 4, seam: 'ui', skipSpecs: false }).join('; '),
    /superseded R-002/i,
  )

  const badPromote = '# Design\n\n## Context\n\n- Checked rejected: none: checked cockpit\n\n## Alternatives\n\n- Promote to openspec/rejected/: yes (bogus: some route)\n'
  assert.match(
    designRejectedErrors(root, badPromote, { changeId: 'x', revision: 4, seam: 'ui', skipSpecs: false }).join('; '),
    /unknown domain.*bogus/i,
  )
})

test('enforcingArchive blocks Promote: yes without promoted entry and Supersedes still in Active', () => {
  const rootMissingPromote = seedRejectedRepo(tempRoot())
  const promoteDesign = '# Design\n\n## Context\n\n- Checked rejected: R-001\n\n## Alternatives\n\n- Option A: rejected\n- Promote to openspec/rejected/: yes (cockpit: custom modal fork)\n'
  assert.deepEqual(
    designRejectedErrors(rootMissingPromote, promoteDesign, { changeId: 'my-change', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: false }),
    [],
  )
  assert.match(
    designRejectedErrors(rootMissingPromote, promoteDesign, { changeId: 'my-change', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: true }).join('; '),
    /Promote to openspec\/rejected\/.*my-change/i,
  )

  const rootPromoted = seedRejectedRepo(tempRoot(), { promotedChangeId: '2026-12-04-my-change' })
  assert.deepEqual(
    designRejectedErrors(rootPromoted, promoteDesign, { changeId: 'my-change', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: true }),
    [],
  )

  const supersedeDesign = '# Design\n\n## Context\n\n- Checked rejected: none: reopening R-001\n- Supersedes: R-001\n\n## Alternatives\n\n- Promote to openspec/rejected/: no (superseding existing entry)\n'
  assert.match(
    designRejectedErrors(rootMissingPromote, supersedeDesign, { changeId: 'reopen', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: true }).join('; '),
    /Supersedes.*R-001.*still Active/i,
  )

  const rootSuperseded = seedRejectedRepo(tempRoot(), { cockpitActive: false, supersededCockpit: true })
  assert.deepEqual(
    designRejectedErrors(rootSuperseded, supersedeDesign, { changeId: 'reopen', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: true }),
    [],
  )

  // Catch-22 guard: citing the same R-001 in BOTH Checked rejected and Supersedes
  // must stay valid both before and after moving R-001 into ## Superseded.
  const bothDesign = '# Design\n\n## Context\n\n- Checked rejected: R-001\n- Supersedes: R-001\n\n## Alternatives\n\n- Promote to openspec/rejected/: no (superseding existing entry)\n'
  assert.deepEqual(
    designRejectedErrors(rootMissingPromote, bothDesign, { changeId: 'reopen', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: false }),
    [],
  )
  assert.deepEqual(
    designRejectedErrors(rootSuperseded, bothDesign, { changeId: 'reopen', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: true }),
    [],
  )
  assert.deepEqual(
    designRejectedErrors(rootSuperseded, bothDesign, { changeId: 'reopen', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: false }),
    [],
  )

  // Protected changes always enforce designRejectedErrors even with skip_specs + config seam.
  const emptyDesign = '# Design\n\n## Context\n\nProtected config change.\n\n## Alternatives\n\n- none: direct\n'
  assert.match(
    designRejectedErrors(rootMissingPromote, emptyDesign, { changeId: 'prot', revision: 4, seam: 'config', changeClass: 'protected', skipSpecs: true }).join('; '),
    /Checked rejected/,
  )

  // Supersedes must reject entries already superseded by another change or lacking changeId in tombstone.
  const wrongOwnerSupersede = '# Design\n\n## Context\n\n- Checked rejected: none: reopening R-002\n- Supersedes: R-002\n\n## Alternatives\n\n- Promote to openspec/rejected/: no (reopen)\n'
  assert.match(
    designRejectedErrors(rootMissingPromote, wrongOwnerSupersede, { changeId: 'my-reopen', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: true }).join('; '),
    /tombstone does not cite my-reopen/i,
  )
  assert.match(
    designRejectedErrors(rootMissingPromote, wrongOwnerSupersede, { changeId: 'my-reopen', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: false }).join('; '),
    /already superseded by another change/i,
  )

  // Multi-domain Promote: yes must validate EVERY domain and reject bogus second clauses.
  const multiBad = '# Design\n\n## Context\n\n- Checked rejected: R-001\n\n## Alternatives\n\n- Promote to openspec/rejected/: yes (cockpit: route A); yes (BOGUS: route B)\n'
  assert.match(
    designRejectedErrors(rootMissingPromote, multiBad, { changeId: 'multi', revision: 4, seam: 'ui', skipSpecs: false }).join('; '),
    /unknown domain 'BOGUS'/i,
  )
  const multiTwo = '# Design\n\n## Context\n\n- Checked rejected: R-001\n\n## Alternatives\n\n- Promote to openspec/rejected/: yes (cockpit: route A); yes (agent: route B)\n'
  assert.deepEqual(
    designRejectedErrors(rootMissingPromote, multiTwo, { changeId: 'my-change', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: false }),
    [],
  )
  assert.match(
    designRejectedErrors(rootPromoted, multiTwo, { changeId: 'my-change', revision: 4, seam: 'ui', skipSpecs: false, enforcingArchive: true }).join('; '),
    /openspec\/rejected\/agent\.md has no Active R-NNN citing my-change/i,
  )

  // Nested parentheses inside Promote: yes <route> pass while comma bypasses & unbalanced parens fail.
  const nestedParens = '# Design\n\n## Context\n\n- Checked rejected: R-001\n\n## Alternatives\n\n- Promote to openspec/rejected/: yes (cockpit: modal (shadow state)); yes (agent: shell (bash))\n'
  assert.deepEqual(
    designRejectedErrors(rootMissingPromote, nestedParens, { changeId: 'np', revision: 4, seam: 'ui', skipSpecs: false }),
    [],
  )
  const commaBypass = '# Design\n\n## Context\n\n- Checked rejected: R-001\n\n## Alternatives\n\n- Promote to openspec/rejected/: yes (cockpit: route A), yes (BOGUS: route B)\n'
  assert.match(
    designRejectedErrors(rootMissingPromote, commaBypass, { changeId: 'cb', revision: 4, seam: 'ui', skipSpecs: false }).join('; '),
    /must be `yes \(<domain>: <route>\)`/i,
  )

  // Backtick-wrapped values and range bounds.
  const backtickValid = '# Design\n\n## Context\n\n- Checked rejected: `none: checked cockpit`\n- Supersedes: `none`\n\n## Alternatives\n\n- Promote to openspec/rejected/: `no (local only)`\n'
  assert.deepEqual(
    designRejectedErrors(rootMissingPromote, backtickValid, { changeId: 'bt', revision: 4, seam: 'ui', skipSpecs: false }),
    [],
  )
  const badRanges = '# Design\n\n## Context\n\n- Checked rejected: R-005..R-001, R-0001..R-0002, R-001..R-9999\n\n## Alternatives\n\n- Promote to openspec/rejected/: no (test)\n'
  const rangeErrs = designRejectedErrors(rootMissingPromote, badRanges, { changeId: 'rg', revision: 4, seam: 'ui', skipSpecs: false }).join('; ')
  assert.match(rangeErrs, /range is inverted/i)
  assert.match(rangeErrs, /non-canonical range endpoint/i)
  assert.match(rangeErrs, /range exceeds 500 entries/i)
  assert.doesNotMatch(rangeErrs, /must cite active R-NNN/i)
})

test('closeout refuses archiving revision-4 change with unfulfilled Promote: yes', () => {
  const root = seedRejectedRepo(tempRoot())
  const dir = 'openspec/changes/unpromoted-change'
  write(root, `${dir}/.openspec.yaml`, 'schema: bizsim\nskip_specs: true\nx-schema-rev: 4\n')
  write(root, `${dir}/proposal.md`, '# Proposal: unpromoted-change\n\n## Change Focus\n\n- seam: ui\n')
  write(root, `${dir}/design.md`, '# Design\n\n## Context\n\n- Checked rejected: R-001\n\n## Alternatives\n\n- Promote to openspec/rejected/: yes (cockpit: fork modal)\n')
  write(root, `${dir}/tasks.md`, '# Tasks\n\n- [x] 1.1 done\n\n## Delivery Record\n\n- 外部行为: none\n- 影响面: `docs/README.md`\n- 验收面: L0\n- 证据等级: deterministic test\n- 失败类: rule drift\n- 选层理由: unit\n- 台阶: n/a\n- 实际跑了什么: test\n- 证据坐标: test\n- 先红检查: test\n- 未执行的检查: none\n- 删除项: none: this fixture only reopens a rejected route\n')
  assert.throws(
    () => runCloseout(root, {
      id: 'unpromoted-change',
      skipSpecs: true,
      gateFn: () => ({ ok: true, errors: [] }),
      structureFn: () => ({ ok: true, errors: [] }),
      archiveFn: () => {},
      indexFn: () => {},
      changedFiles: ['docs/README.md'],
    }),
    /Promote to openspec\/rejected\//i,
  )
})

test('backlog:move emits non-blocking advisory when ready card has no rejected-route check and stays silent when noted', () => {
  const root = tempRoot()
  write(root, 'probes/analyze/defect-families.json', JSON.stringify({
    schema: 1,
    families: {
      'loose-value-coercion': { label: 'permissive coercion', owner: 'src/lib/state.ts', asset: 'tests/a.spec.mjs', status: 'seeded' },
    },
    bugs: {},
  }))
  write(root, 'tests/a.spec.mjs', "import test from 'node:test';\ntest('case', () => {});\n")
  write(root, '_backlog/issues/2026-12-04-no-check.md', [
    '---',
    'status: 推敲中',
    'opened: 2026-12-04',
    'type: Task',
    '---',
    '',
    '# Issue: No check',
    '',
    '## 问题与期望结果',
    'Fix widget layout.',
    '',
    '## 方案与取舍',
    'Use CSS flex.',
    '',
    '## 验收标准',
    '- AC1: layout renders cleanly.',
    '',
    '## OpenSpec 落点',
    '- capability: none: fixture',
    '- 入口: cli',
    '- 看到: layout renders cleanly',
    '- 反例: layout breaks',
    '- 证据面: tests/fixture.spec.mjs',
    '- 明确不做: unrelated layout',
    '',
    '## Change map',
    '- change_count: 1',
    '- changes: widget-flex',
    '- why_this_many: one change',
    '- not_split_because: single owner',
    '- landing_order: 1/1',
    '',
  ].join('\n'))
  const moveCli = path.join(ROOT, 'tools/backlog/move.ts')
  const res1 = spawnSync(process.execPath, [moveCli, '2026-12-04-no-check', '--status', '待落地'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, BSIM_REPO_ROOT: root },
  })
  // Verify via library or repo-root-aware CLI; advisory is non-blocking (exit 0).
  assert.equal(res1.status, 0, res1.stderr)
  assert.match(res1.stderr, /openspec:rejected/i)

  write(root, '_backlog/issues/2026-12-04-with-check.md', [
    '---',
    'status: 推敲中',
    'opened: 2026-12-04',
    'type: Task',
    '---',
    '',
    '# Issue: With check',
    '',
    '## 问题与期望结果',
    'Fix widget layout.',
    '',
    '## 方案与取舍',
    'Checked R-001; use CSS flex.',
    '',
    '## 验收标准',
    '- AC1: layout renders cleanly.',
    '',
    '## OpenSpec 落点',
    '- capability: none: fixture',
    '- 入口: cli',
    '- 看到: layout renders cleanly',
    '- 反例: layout breaks',
    '- 证据面: tests/fixture.spec.mjs',
    '- 明确不做: unrelated layout',
    '',
    '## Change map',
    '- change_count: 1',
    '- changes: widget-flex-2',
    '- why_this_many: one change',
    '- not_split_because: single owner',
    '- landing_order: 1/1',
    '',
  ].join('\n'))
  const res2 = spawnSync(process.execPath, [moveCli, '2026-12-04-with-check', '--status', '待落地'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, BSIM_REPO_ROOT: root },
  })
  assert.equal(res2.status, 0, res2.stderr)
  assert.equal(res2.stderr, '')

  write(root, '_backlog/bugs/2026-12-04-bug-no-check.md', [
    '---',
    'status: 调查中',
    'opened: 2026-12-04',
    'severity: P2',
    'fix: none',
    'family: loose-value-coercion',
    '---',
    '',
    '# BUG-999: No check',
    '',
    '## 症状',
    'Broken.',
    '',
    '## 根因',
    '<!-- 先查 `pnpm openspec:rejected --domain <domain>` -->',
    'Missing trim.',
    '',
    '## 复现',
    'Run CLI.',
    '',
    '## 修复编组',
    '- 编组: solo',
    '- 类别: loose-value-coercion',
    '- 第几轮: 1',
    '- 升格: none',
    '',
    '## 修好判据',
    '- 永久回归: tests/a.spec.mjs :: case',
    '',
    '## 修复关联',
    'pending',
    '',
  ].join('\n'))
  const res3 = spawnSync(process.execPath, [moveCli, '2026-12-04-bug-no-check', '--status', '修就绪'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, BSIM_REPO_ROOT: root },
  })
  assert.equal(res3.status, 0, res3.stderr)
  assert.match(res3.stderr, /openspec:rejected/i)

  write(root, '_backlog/issues/2026-12-04-zh-none.md', [
    '---',
    'status: 推敲中',
    'opened: 2026-12-04',
    'type: Task',
    '---',
    '',
    '# Issue: Zh none',
    '',
    '## 问题与期望结果',
    'Fix widget layout.',
    '',
    '## 方案与取舍',
    'Checked rejected: 未命中。',
    '',
    '## 验收标准',
    '- AC1: layout renders cleanly.',
    '',
    '## OpenSpec 落点',
    '- capability: none: fixture',
    '- 入口: cli',
    '- 看到: layout renders cleanly',
    '- 反例: layout breaks',
    '- 证据面: tests/fixture.spec.mjs',
    '- 明确不做: unrelated layout',
    '',
    '## Change map',
    '- change_count: 1',
    '- changes: widget-flex-3',
    '- why_this_many: one change',
    '- not_split_because: single owner',
    '- landing_order: 1/1',
    '',
  ].join('\n'))
  const res4 = spawnSync(process.execPath, [moveCli, '2026-12-04-zh-none', '--status', '待落地'], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, BSIM_REPO_ROOT: root },
  })
  assert.equal(res4.status, 0, res4.stderr)
  assert.equal(res4.stderr, '')
})

test('new-change prints domain rejected guardrails, emits x-schema-rev 4, and refuses unknown --domain', () => {
  const tmp = seedRejectedRepo(tempRoot())
  fs.cpSync(path.join(ROOT, 'checks'), path.join(tmp, 'checks'), { recursive: true })
  fs.cpSync(path.join(ROOT, 'tools'), path.join(tmp, 'tools'), { recursive: true })
  fs.cpSync(path.join(ROOT, 'probes/analyze'), path.join(tmp, 'probes/analyze'), { recursive: true })
  fs.cpSync(path.join(ROOT, 'openspec/schemas'), path.join(tmp, 'openspec/schemas'), { recursive: true })
  fs.copyFileSync(path.join(ROOT, 'openspec/config.yaml'), path.join(tmp, 'openspec/config.yaml'))
  fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(tmp, 'node_modules'), 'dir')

  const ok = spawnSync(
    process.execPath,
    ['tools/openspec/new-change.ts', 'ui-tweak', '--no-issue', '--no-spec', '--domain', 'cockpit'],
    { cwd: tmp, encoding: 'utf8' },
  )
  assert.equal(ok.status, 0, ok.stderr)
  assert.match(ok.stdout, /Rejected guardrails \(domain=cockpit\)/)
  assert.match(ok.stdout, /R-001/)
  assert.match(ok.stdout, /T-029/)
  const meta = fs.readFileSync(path.join(tmp, 'openspec/changes/ui-tweak/.openspec.yaml'), 'utf8')
  assert.match(meta, /^x-schema-rev: 4$/m)

  const tip = spawnSync(
    process.execPath,
    ['tools/openspec/new-change.ts', 'misc-cleanup', '--no-issue', '--no-spec'],
    { cwd: tmp, encoding: 'utf8' },
  )
  assert.equal(tip.status, 0, tip.stderr)
  assert.match(tip.stdout, /pnpm openspec:rejected --domain/)

  const bad = spawnSync(
    process.execPath,
    ['tools/openspec/new-change.ts', 'bad-dom', '--no-issue', '--no-spec', '--domain', 'bogus'],
    { cwd: tmp, encoding: 'utf8' },
  )
  assert.equal(bad.status, 2)
  assert.match(bad.stderr, /unknown --domain: bogus/i)
})

test('designRejectedErrors covers edge validation and optional non-guarded skip_specs changes', () => {
  const root = seedRejectedRepo(tempRoot())
  const nonGuarded = '# Design\n\n## Context\n\nDocs only.\n\n## Alternatives\n\n- none: docs\n'
  assert.deepEqual(
    designRejectedErrors(root, nonGuarded, { changeId: 'doc-fix', revision: 4, seam: 'config', skipSpecs: true }),
    [],
  )

  const badFields = [
    '# Design',
    '',
    '## Context',
    '',
    '- Checked rejected: R-999',
    '- Supersedes: R-998',
    '',
    '## Alternatives',
    '',
    '- Promote to openspec/rejected/: maybe',
    '',
  ].join('\n')
  const errs = designRejectedErrors(root, badFields, { changeId: 'x', revision: 4, seam: 'config', skipSpecs: true })
  assert.match(errs.join('; '), /Checked rejected does not resolve: R-999/)
  assert.match(errs.join('; '), /Supersedes does not resolve: R-998/)
  assert.match(errs.join('; '), /must be `yes \(<domain>: <route>\)` or `no \(<reason>\)`/)

  const emptyNone = '# Design\n\n## Context\n\n- Checked rejected: none:\n\n## Alternatives\n\n- Promote to openspec/rejected/: no (TBD)\n'
  const noneErrs = designRejectedErrors(root, emptyNone, { changeId: 'x', revision: 4, seam: 'ui', skipSpecs: false })
  assert.match(noneErrs.join('; '), /Checked rejected: none` requires a concrete reason/)
  assert.match(noneErrs.join('; '), /Promote to openspec\/rejected\/: no \(\.\.\.\)` requires a concrete reason/)
})

test('openspec/changes checkChangeShape validates revision-4 design.md rejected reconciliation', () => {
  const root = seedRejectedRepo(tempRoot())
  write(root, '_backlog/issues/card-1.md', [
    '---',
    'status: 待落地',
    'opened: 2026-12-04',
    'type: Task',
    '---',
    '',
    '# Issue: Card 1',
    '## 问题与期望结果\nReal problem.\n## 方案与取舍\nChecked R-001.\n## 验收标准\n- AC1: works\n## Change map\n- change_count: 1\n- changes: rev4-change\n- why_this_many: one\n- not_split_because: one\n- landing_order: 1/1\n',
  ].join('\n'))
  const dir = path.join(root, 'openspec/changes/rev4-change')
  write(root, 'openspec/changes/rev4-change/.openspec.yaml', 'schema: bizsim\nskip_specs: true\nx-schema-rev: 4\n')
  write(root, 'openspec/changes/rev4-change/proposal.md', [
    '# Proposal: rev4-change',
    '## Why\nFix.\n## 可观察断言\n- 入口: cli\n- 看到: pass\n- 反例: fail\n## What Changes\n- fix\n- 明确不做：other\n## Capabilities\n### New Capabilities\n- none: tooling\n### Modified Capabilities\n- none: tooling\n## Impact\n- Owner files: checks/gates/openspec.mjs\n- Compatibility: full\n- Acceptance: tests\n## Decomposition\n- source_issue: `card-1`\n- change_count: 1\n- this_change: none\n- carried_issues: none\n- why_this_many: one\n- not_split_because: one\n- landing_order: 1/1\n## Change Focus\n- primary owner: checks\n- seam: gate\n- bounded question: q\n- adjacent contracts: none: self\n- evidence seam: test\n- not in scope: other\n- triggered policies: none: fixture\n## Approval\n- none: not a protected surface\n## Routing\n- class: contract\n- single home: checks\n- discovery entry: cli\n- earliest capture layer: unit\n',
  ].join('\n'))
  write(root, 'openspec/changes/rev4-change/design.md', '# Design\n\n## Context\n\nNo check.\n\n## Goals / Non-Goals\n\nGoal.\n\n## Decisions\n\nD.\n\n## Alternatives\n\n- A: lost\n\n## Risks / Trade-offs\n\nR.\n')
  write(root, 'openspec/changes/rev4-change/tasks.md', '# Tasks\n\n- [ ] 1.1 test\n\n## Delivery Record\n\n- 外部行为: none\n- 影响面: `checks/gates/openspec.mjs`\n- 验收面: L0\n- 证据等级: deterministic test\n- 失败类: rule drift\n- 选层理由: unit\n- 台阶: n/a\n- 实际跑了什么: test\n- 证据坐标: test\n- 先红检查: test\n- 未执行的检查: none\n- 删除项: none: this fixture only reopens a rejected route\n\n## Deviation Register\n\n- none: ok\n')
  const errs = checkChangeShape(root, dir)
  assert.match(errs.join('; '), /Checked rejected/)
})

test('protected Approval.rejected_impact accepts backticked/multi supersedes and honors design.md Supersedes on reopen', () => {
  const root = seedRejectedRepo(tempRoot(), { cockpitActive: false, supersededCockpit: true })
  write(root, '_backlog/issues/card-prot.md', [
    '---',
    'status: 待落地',
    'opened: 2026-12-04',
    'type: Task',
    '---',
    '',
    '# Issue: Card Prot',
    '## 问题与期望结果\nReopen R-001.\n## 方案与取舍\nSupersedes R-001.\n## 验收标准\n- AC1: works\n## OpenSpec 落点\n- capability: none: fixture\n- 入口: cli\n- 看到: works\n- 反例: fails\n- 证据面: tests/fixture.spec.mjs\n- 明确不做: other\n## Change map\n- change_count: 1\n- changes: reopen\n- why_this_many: one\n- not_split_because: one\n- landing_order: 1/1\n',
  ].join('\n'))
  const dir = path.join(root, 'openspec/changes/reopen')
  write(root, 'openspec/changes/reopen/.openspec.yaml', 'schema: bizsim\nskip_specs: true\nx-schema-rev: 4\n')
  write(root, 'openspec/changes/reopen/proposal.md', [
    '# Proposal: reopen',
    '## Why\nReopen R-001.\n## 可观察断言\n- 入口: cli\n- 看到: pass\n- 反例: fail\n## What Changes\n- reopen\n- 明确不做：other\n## Capabilities\n### New Capabilities\n- none: tooling\n### Modified Capabilities\n- none: tooling\n## Impact\n- Owner files: checks/gates/openspec.mjs\n- Compatibility: full\n- Acceptance: tests\n## Decomposition\n- source_issue: `card-prot`\n- change_count: 1\n- this_change: none\n- carried_issues: none\n- why_this_many: one\n- not_split_because: one\n- landing_order: 1/1\n## Change Focus\n- primary owner: checks\n- seam: gate\n- bounded question: q\n- adjacent contracts: none: self\n- evidence seam: test\n- not in scope: other\n- triggered policies: none: fixture\n## Approval\n- approver: human: user\n- date: 2026-12-04\n- decision: approved\n- conditions: none\n- rejected_impact: R-001\n## Routing\n- class: protected\n- single home: checks\n- discovery entry: cli\n- earliest capture layer: unit\n',
  ].join('\n'))
  write(root, 'openspec/changes/reopen/design.md', '# Design\n\n## Context\n\n- Checked rejected: R-001\n- Supersedes: R-001\n\n## Goals / Non-Goals\n\nGoal.\n\n## Decisions\n\nD.\n\n## Alternatives\n\n- A: lost\n- Promote to openspec/rejected/: no (reopening R-001)\n\n## Risks / Trade-offs\n\nR.\n')
  write(root, 'openspec/changes/reopen/tasks.md', '# Tasks\n\n- [ ] 1.1 test\n\n## Delivery Record\n\n- 外部行为: none\n- 影响面: `checks/gates/openspec.mjs`\n- 验收面: L0\n- 证据等级: deterministic test\n- 失败类: rule drift\n- 选层理由: unit\n- 台阶: n/a\n- 实际跑了什么: test\n- 证据坐标: test\n- 先红检查: test\n- 未执行的检查: none\n- 删除项: none: this fixture only reopens a rejected route\n\n## Deviation Register\n\n- none: ok\n')
  assert.deepEqual(checkChangeShape(root, dir), [])

  // Multi-ID backticked supersedes in rejected_impact passes when all tombstones belong to this change and design.md agrees.
  const cockpitTwo = fs.readFileSync(path.join(root, 'openspec/rejected/cockpit.md'), 'utf8')
    .replace('2026-11-01-x', '2026-12-05-reopen')
  fs.writeFileSync(path.join(root, 'openspec/rejected/cockpit.md'), cockpitTwo, 'utf8')
  const propMulti = fs.readFileSync(path.join(dir, 'proposal.md'), 'utf8')
    .replace('- rejected_impact: R-001', '- rejected_impact: `supersedes R-001, R-002`')
  fs.writeFileSync(path.join(dir, 'proposal.md'), propMulti, 'utf8')
  // Missing R-002 from design.md Supersedes must fail closed on revision 4.
  assert.match(
    checkChangeShape(root, dir).join('; '),
    /Approval\.rejected_impact declares supersedes R-002, but design\.md ## Context omits `Supersedes: R-002`/,
  )
  const designBoth = fs.readFileSync(path.join(dir, 'design.md'), 'utf8')
    .replace('- Supersedes: R-001', '- Supersedes: R-001, R-002')
  fs.writeFileSync(path.join(dir, 'design.md'), designBoth, 'utf8')
  assert.deepEqual(checkChangeShape(root, dir), [])

  // Reopening an R-NNN whose tombstone belongs to a different change fails closed on revision 4.
  const cockpitForeign = fs.readFileSync(path.join(root, 'openspec/rejected/cockpit.md'), 'utf8')
    .replace('| <a id="r-002"></a>R-002 | Old form | superseded by `2026-12-05-reopen`: unified entry |', '| <a id="r-002"></a>R-002 | Old form | superseded by `2026-11-01-other`: unified entry |')
  fs.writeFileSync(path.join(root, 'openspec/rejected/cockpit.md'), cockpitForeign, 'utf8')
  assert.match(checkChangeShape(root, dir).join('; '), /Approval\.rejected_impact supersedes R-002.*another change/i)
})
