import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import { repoRoot, resolveChange } from '../../../checks/gates/lib.ts'
import { checkOpenSpec, removedRequirementErrors } from '../../../checks/gates/openspec.ts'
import { changeFacts } from '../../../tools/backlog/card.ts'
import { closeout } from '../../../tools/openspec/archive-change.ts'
import { runGcCli, runOpenspecGc } from '../../../tools/openspec/gc.ts'
import {
  OPENSPEC_LEDGER_REL,
  createEmptyOpenspecLedger,
  extractRetiredRequirementsFromChange,
  findPrunedChangeCollision,
  openspecArchiveLedgerErrors,
  readOpenspecLedger,
  writeOpenspecLedger,
} from '../../../tools/openspec/archive-ledger.ts'

const REPO = repoRoot()
const SHA_A = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'

function write(root: string, rel: string, content: string): string {
  const full = path.join(root, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, content, 'utf8')
  return full
}

function initGit(root: string): string {
  execFileSync('git', ['init', '-q'], { cwd: root })
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: root })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: root })
  execFileSync('git', ['add', '-A'], { cwd: root })
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: root })
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
}

function commitAll(root: string, msg: string): string {
  execFileSync('git', ['add', '-A'], { cwd: root })
  execFileSync('git', ['commit', '-q', '-m', msg], { cwd: root })
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
}

function minimalArchiveFixture(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-openspec-gc-'))
  fs.mkdirSync(path.join(root, 'openspec/changes/archive'), { recursive: true })
  write(root, 'openspec/changes/archive/README.md', '# Archive\n')
  return root
}

