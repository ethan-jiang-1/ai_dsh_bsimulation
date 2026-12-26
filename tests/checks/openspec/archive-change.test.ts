import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { closeout } from '../../../tools/openspec/archive-change.ts'
import { linkCard } from '../../../tools/backlog/move.ts'
import { changeFileManifest, checkChangeShape, closeoutLaneEvidenceErrors, impactReconciliationErrors, unrunEvidenceErrors } from '../../../checks/gates/openspec.ts'
import { recordCommandReceipt } from '../../../tools/dev/closeout-receipt.ts'
import { selectCloseoutPlan } from '../../../tools/dev/lane-router.ts'
import { ROOT, tempRoot, write } from '../../helpers/paths.ts'

interface GateOutcome {
  ok: boolean
  errors?: string[] | undefined
  warnings?: string[] | undefined
}

interface CloseoutNow {
  getFullYear: () => number
  getMonth: () => number
  getDate: () => number
  toISOString?: () => string
}

interface CloseoutOptions {
  id: string
  skipSpecs?: boolean | undefined
  issue?: string | null | undefined
  close?: boolean | undefined
  review?: string | null | undefined
  reviewed?: string | null | undefined
  reviewer?: string | null | undefined
  note?: string | null | undefined
  date?: string | null | undefined
  now?: CloseoutNow | Date | undefined
  gateFn?: ((root: string, opts?: { skipArchiveIndex?: boolean }) => GateOutcome) | undefined
  structureFn?: ((root: string) => GateOutcome) | undefined
  archiveFn?: ((root: string, id: string, opts?: { skipSpecs?: boolean }) => void) | undefined
  indexFn?: ((root: string) => void) | undefined
  changedFiles?: string[] | undefined
}

const runCloseout = closeout as (root: string, opts?: CloseoutOptions) => ReturnType<typeof closeout>

function card(root: string, id: string, changes: string[], status = '待落地'): string {
  return write(root, `_backlog/issues/${id}.md`, `---
status: ${status}
opened: 2026-10-25
type: Task
---

# Issue: ${id}

## 问题与期望结果

x

## 方案与取舍

y

## 验收标准

- observable

## Change map

- change_count: ${changes.length}
- changes: ${changes.map((change: string) => `\`${change}\``).join(', ')}
- why_this_many: one boundary
- not_split_because: one landing
- landing_order: 1/${changes.length}

## 落地关联

- change: none
`)
}

function activeChange(root: string, id: string, { klass = null }: { klass?: string | null } = {}): void {
  fs.mkdirSync(path.join(root, 'openspec/changes', id), { recursive: true })
  if (klass) {
    write(root, `openspec/changes/${id}/proposal.md`, `# Proposal: ${id}

## Routing

- class: ${klass}
`)
  }
}

function tasks(root: string, id: string, open = false): string {
  return write(root, `openspec/changes/${id}/tasks.md`, `# Tasks\n\n- [${open ? ' ' : 'x'}] 1.1 x\n`)
}

function archiveChange(root: string, id: string, date = '2026-10-22'): void {
  const active = path.join(root, 'openspec/changes', id)
  const archived = path.join(root, 'openspec/changes/archive', `${date}-${id}`)
  fs.mkdirSync(path.dirname(archived), { recursive: true })
  fs.renameSync(active, archived)
}

const gateOk = () => ({ ok: true, errors: [] })
const noIndex = () => {}

test('a single-change card closes after the archive is dated', () => {
  const root = tempRoot()
  activeChange(root, 'change-a')
  tasks(root, 'change-a')
  card(root, 'card-a', ['change-a'])
  const result = runCloseout(root, {
    id: 'change-a',
    issue: 'card-a',
    close: true,
    review: 'agent',
    reviewer: 'agent',
    note: 'reviewed the change and the acceptance evidence',
    gateFn: gateOk,
    indexFn: noIndex,
    archiveFn: (r, id) =>{  archiveChange(r, id) },
  })
  assert.equal(result.closed, true)
  const archived = path.join(root, '_backlog/_archive/issues/card-a.md')
  assert.equal(fs.existsSync(archived), true)
  const text = fs.readFileSync(archived, 'utf8')
  assert.match(text, /^status: 已结$/m)
  assert.match(text, /^review: agent$/m)
  assert.match(text, /- change: `change-a` \(archived 2026-10-22\)/)
})

