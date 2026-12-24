import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { computeCloseoutDigests } from '../../../tools/dev/closeout-receipt.ts'
import { patchPaths, writeProveRedMutation } from '../../../tools/backlog/prove-red.ts'
import { redGreenEvidence } from '../../../tools/backlog/card.ts'
import { isValidProveRedNote } from '../../../tools/openspec/archive-change.ts'
import { inspectCloseout } from '../../../tools/openspec/closeout.ts'

function git(cwd: string, args: readonly string[]): void {
  const result = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`)
}

function write(root: string, rel: string, text: string): void {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
  fs.writeFileSync(path.join(root, rel), text, 'utf8')
}

function makeRepo(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r8-closeout-proof-'))
  git(root, ['init', '-q'])
  write(root, 'packages/bizsim-pack/src/app.ts', 'export const v = 1\n')
  write(root, 'docs/guide.md', '# Guide\n')
  write(root, 'openspec/triggers.md', '# Triggers\n')
  write(root, '.gitignore', 'runtime/\npackages/bizsim-pack/lib/\nvendor/dsh/**/lib/\n')
  write(root, '.nvmrc', '24\n')
  write(root, 'vendor/README.md', '# Vendor\n')
  write(root, 'tools/dev/run-silent.sh', '#!/bin/sh\n')
  git(root, ['add', '.'])
  git(root, ['commit', '-qm', 'init'])
  return root
}

function cardText(id: string, mutation = `- 变异: \`pnpm backlog:prove-red ${id}\``, extraRepro = 'p'): string {
  return `---
status: 已落修
opened: 2026-11-14
severity: P2
fix: direct
---

# Bug: sample

## 症状

s

## 根因

r

## 复现

${extraRepro}

## 修好判据

- 永久回归: tests/guard.spec.ts :: a guard bites

## 红绿证据

- 先红: x
- 后绿: y
${mutation}

\`\`\`diff
--- a/guard.mjs
+++ b/guard.mjs
@@ -1 +1 @@
-export const guard = true;
+export const guard = false;
\`\`\`

## 修复关联

\`guard.mjs\`
`
}

test('closeout digests include tracked root inputs the covered suites read', () => {
  const root = makeRepo()
  try {
    const before = computeCloseoutDigests(root)
    assert.ok(before)
    fs.appendFileSync(path.join(root, '.gitignore'), '# changed\n')
    const after = computeCloseoutDigests(root)
    assert.ok(after)
    assert.notEqual(after.codeDigest, before.codeDigest)
    assert.notEqual(after.docsDigest, before.docsDigest)
    assert.notEqual(after.proseDigest, before.proseDigest)

    fs.writeFileSync(path.join(root, 'vendor/README.md'), '# Vendor changed\n')
    const vendor = computeCloseoutDigests(root)
    assert.ok(vendor)
    assert.notEqual(vendor.codeDigest, after.codeDigest)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('closeout digests include executable file mode bits', () => {
  const root = makeRepo()
  try {
    const before = computeCloseoutDigests(root)
    assert.ok(before)
    fs.chmodSync(path.join(root, 'tools/dev/run-silent.sh'), 0o755)
    const after = computeCloseoutDigests(root)
    assert.ok(after)
    assert.notEqual(after.codeDigest, before.codeDigest)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('patchPaths ignores hunk content lines that look like diff headers', () => {
  const patch = [
    '--- a/guard.md',
    '+++ b/guard.md',
    '@@ -1,2 +1 @@',
    ' # Guard',
    '--- note',
  ].join('\n')
  assert.deepEqual(patchPaths(patch), ['guard.md'])
})

test('writeProveRedMutation accepts alternative bullets and only rewrites the evidence section', () => {
  const root = makeRepo()
  try {
    const id = 'bug-guard'
    write(root, `_backlog/bugs/${id}.md`, cardText(id, '* 变异: old evidence', 'p\n\n- 变异: old repro'))
    writeProveRedMutation(root, id)
    const text = fs.readFileSync(path.join(root, `_backlog/bugs/${id}.md`), 'utf8')
    assert.match(text, /## 复现\n\np\n\n- 变异: old repro/)
    assert.match(redGreenEvidence(text)?.mutation ?? '', /backlog:prove-red/)

    write(root, '_backlog/bugs/bug-spaced.md', cardText('bug-spaced', '-  变异: old evidence'))
    writeProveRedMutation(root, 'bug-spaced')
    const spaced = fs.readFileSync(path.join(root, '_backlog/bugs/bug-spaced.md'), 'utf8')
    assert.match(redGreenEvidence(spaced)?.mutation ?? '', /backlog:prove-red/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('writeProveRedMutation writes a valid note for card ids with negative words', () => {
  const root = makeRepo()
  try {
    const id = 'BUG-1102-rerun-marks-frame-confirm-pending-on-revise-row'
    write(root, `_backlog/bugs/${id}.md`, cardText(id))
    writeProveRedMutation(root, id)
    const text = fs.readFileSync(path.join(root, `_backlog/bugs/${id}.md`), 'utf8')
    const mutation = redGreenEvidence(text)?.mutation ?? ''
    assert.equal(isValidProveRedNote(mutation), true, mutation)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('the no-git closeout fallback plan runs test instead of test:coverage', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r8-closeout-fallback-'))
  try {
    const change = path.join(root, 'openspec/changes/chg-one')
    fs.mkdirSync(change, { recursive: true })
    fs.writeFileSync(path.join(change, '.openspec.yaml'), 'schema: bizsim\nskip_specs: true\n')
    fs.writeFileSync(path.join(change, 'tasks.md'), '# Tasks\n\n## Delivery Record\n\n- 影响面: `tools/x.ts`\n')
    fs.writeFileSync(path.join(change, 'proposal.md'), '# Proposal\n\n## Decomposition\n\n- source_issue: none\n')
    const info = inspectCloseout(root, 'chg-one', { env: { ...process.env, CI: '' } })
    const commands = info.plan.commands.map(command => command.join(' '))
    assert.ok(commands.includes('test'))
    assert.equal(commands.includes('test:coverage'), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('closeout digests include gitignored vendor lib/types declarations', () => {
  const root = makeRepo()
  try {
    const dts = path.join(root, 'vendor/dsh/packages/demo/lib/types/index.d.ts')
    fs.mkdirSync(path.dirname(dts), { recursive: true })
    fs.writeFileSync(dts, 'export interface SlotMap { demo?: string }\n')
    const before = computeCloseoutDigests(root)
    assert.ok(before)
    fs.writeFileSync(dts, 'export interface SlotMap { demo?: number }\n')
    const after = computeCloseoutDigests(root)
    assert.ok(after)
    assert.notEqual(after.codeDigest, before.codeDigest)
    assert.notEqual(after.docsDigest, before.docsDigest)
    assert.notEqual(after.proseDigest, before.proseDigest)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