test('openspecArchiveLedgerErrors rejects symlink archive, bucket subdirs, malformed ledger, HEAD deletion, monotonic regression, and disk overlap', () => {
  const symlinkRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-openspec-sym-'))
  try {
    fs.mkdirSync(path.join(symlinkRoot, 'real-archive'), { recursive: true })
    fs.mkdirSync(path.join(symlinkRoot, 'openspec/changes'), { recursive: true })
    fs.symlinkSync(path.join(symlinkRoot, 'real-archive'), path.join(symlinkRoot, 'openspec/changes/archive'), 'dir')
    assert.match(openspecArchiveLedgerErrors(symlinkRoot).join('; '), /symlink/)
  } finally {
    fs.rmSync(symlinkRoot, { recursive: true, force: true })
  }

  const root = minimalArchiveFixture()
  try {
    fs.mkdirSync(path.join(root, 'openspec/changes/archive/_cold'), { recursive: true })
    assert.match(openspecArchiveLedgerErrors(root).join('; '), /forbidden.*_cold/)
    fs.rmSync(path.join(root, 'openspec/changes/archive/_cold'), { recursive: true, force: true })

    fs.mkdirSync(path.join(root, 'openspec/changes/archive/2026-11'), { recursive: true })
    assert.match(openspecArchiveLedgerErrors(root).join('; '), /forbidden.*2026-11/)
    fs.rmSync(path.join(root, 'openspec/changes/archive/2026-11'), { recursive: true, force: true })

    fs.mkdirSync(path.join(root, 'openspec/changes/archive/2026-10-22-target'), { recursive: true })
    fs.symlinkSync(
      path.join(root, 'openspec/changes/archive/2026-10-22-target'),
      path.join(root, 'openspec/changes/archive/2026-10-22-link'),
      'dir',
    )
    assert.match(openspecArchiveLedgerErrors(root).join('; '), /2026-10-22-link.*symlink/)
    fs.rmSync(path.join(root, 'openspec/changes/archive/2026-10-22-link'), { force: true })
    fs.rmSync(path.join(root, 'openspec/changes/archive/2026-10-22-target'), { recursive: true, force: true })

    const baseSha = initGit(root)
    const ledger = createEmptyOpenspecLedger()
    ledger.epochs.push({
      id: '2026-12-13-01',
      date: '2026-12-13',
      parentSha: baseSha,
      fromDate: '2026-10-22',
      toDate: '2026-10-24',
      count: 1,
    })
    ledger.retiredRequirements['run/gates'] = {
      removed: ['Legacy gate rule'],
      renamedFrom: ['Old gate rule'],
    }
    ledger.coveredRedirects = ['checks/build/old.mjs']
    ledger.prunedChanges['2026-10-22-sealed-one'] = {
      epoch: '2026-12-13-01',
      class: 'contract',
      skipSpecs: false,
      hasDelta: true,
      guarded: true,
    }
    writeOpenspecLedger(root, ledger)
    assert.deepEqual(openspecArchiveLedgerErrors(root), [])
    commitAll(root, 'seal epoch 1')

    // Mutating sealed metadata or dropping coveredRedirects fails monotonic guard against HEAD.
    const mutatedMeta = structuredClone(ledger)
    mutatedMeta.prunedChanges['2026-10-22-sealed-one']!.guarded = false
    mutatedMeta.coveredRedirects = []
    writeOpenspecLedger(root, mutatedMeta)
    const metaErrs = openspecArchiveLedgerErrors(root).join('; ')
    assert.match(metaErrs, /prunedChanges\[2026-10-22-sealed-one\].*diverged/)
    assert.match(metaErrs, /coveredRedirects lost/)

    // Deleting committed ledger.json fails closed against Git HEAD.
    fs.rmSync(path.join(root, OPENSPEC_LEDGER_REL))
    assert.match(openspecArchiveLedgerErrors(root).join('; '), /missing cold ledger/)

    // Restoring and shrinking prunedChanges / epochs / retiredRequirements fails monotonic check.
    const shrunk = createEmptyOpenspecLedger()
    writeOpenspecLedger(root, shrunk)
    const errs = openspecArchiveLedgerErrors(root).join('; ')
    assert.match(errs, /prunedChanges lost previously sealed change 2026-10-22-sealed-one/)
    assert.match(errs, /epochs count shrunk/)
    assert.match(errs, /retiredRequirements lost/)

    // Restoring ledger while leaving pruned directory on disk fails disjointness.
    writeOpenspecLedger(root, ledger)
    fs.mkdirSync(path.join(root, 'openspec/changes/archive/2026-10-22-sealed-one'), { recursive: true })
    assert.match(openspecArchiveLedgerErrors(root).join('; '), /still exists on disk/)

    // Epoch count mismatch fails shape check.
    fs.rmSync(path.join(root, 'openspec/changes/archive/2026-10-22-sealed-one'), { recursive: true, force: true })
    const badCount = structuredClone(ledger)
    badCount.epochs[0]!.count = 2
    writeOpenspecLedger(root, badCount)
    assert.match(openspecArchiveLedgerErrors(root).join('; '), /count/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('removedRequirementErrors enforces retiredRequirements from ledger identically to on-disk delta files', () => {
  const root = minimalArchiveFixture()
  try {
    write(root, 'openspec/specs/run/gates/spec.md', '### Requirement: Old gate rule\n\nSHALL hold.\n')
    write(root, 'openspec/specs/retired-cap/spec.md', '### Requirement: Retired cap rule\n\nSHALL hold.\n')

    const ledger = createEmptyOpenspecLedger()
    ledger.epochs.push({
      id: '2026-12-13-01',
      date: '2026-12-13',
      parentSha: SHA_A,
      fromDate: '2026-10-22',
      toDate: '2026-10-22',
      count: 1,
    })
    ledger.prunedChanges['2026-10-22-old-change'] = {
      epoch: '2026-12-13-01',
      class: 'contract',
      skipSpecs: false,
      hasDelta: true,
      guarded: false,
    }
    ledger.retiredRequirements['run/gates'] = {
      removed: ['Active missing rule'],
      renamedFrom: ['Old gate rule'],
    }
    ledger.retiredRequirements['gone-cap'] = {
      removed: ['Gone rule'],
      renamedFrom: [],
    }
    writeOpenspecLedger(root, ledger)

    const errors = removedRequirementErrors(root)
    assert.equal(errors.length, 1, errors.join('; '))
    assert.match(errors[0] ?? '', /Old gate rule.*run\/gates\/spec\.md/)

    // Resurrecting a removed requirement triggers error too.
    write(root, 'openspec/specs/run/gates/spec.md', '### Requirement: Active missing rule\n\n### Requirement: Old gate rule\n')
    const both = removedRequirementErrors(root)
    assert.equal(both.length, 2)

    // Helper extracts both REMOVED and RENAMED FROM accurately.
    write(
      root,
      'openspec/changes/archive/2026-11-01-sample/specs/run/gates/spec.md',
      [
        '## REMOVED Requirements',
        '',
        '### Requirement: Dropped rule',
        '',
        '## RENAMED Requirements',
        '',
        '- FROM: `### Requirement: Old title`',
        '- TO: `New title`',
        '',
      ].join('\n'),
    )
    const extracted = extractRetiredRequirementsFromChange(path.join(root, 'openspec/changes/archive/2026-11-01-sample'))
    assert.deepEqual([...(extracted['run/gates']?.removed ?? [])], ['Dropped rule'])
    assert.deepEqual([...(extracted['run/gates']?.renamedFrom ?? [])], ['Old title'])
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('resolveChange and changeFacts transparently resolve sealed changes from ledger.json', () => {
  const root = minimalArchiveFixture()
  try {
    const ledger = createEmptyOpenspecLedger()
    ledger.epochs.push({
      id: '2026-12-13-01',
      date: '2026-12-13',
      parentSha: SHA_A,
      fromDate: '2026-10-28',
      toDate: '2026-10-28',
      count: 1,
    })
    ledger.prunedChanges['2026-10-28-sealed-gate'] = {
      epoch: '2026-12-13-01',
      class: 'contract',
      skipSpecs: true,
      hasDelta: false,
      guarded: true,
    }
    writeOpenspecLedger(root, ledger)
    const roundtrip = readOpenspecLedger(root)
    assert.ok(roundtrip)
    assert.equal(roundtrip.prunedChanges['2026-10-28-sealed-gate']?.guarded, true)

    const byStem = resolveChange(root, 'sealed-gate')
    assert.ok(byStem)
    assert.equal(byStem.archived, true)
    assert.equal(byStem.pruned, true)
    assert.equal(byStem.name, '2026-10-28-sealed-gate')
    assert.equal(byStem.date, '2026-10-28')

    const facts = changeFacts(root, 'sealed-gate')
    assert.equal(facts.found, true)
    if (facts.found) {
      assert.equal(facts.archived, true)
      assert.equal(facts.class, 'contract')
      assert.equal(facts.skipSpecs, true)
      assert.equal(facts.hasDelta, false)
      assert.equal(facts.independentReviewRequired, true)
      assert.equal(facts.malformed, false)
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('#2277 collision guard blocks new-change and closeout when a sealed change shares the stem', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-openspec-collide-'))
  try {
    fs.cpSync(path.join(REPO, 'checks'), path.join(root, 'checks'), { recursive: true })
    fs.cpSync(path.join(REPO, 'tools'), path.join(root, 'tools'), { recursive: true })
    fs.cpSync(path.join(REPO, 'probes/analyze'), path.join(root, 'probes/analyze'), { recursive: true })
    fs.cpSync(path.join(REPO, 'openspec/schemas'), path.join(root, 'openspec/schemas'), { recursive: true })
    fs.copyFileSync(path.join(REPO, 'openspec/config.yaml'), path.join(root, 'openspec/config.yaml'))
    fs.symlinkSync(path.join(REPO, 'node_modules'), path.join(root, 'node_modules'), 'dir')

    const ledger = createEmptyOpenspecLedger()
    ledger.epochs.push({
      id: '2026-12-13-01',
      date: '2026-12-13',
      parentSha: SHA_A,
      fromDate: '2026-10-22',
      toDate: '2026-10-22',
      count: 1,
    })
    ledger.prunedChanges['2026-10-22-client-cockpit'] = {
      epoch: '2026-12-13-01',
      class: 'contract',
      skipSpecs: false,
      hasDelta: true,
      guarded: false,
    }
    writeOpenspecLedger(root, ledger)
    assert.equal(findPrunedChangeCollision(ledger, 'client-cockpit', '2026-12-13'), '2026-10-22-client-cockpit')

    assert.throws(
      () => execFileSync(process.execPath, ['tools/openspec/new-change.ts', 'client-cockpit', '--no-issue', '--no-spec'], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
      (error: unknown) => {
        const stderr = error !== null && typeof error === 'object' && 'stderr' in error ? String(error.stderr) : ''
        return /2026-10-22-client-cockpit/.test(stderr)
      },
    )
    assert.equal(fs.existsSync(path.join(root, 'openspec/changes/client-cockpit')), false)

    // Pre-existing active change colliding with sealed archive is also blocked on closeout().
    write(root, 'openspec/changes/client-cockpit/proposal.md', '# Proposal: client-cockpit\n\n## Routing\n\n- class: contract\n')
    write(root, 'openspec/changes/client-cockpit/tasks.md', '# Tasks\n\n- [x] 1.1 done\n')
    let archivedCalled = false
    assert.throws(
      () => closeout(root, {
        id: 'client-cockpit',
        skipSpecs: true,
        gateFn: () => ({ ok: true, errors: [] }),
        structureFn: () => ({ ok: true, errors: [] }),
        indexFn: () => {},
        archiveFn: () => { archivedCalled = true },
      }),
      /2026-10-22-client-cockpit/,
    )
    assert.equal(archivedCalled, false)

    // Corrupt/merge-conflicted ledger.json must fail closed in both new-change and closeout (#2277).
    write(root, OPENSPEC_LEDGER_REL, '{corrupt json')
    assert.throws(
      () => execFileSync(process.execPath, ['tools/openspec/new-change.ts', 'brand-new', '--no-issue', '--no-spec'], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
      (error: unknown) => {
        const stderr = error !== null && typeof error === 'object' && 'stderr' in error ? String(error.stderr) : ''
        return /ledger\.json is invalid/.test(stderr)
      },
    )
    assert.throws(
      () => closeout(root, {
        id: 'client-cockpit',
        skipSpecs: true,
        gateFn: () => ({ ok: true, errors: [] }),
        structureFn: () => ({ ok: true, errors: [] }),
        indexFn: () => {},
        archiveFn: () => { archivedCalled = true },
      }),
      /ledger\.json is invalid/,
    )
    assert.equal(archivedCalled, false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

function buildGcRepo(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-openspec-gc-run-'))
  write(root, 'docs/README.md', '# Docs\n')
  write(
    root,
    'docs/reference/surface-redirects.md',
    '# Redirects\n\n## Redirects\n\n| Retired path | Current path |\n|---|---|\n| `checks/build/` | `tools/build/` |\n',
  )
  write(
    root,
    'openspec/rejected/run.md',
    '# Rejected: run\n\n## Scope\n\nScope.\n\n## Active\n\n- none\n\n## Superseded\n\n- none\n',
  )
  write(root, 'openspec/specs/run/gates/spec.md', '### Requirement: Surviving gate\n\nSHALL hold.\n')
  write(root, 'openspec/changes/archive/README.md', '# Archived\n')
  write(root, 'openspec/changes/archive/STATUS.md', '# Status\n\n## Load-bearing history — do not move\n\n- `2026-10-22-one` — critical\n')

  const makeArchived = (dirName: string, extra?: { retired?: string; redirect?: string }): void => {
    write(root, `openspec/changes/archive/${dirName}/.openspec.yaml`, 'schema: bizsim\nskip_specs: false\n')
    write(
      root,
      `openspec/changes/archive/${dirName}/proposal.md`,
      `# Proposal: ${dirName}\n\n## Why\n\nwhy ${dirName}\n\n## Routing\n\n- class: contract\n\n## Change Focus\n\n- seam: ${extra?.retired ? 'gate' : 'config'}\n`,
    )
    write(
      root,
      `openspec/changes/archive/${dirName}/tasks.md`,
      [
        '# Tasks',
        '',
        '- [x] 1.1 done',
        '',
        '## Delivery Record',
        '',
        '- 外部行为: ok',
        `- 影响面: ${extra?.redirect ? `\`${extra.redirect}\`` : 'one module'}`,
        '- 实际跑了什么: `pnpm verify`',
        '- 未执行的检查: none',
        '',
      ].join('\n'),
    )
    if (extra?.retired) {
      write(
        root,
        `openspec/changes/archive/${dirName}/specs/run/gates/spec.md`,
        `## REMOVED Requirements\n\n### Requirement: ${extra.retired}\n\nRemoved.\n`,
      )
    }
  }

  makeArchived('2026-10-22-one', { retired: 'Retired old gate', redirect: 'checks/build/old.mjs' })
  makeArchived('2026-10-24-two')
  makeArchived('2026-12-10-three')
  write(
    root,
    'openspec/changes/archive/INDEX.md',
    [
      '# Archive index',
      '',
      '> Generated by `pnpm openspec:index`',
      '',
      '| Change | Date | Capabilities | Added | Modified | Removed | Why | Rejected |',
      '|---|---|---|---|---|---|---|---|',
    ].join('\n'),
  )
  initGit(root)
  return root
}

test('openspec:gc defaults to dry-run and enforces all 5 fail-closed guards before git rm', () => {
  const root = buildGcRepo()
  try {
    // Default dry-run writes nothing.
    const dry = runOpenspecGc(root, { keep: 1, now: '2026-12-13' })
    assert.equal(dry.mode, 'dry-run')
    assert.equal(dry.candidates.length, 2)
    assert.equal(fs.existsSync(path.join(root, OPENSPEC_LEDGER_REL)), false)
    assert.equal(fs.existsSync(path.join(root, 'openspec/changes/archive/2026-10-22-one')), true)

    // Guard 1: active backlog card reference blocks GC.
    write(
      root,
      '_backlog/issues/2026-12-13-live-ref.md',
      '---\nstatus: 待落地\nopened: 2026-12-13\ntype: Task\n---\n\n# Issue\n\nSee `2026-10-22-one`.\n\n## Change map\n\n- change_count: 1\n- changes: `2026-10-22-one`\n- why_this_many: one\n- not_split_because: one\n- landing_order: 1/1\n',
    )
    assert.throws(() => runOpenspecGc(root, { apply: true, keep: 1, now: '2026-12-13' }), /2026-10-22-one.*2026-12-13-live-ref/)
    fs.rmSync(path.join(root, '_backlog/issues/2026-12-13-live-ref.md'))

    // Guard 1b: active openspec change reference blocks GC.
    write(root, 'openspec/changes/active-change/proposal.md', '# Proposal\n\nDepends on `2026-10-24-two`.\n')
    assert.throws(() => runOpenspecGc(root, { apply: true, keep: 1, now: '2026-12-13' }), /2026-10-24-two.*active-change/)
    fs.rmSync(path.join(root, 'openspec/changes/active-change'), { recursive: true, force: true })

    // Guard 2: live Markdown link (including top-level archive docs like STATUS.md) blocks GC.
    write(root, 'docs/live-link.md', '# Doc\n\nSee [old](../openspec/changes/archive/2026-10-22-one/proposal.md).\n')
    assert.throws(() => runOpenspecGc(root, { apply: true, keep: 1, now: '2026-12-13' }), /2026-10-22-one.*live-link\.md/)
    fs.rmSync(path.join(root, 'docs/live-link.md'))

    const prevStatus = fs.readFileSync(path.join(root, 'openspec/changes/archive/STATUS.md'), 'utf8')
    write(root, 'openspec/changes/archive/STATUS.md', `${prevStatus}\n- [ref](2026-10-24-two/proposal.md)\n`)
    assert.throws(() => runOpenspecGc(root, { apply: true, keep: 1, now: '2026-12-13' }), /2026-10-24-two.*STATUS\.md/)
    write(root, 'openspec/changes/archive/STATUS.md', prevStatus)

    // Guard 3: pre-flight audit/status failure blocks GC.
    write(root, 'openspec/changes/archive/2026-10-22-one/tasks.md', '# Tasks\n\n- [ ] 1.1 open box\n')
    assert.throws(() => runOpenspecGc(root, { apply: true, keep: 1, now: '2026-12-13' }), /open task box/)
    execFileSync('git', ['checkout', '--', 'openspec/changes/archive/2026-10-22-one/tasks.md'], { cwd: root })

    // Guard 4a: dirty/untracked file in candidate dir blocks GC.
    write(root, 'openspec/changes/archive/2026-10-24-two/extra.md', 'uncommitted\n')
    assert.throws(() => runOpenspecGc(root, { apply: true, keep: 1, now: '2026-12-13' }), /uncommitted|dirty/i)
    fs.rmSync(path.join(root, 'openspec/changes/archive/2026-10-24-two/extra.md'))

    // Clean --apply seals ledger, removes old dirs, updates INDEX.md, and passes archive-status + ledger gate.
    const applied = runOpenspecGc(root, { apply: true, keep: 1, releaseTag: '0.6.2', now: '2026-12-13' })
    assert.equal(applied.mode, 'apply')
    assert.deepEqual(applied.pruned, ['2026-10-22-one', '2026-10-24-two'])
    assert.equal(fs.existsSync(path.join(root, 'openspec/changes/archive/2026-10-22-one')), false)
    assert.equal(fs.existsSync(path.join(root, 'openspec/changes/archive/2026-10-24-two')), false)
    assert.equal(fs.existsSync(path.join(root, 'openspec/changes/archive/2026-12-10-three')), true)
    assert.equal(fs.lstatSync(path.join(root, 'openspec/changes/archive')).isSymbolicLink(), false)

    const ledger = readOpenspecLedger(root)
    assert.ok(ledger)
    assert.equal(ledger.epochs.length, 1)
    assert.equal(ledger.epochs[0]?.releaseTag, '0.6.2')
    assert.deepEqual(ledger.retiredRequirements['run/gates']?.removed, ['Retired old gate'])
    assert.deepEqual(ledger.coveredRedirects, ['checks/build/old.mjs'])
    assert.equal(ledger.prunedChanges['2026-10-22-one']?.guarded, true)
    assert.deepEqual(openspecArchiveLedgerErrors(root), [])

    const indexText = fs.readFileSync(path.join(root, 'openspec/changes/archive/INDEX.md'), 'utf8')
    assert.match(indexText, /## Sealed epochs/)
    assert.match(indexText, /2026-12-10-three/)
    assert.doesNotMatch(indexText, /\| \[2026-10-22-one\]/)

    // Guard 5: repeat --apply is 0-op idempotent.
    const repeat = runOpenspecGc(root, { apply: true, keep: 1, now: '2026-12-13' })
    assert.equal(repeat.pruned.length, 0)
    assert.equal(readOpenspecLedger(root)?.epochs.length, 1)

    // CLI usage, --json, --help, and bad flag codes.
    const out: string[] = []
    const err: string[] = []
    const io = { stdout: { write: (s: string) => out.push(s) }, stderr: { write: (s: string) => err.push(s) } }
    assert.equal(runGcCli(['--help'], io, root), 0)
    assert.equal(runGcCli(['--dry-run', '--keep', '1', '--json'], io, root), 0)
    assert.match(out.join(''), /"mode":\s*"dry-run"/)
    assert.equal(runGcCli(['--keep', '0'], io, root), 2)
    assert.equal(runGcCli(['--now', '2026-02-31'], io, root), 2)
    assert.equal(runGcCli(['--unknown'], io, root), 2)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('checkOpenSpec warns when openspec/changes/archive exceeds 100 directories', () => {
  const root = minimalArchiveFixture()
  try {
    for (let i = 1; i <= 101; i += 1) {
      const tag = String(i).padStart(3, '0')
      fs.mkdirSync(path.join(root, `openspec/changes/archive/2026-11-01-item-${tag}`), { recursive: true })
    }
    const res = checkOpenSpec(root)
    assert.ok(
      res.warnings.some(w => w.includes('openspec/changes/archive has 101 directories')),
      `expected capacity warning, got ${JSON.stringify(res.warnings)}`,
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