test('the closeout review date is the local day, not the UTC day', () => {
  const root = tempRoot()
  activeChange(root, 'change-a')
  tasks(root, 'change-a')
  card(root, 'card-a', ['change-a'])
  const now = {
    getFullYear: () => 2026,
    getMonth: () => 10,
    getDate: () => 13,
    toISOString: () => '2026-11-12T20:25:00.000Z',
  }
  runCloseout(root, {
    id: 'change-a',
    issue: 'card-a',
    close: true,
    review: 'agent',
    reviewer: 'agent',
    note: 'reviewed',
    now,
    gateFn: gateOk,
    indexFn: noIndex,
    archiveFn: (r, id) =>{  archiveChange(r, id, '2026-11-13') },
  })
  const text = fs.readFileSync(path.join(root, '_backlog/_archive/issues/card-a.md'), 'utf8')
  assert.match(text, /^reviewed: 2026-11-13$/m, 'a 04:25 Shanghai close keeps the local date')
})

test('--close refuses without a review record', () => {
  const root = tempRoot()
  activeChange(root, 'change-a')
  tasks(root, 'change-a')
  card(root, 'card-a', ['change-a'])
  let archived = false
  assert.throws(
    () => runCloseout(root, {
      id: 'change-a',
      issue: 'card-a',
      close: true,
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: () => { archived = true },
    }),
    /--review/,
  )
  assert.equal(archived, false)
})

test('a protected change refuses an agent review and accepts a human', () => {
  const root = tempRoot()
  activeChange(root, 'change-a', { klass: 'protected' })
  tasks(root, 'change-a')
  card(root, 'card-a', ['change-a'])
  assert.throws(
    () => runCloseout(root, {
      id: 'change-a',
      issue: 'card-a',
      close: true,
      review: 'agent',
      reviewer: 'agent',
      note: 'x',
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: (r, id) =>{  archiveChange(r, id) },
    }),
    /protected change requires review: user/,
  )
  const result = runCloseout(root, {
    id: 'change-a',
    issue: 'card-a',
    close: true,
    review: 'user',
    reviewer: 'human:bowhead',
    note: 'approved',
    gateFn: gateOk,
    indexFn: noIndex,
    archiveFn: (r, id) =>{  archiveChange(r, id) },
  })
  assert.equal(result.closed, true)
})

test('a multi-change card refuses to close while a named change is missing', () => {
  const root = tempRoot()
  activeChange(root, 'change-a')
  tasks(root, 'change-a')
  card(root, 'card-m', ['change-a', 'change-b'])
  let archived = false
  assert.throws(
    () => runCloseout(root, {
      id: 'change-a',
      issue: 'card-m',
      close: true,
      review: 'agent',
      reviewer: 'agent',
      note: 'x',
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: (r, id) => { archived = true; archiveChange(r, id) },
    }),
    /change not found: change-b/,
  )
  assert.equal(archived, false, 'a refused close must not archive the change first')
})

test('a gate failure aborts before the archive', () => {
  const root = tempRoot()
  activeChange(root, 'change-a')
  tasks(root, 'change-a')
  card(root, 'card-a', ['change-a'])
  let archived = false
  assert.throws(
    () => runCloseout(root, {
      id: 'change-a',
      issue: 'card-a',
      close: true,
      review: 'agent',
      reviewer: 'agent',
      note: 'x',
      gateFn: () => ({ ok: false, errors: ['shape'] }),
      indexFn: noIndex,
      archiveFn: () => { archived = true },
    }),
    /repository gate failed: shape/,
  )
  assert.equal(archived, false)
})

test('the archive door surfaces the unrun-task rule and archives nothing', () => {
  const root = tempRoot()
  activeChange(root, 'change-a')
  const file = write(root, 'openspec/changes/change-a/tasks.md', `# Tasks

- [x] 2.4 live page

## Delivery Record

- 外部行为: partial — the legacy form stays
- 影响面: one file
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: node --test
- 未执行的检查: the value-persist + H0-use step of 2.4

## Deviation Register

- none: no deviation
`)
  card(root, 'card-a', ['change-a'])
  const errors = unrunEvidenceErrors(fs.readFileSync(file, 'utf8'))
  assert.match(errors.join(' '), /names task 2\.4/)
  let archived = false
  assert.throws(
    () => runCloseout(root, {
      id: 'change-a',
      issue: 'card-a',
      close: true,
      review: 'agent',
      reviewer: 'agent',
      note: 'x',
      gateFn: () => ({ ok: false, errors }),
      indexFn: noIndex,
      archiveFn: () => { archived = true },
    }),
    /repository gate failed: .*names task 2\.4/,
  )
  assert.equal(archived, false)
})

test('closeout lane evidence is the content-addressed receipt, not a tasks.md prose claim', () => {
  const text = (impact: string, actual: string, unrun = 'none'): string => `# Tasks

- [x] 1.1 touch shipped code

## Delivery Record

- 外部行为: x
- 影响面: ${impact}
- 验收面: none
- 证据等级: deterministic test
- 失败类: x
- 选层理由: x
- 台阶: 2
- 实际跑了什么: ${actual}
- 证据坐标: x
- 先红检查: x
- 未执行的检查: ${unrun}

## Deviation Register

- none: no deviation
`
  const root = tempRoot()
  try {
    const git = (args: readonly string[]): void => {
      execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], {
        cwd: root,
        stdio: 'ignore',
      })
    }
    git(['init', '-q'])
    write(root, '.gitignore', 'runtime/\n')
    write(root, 'packages/bizsim-pack/src/lib/x.ts', 'export const x = 1\n')
    write(root, 'packages/bizsim-pack/scripts/bsim/x.ts', 'export const y = 1\n')
    write(root, 'tests/lib/run/x.spec.ts', 'export const z = 1\n')
    git(['add', '.'])
    git(['commit', '-q', '-m', 'fixture'])
    const env = { ...process.env }
    delete env.CI
    const check = (tasks: string): string[] => closeoutLaneEvidenceErrors(tasks, { root, env })
    const proseClaim = text('`packages/bizsim-pack/src/lib/x.ts`', '`pnpm test:spec` 1 passed; `pnpm test:e2e` 1 passed')

    // Prose that names both lanes proves nothing: no receipt exists yet.
    assert.match(check(proseClaim).join('; '), /no verified closeout-lane receipt/)
    assert.match(check(text('`packages/bizsim-pack/src/lib/x.ts`', '`pnpm verify` 32 gates PASS')).join('; '), /closeout-lane receipt/)

    assert.equal(recordCommandReceipt(root, 'test:spec', { env }), true)
    assert.match(check(proseClaim).join('; '), /test:e2e/, 'the missing lane is named')
    assert.equal(recordCommandReceipt(root, 'test:e2e', { env }), true)
    assert.deepEqual(check(proseClaim), [])

    // One byte of code changes the codeDigest and expires the lane receipt.
    write(root, 'packages/bizsim-pack/src/lib/x.ts', 'export const x = 2\n')
    assert.match(check(proseClaim).join('; '), /no verified closeout-lane receipt/)
    assert.equal(recordCommandReceipt(root, 'test', { env }), true)
    assert.deepEqual(check(proseClaim), [], 'a full `test` receipt covers both lanes')
    write(root, 'packages/bizsim-pack/src/lib/x.ts', 'export const x = 3\n')

    // CI and --no-cache bypass digest storage; a clean clone must not fail.
    assert.deepEqual(closeoutLaneEvidenceErrors(text('`packages/bizsim-pack/src/lib/x.ts`', ''), { root, env: { ...env, CI: 'true' } }), [])
    assert.deepEqual(closeoutLaneEvidenceErrors(text('`packages/bizsim-pack/src/lib/x.ts`', ''), { root, env, noCache: true }), [])

    // Non-shipped-code changes are exempt, and a docs mention of a code path does not scope the rule.
    assert.deepEqual(check(text('`tests/lib/run/x.spec.ts`', '`pnpm verify` 32 gates PASS')), [])
    assert.deepEqual(
      check(text('`docs/engineering/testing.md` (describes `packages/bizsim-pack/src/lib/x.ts`)', '`pnpm verify` 32 gates PASS')),
      [],
      'a docs path that merely mentions a code path in prose is exempt',
    )
    assert.match(
      check(text('`packages/bizsim-pack/scripts`', '`pnpm verify` 32 gates PASS')).join('; '),
      /closeout-lane receipt/,
      'a bare directory token must scope the pack code rule just like impact reconciliation does',
    )

    // Prove the helper is surfaced through the real change-shape gate.
    const dir = path.join(root, 'openspec/changes/closeout-lane-wiring')
    write(root, 'openspec/changes/closeout-lane-wiring/.openspec.yaml', 'schema: bizsim\nskip_specs: true\nx-schema-rev: 4\n')
    write(root, 'openspec/changes/closeout-lane-wiring/proposal.md', '# Proposal: closeout-lane-wiring\n\n## Why\n\nx\n')
    write(root, 'openspec/changes/closeout-lane-wiring/design.md', '# Design\n')
    write(root, 'openspec/changes/closeout-lane-wiring/tasks.md', text('`packages/bizsim-pack/src/lib/x.ts`', '`pnpm verify` 32 gates PASS'))
    const errors = checkChangeShape(root, dir, { changedFiles: ['packages/bizsim-pack/src/lib/x.ts'], env })
    assert.match(errors.join('; '), /closeout-lane receipt/)

    // What `pnpm verify:closeout` records for a shipped-code change satisfies the gate.
    for (const command of selectCloseoutPlan(['packages/bizsim-pack/src/lib/x.ts']).commands) {
      recordCommandReceipt(root, command.join(' '), { env })
    }
    assert.deepEqual(check(proseClaim), [], 'verify:closeout lane receipts satisfy the closeout gate')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('link-only leaves the card live and records the archived change', () => {
  const root = tempRoot()
  activeChange(root, 'change-a')
  tasks(root, 'change-a')
  const file = card(root, 'card-a', ['change-a'])
  runCloseout(root, {
    id: 'change-a',
    issue: 'card-a',
    close: false,
    gateFn: gateOk,
    indexFn: noIndex,
    archiveFn: (r, id) =>{  archiveChange(r, id) },
  })
  assert.equal(fs.existsSync(file), true)
  assert.match(fs.readFileSync(file, 'utf8'), /^status: 待落地$/m)
  assert.match(fs.readFileSync(file, 'utf8'), /- change: `change-a` \(archived 2026-10-22\)/)
})

test('an open task box refuses the archive', () => {
  const root = tempRoot()
  activeChange(root, 'change-a')
  tasks(root, 'change-a', true)
  card(root, 'card-a', ['change-a'])
  let archived = false
  assert.throws(
    () => runCloseout(root, {
      id: 'change-a',
      issue: 'card-a',
      close: true,
      review: 'agent',
      reviewer: 'agent',
      note: 'x',
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: () => { archived = true },
    }),
    /open task box/,
  )
  assert.equal(archived, false)
})

test('an already archived change still closes the card', () => {
  const root = tempRoot()
  activeChange(root, 'change-a')
  tasks(root, 'change-a')
  card(root, 'card-a', ['change-a'])
  archiveChange(root, 'change-a')
  const result = runCloseout(root, {
    id: 'change-a',
    issue: 'card-a',
    close: true,
    review: 'agent',
    reviewer: 'agent',
    note: 'x',
    gateFn: gateOk,
    indexFn: noIndex,
    archiveFn: () => { throw new Error('must not archive twice') },
  })
  assert.equal(result.closed, true)
  assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/issues/card-a.md')), true)
})

test('--close refuses without itemized AC1..ACn reconciliation or with self-review on a guarded gate card', () => {
  const root = tempRoot()
  activeChange(root, 'change-g', { klass: 'contract' })
  write(root, 'openspec/changes/change-g/.openspec.yaml', 'schema: bizsim\n')
  write(root, 'openspec/changes/change-g/proposal.md', '# Proposal: change-g\n\n## Change Focus\n\n- seam: gate\n\n## Routing\n\n- class: contract\n')
  write(root, 'openspec/changes/change-g/specs/run-gates/spec.md', '## ADDED Requirements\n\n### Requirement: x\n')
  tasks(root, 'change-g')
  write(root, '_backlog/issues/card-g.md', `---
status: 待落地
opened: 2026-11-14
type: Task
---

# Issue: card-g

## 问题与期望结果

x

## 方案与取舍

y

## 验收标准

- **AC1**：first check
- **AC2**：second check

## Change map

- change_count: 1
- changes: \`change-g\`
- why_this_many: one
- not_split_because: one
- landing_order: 1/1
`)

  let archived = false
  assert.throws(
    () => runCloseout(root, {
      id: 'change-g',
      issue: 'card-g',
      close: true,
      review: 'agent',
      reviewer: 'subagent:verifier',
      note: 'AC1: checks/gates/openspec.ts verified (missing AC2)',
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: () => { archived = true },
    }),
    /AC2/,
  )
  assert.equal(archived, false, 'missing AC2 reconciliation must abort before archive')

  assert.throws(
    () => runCloseout(root, {
      id: 'change-g',
      issue: 'card-g',
      close: true,
      review: 'agent',
      reviewer: 'agent',
      note: 'AC1: checks/gates/openspec.ts; AC2: tests/checks/gates/openspec-flow.test.ts',
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: () => { archived = true },
    }),
    /subagent:/,
  )
  assert.equal(archived, false, 'self-review on a guarded gate card must abort before archive')

  const result = runCloseout(root, {
    id: 'change-g',
    issue: 'card-g',
    close: true,
    review: 'agent',
    reviewer: 'subagent:verifier',
    note: 'AC1: checks/gates/openspec.ts; AC2: tests/checks/gates/openspec-flow.test.ts',
    gateFn: gateOk,
    indexFn: noIndex,
    archiveFn: (r, id) =>{  archiveChange(r, id, '2026-11-14') },
  })
  assert.equal(result.closed, true)
})

test('closeout refuses to archive when skip_specs touches src/ or Delivery Record.影响面 mismatches diff', () => {
  const root = tempRoot()
  activeChange(root, 'change-bad', { klass: 'contract' })
  write(root, 'openspec/changes/change-bad/.openspec.yaml', 'schema: bizsim\nskip_specs: true\n')
  write(root, 'openspec/changes/change-bad/tasks.md', '# Tasks\n\n- [x] 1.1 x\n\n## Delivery Record\n\n- 影响面: `checks/gates/openspec.ts`, `packages/bizsim-pack/src/lib/gates/panel.mjs`\n')
  let archived = false
  assert.throws(
    () => runCloseout(root, {
      id: 'change-bad',
      skipSpecs: true,
      changedFiles: ['checks/gates/openspec.ts'],
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: () => { archived = true },
    }),
    /skip_specs.*packages\/bizsim-pack\/src\//,
  )
  assert.equal(archived, false)

  write(root, 'openspec/changes/change-bad/.openspec.yaml', 'schema: bizsim\n')
  assert.throws(
    () => runCloseout(root, {
      id: 'change-bad',
      changedFiles: ['checks/gates/openspec.ts'],
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: () => { archived = true },
    }),
    /untouched.*panel\.mjs/,
  )
  assert.equal(archived, false)
})

test('closeout aborts on structureFn failure and surfaces pack settlement guidance when pack files moved', () => {
  const root = tempRoot()
  activeChange(root, 'change-guard', { klass: 'contract' })
  write(root, 'openspec/specs/cockpit/projection/spec.md', '# Spec\n\n### Requirement: Single host projection store stays read-only and race-safe\n\nOk.\n')
  write(root, 'openspec/changes/change-guard/.openspec.yaml', 'schema: bizsim\nskip_specs: true\nx-conforms-to: "cockpit/projection::Single host projection store stays read-only and race-safe"\n')
  write(root, 'openspec/changes/change-guard/tasks.md', '# Tasks\n\n- [x] 1.1 x\n\n## Delivery Record\n\n- 影响面: `packages/bizsim-pack/src/cockpit/cases.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`\n- 证据坐标: `tests/lib/cockpit/cockpit-cases.e2e.mjs` PASS\n')

  let archived = false
  assert.throws(
    () => runCloseout(root, {
      id: 'change-guard',
      skipSpecs: true,
      changedFiles: ['packages/bizsim-pack/src/cockpit/cases.mjs', 'tests/lib/cockpit/cockpit-cases.e2e.mjs'],
      gateFn: gateOk,
      structureFn: () => ({ ok: false, errors: ['hygiene: suite census drifted'] }),
      indexFn: noIndex,
      archiveFn: () => { archived = true },
    }),
    /hygiene: suite census drifted/,
  )
  assert.equal(archived, false, 'failing structure check must abort before archive')

  const ok = runCloseout(root, {
    id: 'change-guard',
    skipSpecs: true,
    changedFiles: ['packages/bizsim-pack/src/cockpit/cases.mjs', 'tests/lib/cockpit/cockpit-cases.e2e.mjs'],
    gateFn: gateOk,
    structureFn: () => ({ ok: true, errors: [] }),
    indexFn: noIndex,
    archiveFn: (r, id) =>{  archiveChange(r, id, '2026-12-03') },
  })
  assert.match(ok.settlementNotice ?? '', /export-dist/)
  assert.match(ok.settlementNotice ?? '', /test:mutants --record-baseline/)
  assert.match(ok.settlementNotice ?? '', /verify --strict-warnings/)
})

test('Delivery Record 归属文件 narrows a shared-commit change to its own files', () => {
  const record = (manifest: string, impact = '`tools/a.ts`'): string => `# Tasks

- [x] 1.1 touch tools

## Delivery Record

- 外部行为: x
- 影响面: ${impact}
- 验收面: L0
- 证据等级: deterministic test
- 失败类: x
- 选层理由: x
- 台阶: 2
- 实际跑了什么: pnpm verify 32 gates PASS
- 证据坐标: x
- 先红检查: x
- 未执行的检查: none
- 归属文件: ${manifest}

## Deviation Register

- none: no deviation
`
  const changed = ['tools/a.ts', 'tools/b.ts']
  assert.match(
    impactReconciliationErrors(record(''), changed).join('; '),
    /omits modified core file `tools\/b\.ts`/,
    'without the manifest the union diff makes the change look like it omitted tools/b.ts',
  )
  const manifest = changeFileManifest(record('`tools/a.ts`'), changed)
  assert.deepEqual(manifest.errors, [])
  assert.deepEqual(manifest.files, ['tools/a.ts'])
  assert.deepEqual(impactReconciliationErrors(record('`tools/a.ts`'), manifest.files), [])
  assert.match(
    changeFileManifest(record('`tools/a.ts`, `tools/ghost.ts`'), changed).errors.join('; '),
    /not in this change's git diff/,
  )

  const root = tempRoot()
  try {
    const dir = path.join(root, 'openspec/changes/ch-shared')
    write(root, 'openspec/changes/ch-shared/.openspec.yaml', 'schema: bizsim\nskip_specs: true\nx-schema-rev: 4\n')
    write(root, 'openspec/changes/ch-shared/proposal.md', '# Proposal: ch-shared\n\n## Why\n\nx\n')
    write(root, 'openspec/changes/ch-shared/design.md', '# Design\n')
    write(root, 'openspec/changes/ch-shared/tasks.md', record('`tools/a.ts`'))
    const errors = checkChangeShape(ROOT, dir, { changedFiles: changed })
    assert.equal(errors.some(error => /omits modified core file/.test(error)), false, errors.join('; '))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('closeout accepts a shared-commit change that names its own files via 归属文件', () => {
  const root = tempRoot()
  activeChange(root, 'change-shared')
  write(root, 'openspec/changes/change-shared/tasks.md', `# Tasks

- [x] 1.1 touch tools

## Delivery Record

- 影响面: \`tools/a.ts\`
- 归属文件: \`tools/a.ts\`
`)
  card(root, 'card-shared', ['change-shared'])
  let archived = false
  const result = runCloseout(root, {
    id: 'change-shared',
    issue: 'card-shared',
    close: true,
    review: 'agent',
    reviewer: 'agent',
    note: 'reviewed',
    changedFiles: ['tools/a.ts', 'tools/b.ts'],
    gateFn: gateOk,
    indexFn: noIndex,
    archiveFn: (r, id) => {
      archived = true
      archiveChange(r, id)
    },
  })
  assert.equal(result.closed, true)
  assert.equal(archived, true)
})

test('an archived card does not close out a nonexistent change id', () => {
  const root = tempRoot()
  activeChange(root, 'change-a')
  tasks(root, 'change-a')
  archiveChange(root, 'change-a')
  write(root, '_backlog/_archive/bugs/BUG-1-archived.md', `---
status: 已修
opened: 2026-12-21
severity: P1
fix: change-a
---

# BUG-1: archived card

## 症状

x
`)
  let gateCalls = 0
  assert.throws(
    () => runCloseout(root, {
      id: 'no-such-change-xyz',
      issue: 'BUG-1-archived',
      close: true,
      review: 'skipped',
      note: 'probe',
      gateFn: () => {
        gateCalls += 1
        return { ok: true, errors: [] }
      },
      indexFn: noIndex,
      archiveFn: () => { throw new Error('must not archive a nonexistent change') },
    }),
    /change not found: no-such-change-xyz/,
  )
  assert.equal(gateCalls, 0, 'a missing change id must be refused before any gate runs')
  assert.equal(fs.existsSync(path.join(root, '_backlog/_archive/bugs/BUG-1-archived.md')), true)
})

test('an archived card closes only the change its fix names', () => {
  const root = tempRoot()
  for (const id of ['change-a', 'change-b']) {
    activeChange(root, id)
    tasks(root, id)
    archiveChange(root, id)
  }
  write(root, '_backlog/_archive/bugs/BUG-1-archived.md', `---
status: 已修
opened: 2026-12-21
severity: P1
fix: change-a
---

# BUG-1: archived card

## 症状

x
`)
  let gateCalls = 0
  assert.throws(
    () => runCloseout(root, {
      id: 'change-b',
      issue: 'BUG-1-archived',
      close: true,
      review: 'skipped',
      note: 'probe',
      gateFn: () => {
        gateCalls += 1
        return { ok: true, errors: [] }
      },
      indexFn: noIndex,
      archiveFn: () => { throw new Error('must not archive an unrelated change') },
    }),
    /not the change named by the card/,
  )
  assert.equal(gateCalls, 0)
})

test('a link-only --issue refuses an archived card', () => {
  const root = tempRoot()
  for (const id of ['change-a', 'change-b']) {
    activeChange(root, id)
    tasks(root, id)
    archiveChange(root, id)
  }
  const file = write(root, '_backlog/_archive/bugs/BUG-1-archived.md', `---
status: 已修
opened: 2026-12-21
severity: P1
fix: change-a
---

# BUG-1: archived card

## 症状

x
`)
  const before = fs.readFileSync(file, 'utf8')
  let gateCalls = 0
  assert.throws(
    () => runCloseout(root, {
      id: 'change-b',
      issue: 'BUG-1-archived',
      close: false,
      gateFn: () => {
        gateCalls += 1
        return { ok: true, errors: [] }
      },
      indexFn: noIndex,
      archiveFn: () => { throw new Error('must not touch archived history') },
    }),
    /archived/,
  )
  assert.equal(gateCalls, 0, 'an archived card is refused before any gate or archive work')
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'the archived card must keep its original fix: change-a')
  assert.throws(
    () => linkCard(root, { id: 'BUG-1-archived', change: 'change-b', date: '2026-12-21' }),
    /archived/,
  )
  assert.equal(fs.readFileSync(file, 'utf8'), before, 'linkCard must never rewrite an archived card')
})

test('resolveChangeModifiedFiles excludes foreign untracked files under includeUntracked: false and committed scope', async () => {
  const { execFileSync } = await import('node:child_process')
  const { resolveChangeModifiedFiles } = await import('../../../tools/backlog/card.ts')
  const root = tempRoot()
  execFileSync('git', ['init', '-q'], { cwd: root })
  execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: root })
  execFileSync('git', ['config', 'user.name', 'tester'], { cwd: root })
  write(root, 'openspec/changes/ch1/.openspec.yaml', 'schema: bizsim\n')
  write(root, 'tools/a.ts', 'export const a = 1\n')
  execFileSync('git', ['add', '.'], { cwd: root })
  execFileSync('git', ['commit', '-q', '-m', 'open ch1'], { cwd: root })
  write(root, 'tools/tracked-dirty.ts', 'export const dirty = 1\n')
  execFileSync('git', ['add', 'tools/tracked-dirty.ts'], { cwd: root })
  execFileSync('git', ['commit', '-q', '-m', 'track second'], { cwd: root })
  write(root, 'tools/tracked-dirty.ts', 'export const dirty = 2\n')
  write(root, 'tests/lib/zz-foreign-untracked.spec.ts', 'export {}\n')

  const changeDir = path.join(root, 'openspec/changes/ch1')
  const all = resolveChangeModifiedFiles(root, changeDir) ?? []
  assert.ok(all.includes('tests/lib/zz-foreign-untracked.spec.ts'), 'default scope still sees untracked files')
  const noUntracked = resolveChangeModifiedFiles(root, changeDir, { includeUntracked: false }) ?? []
  assert.equal(noUntracked.includes('tests/lib/zz-foreign-untracked.spec.ts'), false)
  assert.ok(noUntracked.includes('tools/a.ts'))

  const prev = process.env.BSIM_CHANGE_SCOPE
  process.env.BSIM_CHANGE_SCOPE = 'committed'
  try {
    const committed = resolveChangeModifiedFiles(root, changeDir) ?? []
    assert.equal(committed.includes('tests/lib/zz-foreign-untracked.spec.ts'), false)
    assert.equal(committed.includes('tools/tracked-dirty.ts'), true, 'committed change history stays included')
    assert.ok(committed.includes('tools/a.ts'))

    write(root, 'tools/uncommitted-tracked-edit.ts', 'export const x = 1\n')
    execFileSync('git', ['add', 'tools/uncommitted-tracked-edit.ts'], { cwd: root })
    execFileSync('git', ['commit', '-q', '-m', 'track third'], { cwd: root })
    write(root, 'tools/uncommitted-tracked-edit.ts', 'export const x = 2\n')
    const committed2 = resolveChangeModifiedFiles(root, changeDir) ?? []
    assert.equal(committed2.includes('tests/lib/zz-foreign-untracked.spec.ts'), false)

    // Verify dirty-only file never leaks under committed scope.
    write(root, 'tools/already-tracked.ts', 'export const base = 1\n')
    execFileSync('git', ['add', 'tools/already-tracked.ts'], { cwd: root })
    const foreignRoot = tempRoot()
    execFileSync('git', ['init', '-q'], { cwd: foreignRoot })
    execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: foreignRoot })
    execFileSync('git', ['config', 'user.name', 'tester'], { cwd: foreignRoot })
    write(foreignRoot, 'tools/base.ts', 'export const base = 1\n')
    execFileSync('git', ['add', '.'], { cwd: foreignRoot })
    execFileSync('git', ['commit', '-q', '-m', 'base'], { cwd: foreignRoot })
    write(foreignRoot, 'openspec/changes/ch2/.openspec.yaml', 'schema: bizsim\n')
    write(foreignRoot, 'tools/mine.ts', 'export const m = 1\n')
    execFileSync('git', ['add', '.'], { cwd: foreignRoot })
    execFileSync('git', ['commit', '-q', '-m', 'ch2'], { cwd: foreignRoot })
    write(foreignRoot, 'tools/base.ts', 'export const base = 2\n')
    write(foreignRoot, 'tests/lib/foreign-wip.spec.ts', 'export {}\n')
    const scoped = resolveChangeModifiedFiles(foreignRoot, path.join(foreignRoot, 'openspec/changes/ch2')) ?? []
    assert.deepEqual(scoped.sort(), ['openspec/changes/ch2/.openspec.yaml', 'tools/mine.ts'])
  } finally {
    if (prev === undefined) delete process.env.BSIM_CHANGE_SCOPE
    else process.env.BSIM_CHANGE_SCOPE = prev
  }
})

test('isolatedWorktreeName stays within 64 chars for long change IDs and archive-change scopes checkOpenSpec', async () => {
  const { isolatedWorktreeName } = await import('../../../tools/openspec/archive-change.ts')
  const longId = 'adaptive-brief-commercial-terms-and-typed-toolviews'
  const built = isolatedWorktreeName(longId, 123456)
  assert.ok(built.length <= 64, `expected <= 64 chars, got ${built.length}: ${built}`)
  assert.match(built, /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/)

  const src = fs.readFileSync(path.join(ROOT, 'tools/openspec/archive-change.ts'), 'utf8')
  assert.match(src, /\[--isolated\]/, 'usage must advertise --isolated')
  assert.match(src, /process\.env\.BSIM_CHANGE_SCOPE = 'committed'/, 'isolated archive must scope checkOpenSpec via BSIM_CHANGE_SCOPE=committed')
  assert.match(src, /createWorktree\(root, isolatedName, \{ ref: 'HEAD' \}\)/, 'isolated archive must create a clean HEAD worktree')
  assert.match(src, /assertDocMapsGreen\(\{ root: guardRoot \}\)/, 'map-guard must run against the isolated guardRoot')
  assert.match(src, /cleanWorktree\(root, isolatedName\)/, 'isolated archive must clean up the worktree in finally')
})

test('closeout() enforces the review binding on the shared openspec:archive path for new changes', () => {
  const root = tempRoot()
  try {
    write(root, 'openspec/changes/new-change/.openspec.yaml', 'schema: bizsim\ncreated: 2026-12-27\n')
    write(root, 'openspec/changes/new-change/tasks.md', '# Tasks\n\n- [x] 1.1 x\n')
    let archived = false
    assert.throws(
      () => runCloseout(root, {
        id: 'new-change',
        gateFn: gateOk,
        indexFn: noIndex,
        archiveFn: () => { archived = true },
      }),
      /missing review binding/,
    )
    assert.equal(archived, false)

    write(root, 'openspec/changes/old-change/.openspec.yaml', 'schema: bizsim\ncreated: 2026-12-26\n')
    write(root, 'openspec/changes/old-change/tasks.md', '# Tasks\n\n- [x] 1.1 x\n')
    const oldResult = runCloseout(root, {
      id: 'old-change',
      gateFn: gateOk,
      indexFn: noIndex,
      archiveFn: () => { archived = true },
    })
    assert.equal(oldResult.id, 'old-change')
    assert.equal(archived, true, 'a pre-cutoff change without a binding stays grandfathered')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
