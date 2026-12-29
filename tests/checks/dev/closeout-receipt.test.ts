import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import {
  DOC_MAPS_RECEIPT_KEY,
  computeCloseoutDigests,
  hasCommandReceipt,
  isCacheBypassed,
  isCodeOnlyCommand,
  readReceipt,
  receiptsDir,
  recordCommandReceipt,
} from '../../../tools/dev/closeout-receipt.ts'
import { selectCloseoutPlan } from '../../../tools/dev/lane-router.ts'

function git(cwd: string, args: readonly string[]): void {
  const result = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], {
    cwd,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`)
}

function makeFixtureRepo(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-closeout-receipt-'))
  git(tmp, ['init'])
  fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/src'), { recursive: true })
  fs.mkdirSync(path.join(tmp, 'docs'), { recursive: true })
  fs.mkdirSync(path.join(tmp, 'openspec'), { recursive: true })
  fs.mkdirSync(path.join(tmp, '_backlog/bugs'), { recursive: true })
  fs.mkdirSync(path.join(tmp, '_dist'), { recursive: true })
  fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/src/app.ts'), 'export const v = 1\n', 'utf8')
  fs.writeFileSync(path.join(tmp, 'docs/guide.md'), '# Guide v1\n', 'utf8')
  fs.writeFileSync(path.join(tmp, 'openspec/triggers.md'), '# Triggers v1\n', 'utf8')
  fs.writeFileSync(path.join(tmp, '_backlog/bugs/BUG-001.md'), '# Bug v1\n', 'utf8')
  fs.writeFileSync(path.join(tmp, '_dist/安装手册.md'), '# Manual v1\n', 'utf8')
  fs.writeFileSync(path.join(tmp, 'README.md'), '# Repo\n', 'utf8')
  fs.writeFileSync(path.join(tmp, '.gitignore'), 'runtime/\npackages/bizsim-pack/lib/\n_dist/*.tgz\n', 'utf8')
  git(tmp, ['add', '.'])
  git(tmp, ['commit', '-m', 'init'])
  return tmp
}

const cmdNames = (plan: ReturnType<typeof selectCloseoutPlan>): string[] =>
  plan.commands.map(c => c.join(' '))

test('selectCloseoutPlan routes each surface to the narrowest valid closeout tier without duplicate tarball install', () => {
  assert.deepEqual(cmdNames(selectCloseoutPlan([])), ['verify:fast', 'test:docs'])
  assert.deepEqual(cmdNames(selectCloseoutPlan(['docs/guide.md'])), ['verify:fast', 'test:docs'])
  assert.deepEqual(cmdNames(selectCloseoutPlan(['tools/dev/lane-router.ts'])), ['verify:fast', 'test:checks'])
  assert.deepEqual(cmdNames(selectCloseoutPlan(['tools/dev/lane-router.ts', 'AGENTS.md'])), ['verify:fast', 'test:checks', 'test:docs'])
  assert.deepEqual(cmdNames(selectCloseoutPlan(['tests/lib/run/x.spec.ts'])), ['verify:fast', 'test'])
  assert.deepEqual(cmdNames(selectCloseoutPlan(['checks/release/artifact.ts'])), ['verify --strict-warnings', 'test:checks'])

  const pack = selectCloseoutPlan(['packages/bizsim-pack/src/lib/state.ts'])
  assert.equal(pack.profile, 'pack')
  assert.deepEqual(cmdNames(pack), ['verify --strict-warnings', 'test:spec', 'test:e2e'])
  assert.equal(pack.page, false)
  assert.ok(!cmdNames(pack).includes('test:entry'), 'daily pack closeout must not duplicate tarball install')

  const ui = selectCloseoutPlan(['packages/bizsim-pack/src/client/app.tsx'])
  assert.equal(ui.profile, 'pack')
  assert.equal(ui.page, true)
  assert.deepEqual(cmdNames(ui), ['verify --strict-warnings', 'test:spec', 'test:e2e', 'test:client:whole'])

  const scaffold = selectCloseoutPlan(['packages/bizsim-pack/scaffold/templates/a.md', 'tools/dev/x.ts'])
  assert.deepEqual(cmdNames(scaffold), ['verify --strict-warnings', 'test:spec', 'test:e2e', 'test:evidence', 'test:checks'])

  const full = selectCloseoutPlan(['tools/dev/lane-router.ts'], { full: true })
  assert.equal(full.profile, 'full')
  assert.deepEqual(cmdNames(full), ['verify --strict-warnings', 'test'])
  assert.deepEqual(cmdNames(selectCloseoutPlan(['package.json'])), ['verify --strict-warnings', 'test'])
})

test('1-byte code edit invalidates all receipts, while docs-only edit keeps codeDigest and invalidates full/doc receipts', () => {
  const root = makeFixtureRepo()
  try {
    const cleanEnv = { ...process.env }
    delete cleanEnv.CI

    const d1 = computeCloseoutDigests(root)
    assert.ok(d1)
    assert.equal(recordCommandReceipt(root, 'test:client:whole', { env: cleanEnv }), true)
    assert.equal(recordCommandReceipt(root, 'verify --strict-warnings', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'test:client:whole', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'verify --strict-warnings', { env: cleanEnv }), true)
    // Strict verify implies non-strict verify and verify:fast, never doc-maps.
    assert.equal(hasCommandReceipt(root, 'verify', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'verify:fast', { env: cleanEnv }), true)
    // Static verify must NEVER stamp doc-maps.
    assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv }), false)

    // test:docs omits spec-trace.spec.ts so it must NOT stamp doc-maps.
    assert.equal(recordCommandReceipt(root, 'test:docs', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'test:docs', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv }), false)

    // test:spec runs both doc-structure.spec.ts and spec-trace.spec.ts, so it stamps doc-maps.
    assert.equal(recordCommandReceipt(root, 'test:spec', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv }), true)

    // Docs-only edit preserves codeDigest & codeOnly receipts while invalidating fullPassed/doc-maps.
    fs.writeFileSync(path.join(root, 'docs/guide.md'), '# Guide v2\n', 'utf8')
    const dDocs = computeCloseoutDigests(root)
    assert.ok(dDocs)
    assert.equal(dDocs.codeDigest, d1.codeDigest)
    assert.notEqual(dDocs.docsDigest, d1.docsDigest)
    assert.equal(hasCommandReceipt(root, 'test:client:whole', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'verify --strict-warnings', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, 'verify', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, 'verify:fast', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, 'test:docs', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, 'test:spec', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv }), false)

    // Tracked _dist/安装手册.md edit also invalidates docsDigest (ignored tarballs stay ignored).
    fs.writeFileSync(path.join(root, '_dist/安装手册.md'), '# Manual v2\n', 'utf8')
    const dManual = computeCloseoutDigests(root)
    assert.ok(dManual)
    assert.equal(dManual.codeDigest, d1.codeDigest)
    assert.notEqual(dManual.docsDigest, dDocs.docsDigest)

    // Plain verify implies verify:fast (still never doc-maps or verify --strict-warnings).
    assert.equal(recordCommandReceipt(root, 'verify', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'verify:fast', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'verify --strict-warnings', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv }), false)

    // 1-byte code edit invalidates codeDigest and all receipts.
    fs.writeFileSync(path.join(root, 'packages/bizsim-pack/src/app.ts'), 'export const v = 2\n', 'utf8')
    const dCode = computeCloseoutDigests(root)
    assert.ok(dCode)
    assert.notEqual(dCode.codeDigest, d1.codeDigest)
    assert.equal(hasCommandReceipt(root, 'test:client:whole', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, 'verify --strict-warnings', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv }), false)

    // Rebuilding gitignored packages/bizsim-pack/lib/ also invalidates codeDigest.
    fs.mkdirSync(path.join(root, 'packages/bizsim-pack/lib'), { recursive: true })
    fs.writeFileSync(path.join(root, 'packages/bizsim-pack/lib/index.js'), 'export const b = 1\n', 'utf8')
    const dLib = computeCloseoutDigests(root)
    assert.ok(dLib)
    assert.notEqual(dLib.codeDigest, dCode.codeDigest)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('CI truthy and --no-cache always bypass receipts, and non-git / corrupt / symlink inputs fail open safely', () => {
  const cleanEnv = { ...process.env }
  delete cleanEnv.CI
  assert.equal(isCacheBypassed({ env: cleanEnv }), false)
  assert.equal(isCacheBypassed({ env: { ...cleanEnv, CI: 'false' } }), false)
  assert.equal(isCacheBypassed({ env: { ...cleanEnv, CI: '0' } }), false)
  assert.equal(isCacheBypassed({ env: { ...cleanEnv, CI: 'true' } }), true)
  assert.equal(isCacheBypassed({ env: { ...cleanEnv, CI: '1' } }), true)
  assert.equal(isCacheBypassed({ noCache: true, env: cleanEnv }), true)

  // e2e reads openspec/ + docs/ via retired-entry-carrier.e2e.ts, so it must NOT be code-only.
  assert.equal(isCodeOnlyCommand('test:e2e'), false)
  assert.equal(isCodeOnlyCommand('test:client:whole'), true)
  assert.equal(isCodeOnlyCommand('test:spec'), false)

  const root = makeFixtureRepo()
  try {
    const digests = computeCloseoutDigests(root)
    assert.ok(digests)
    assert.equal(recordCommandReceipt(root, 'test:client:whole', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'test:client:whole', { env: { ...cleanEnv, CI: 'true' } }), false)
    assert.equal(hasCommandReceipt(root, 'test:client:whole', { noCache: true, env: cleanEnv }), false)
    assert.equal(recordCommandReceipt(root, 'test:docs', { env: { ...cleanEnv, CI: '1' } }), false)
    assert.equal(hasCommandReceipt(root, 'test:docs', { env: cleanEnv }), false)

    // Corrupt receipt JSON returns null / miss.
    const receiptPath = path.join(receiptsDir(root), `${digests.codeDigest}.json`)
    fs.writeFileSync(receiptPath, '{not json', 'utf8')
    assert.equal(readReceipt(root, digests.codeDigest), null)
    assert.equal(hasCommandReceipt(root, 'test:client:whole', { env: cleanEnv }), false)

    // Wrong version, mismatched codeDigest, or non-string maps return null.
    fs.writeFileSync(receiptPath, JSON.stringify({ version: 2, codeDigest: digests.codeDigest, codePassed: {}, fullPassed: {} }), 'utf8')
    assert.equal(readReceipt(root, digests.codeDigest), null)
    fs.writeFileSync(receiptPath, JSON.stringify({ version: 1, codeDigest: 'other', codePassed: {}, fullPassed: {} }), 'utf8')
    assert.equal(readReceipt(root, digests.codeDigest), null)
    fs.writeFileSync(receiptPath, JSON.stringify({ version: 1, codeDigest: digests.codeDigest, codePassed: { x: 123 }, fullPassed: {} }), 'utf8')
    assert.equal(readReceipt(root, digests.codeDigest), null)

    // storeRoot separates receipt storage from the inspected git tree (for --isolated).
    const store = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-store-root-'))
    try {
      assert.equal(recordCommandReceipt(root, 'test:spec', { env: cleanEnv, storeRoot: store }), true)
      assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv, storeRoot: store }), true)
      assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv }), false)
    } finally {
      fs.rmSync(store, { recursive: true, force: true })
    }

    // Dangling symlink and deleted tracked file are hashed safely without throwing.
    fs.symlinkSync('/nonexistent/target', path.join(root, 'packages/bizsim-pack/src/link.ts'))
    fs.unlinkSync(path.join(root, 'packages/bizsim-pack/src/app.ts'))
    const dEdge = computeCloseoutDigests(root)
    assert.ok(dEdge)
    assert.notEqual(dEdge.codeDigest, digests.codeDigest)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }

  // Non-git directory fails open (returns null digests, never fakes a hit).
  const nonGit = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-nogit-receipt-'))
  try {
    assert.equal(computeCloseoutDigests(nonGit), null)
    assert.equal(hasCommandReceipt(nonGit, 'test:docs', { env: cleanEnv }), false)
    assert.equal(recordCommandReceipt(nonGit, 'test:docs', { env: cleanEnv }), false)
  } finally {
    fs.rmSync(nonGit, { recursive: true, force: true })
  }
})

test('unread _backlog card-body edits keep test:spec/test:e2e receipts, while verify* still misses and docs/openspec edits still miss those lanes', () => {
  const root = makeFixtureRepo()
  try {
    const cleanEnv = { ...process.env }
    delete cleanEnv.CI

    assert.equal(recordCommandReceipt(root, 'test:spec', { env: cleanEnv }), true)
    assert.equal(recordCommandReceipt(root, 'test:e2e', { env: cleanEnv }), true)
    assert.equal(recordCommandReceipt(root, 'test:docs', { env: cleanEnv }), true)
    assert.equal(recordCommandReceipt(root, 'test:checks', { env: cleanEnv }), true)
    assert.equal(recordCommandReceipt(root, 'verify --strict-warnings', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'test:spec', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'test:e2e', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'test:docs', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, 'verify --strict-warnings', { env: cleanEnv }), true)
    assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv }), true)

    fs.writeFileSync(path.join(root, '_backlog/bugs/BUG-001.md'), '# Bug v2 reverse patch\n', 'utf8')
    assert.equal(hasCommandReceipt(root, 'test:spec', { env: cleanEnv }), true, 'unread _backlog card body must not punch test:spec')
    assert.equal(hasCommandReceipt(root, 'test:e2e', { env: cleanEnv }), true, 'unread _backlog card body must not punch test:e2e')
    assert.equal(hasCommandReceipt(root, 'test:docs', { env: cleanEnv }), true, 'DOC_SUITES do not read live _backlog cards')
    assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv }), true, 'doc-maps reads docs/ + openspec/, not _backlog cards')
    assert.equal(hasCommandReceipt(root, 'verify --strict-warnings', { env: cleanEnv }), false, 'verify* still keys _backlog')
    assert.equal(hasCommandReceipt(root, 'verify', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, 'verify:fast', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, 'test:checks', { env: cleanEnv }), false, 'test:checks still keys _backlog')

    assert.equal(recordCommandReceipt(root, 'verify --strict-warnings', { env: cleanEnv }), true)
    fs.writeFileSync(path.join(root, 'docs/guide.md'), '# Guide v2\n', 'utf8')
    assert.equal(hasCommandReceipt(root, 'test:spec', { env: cleanEnv }), false, 'test:spec still keys docs/')
    assert.equal(hasCommandReceipt(root, 'test:e2e', { env: cleanEnv }), false, 'test:e2e still keys docs/')
    assert.equal(hasCommandReceipt(root, 'test:docs', { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, DOC_MAPS_RECEIPT_KEY, { env: cleanEnv }), false)
    assert.equal(hasCommandReceipt(root, 'verify --strict-warnings', { env: cleanEnv }), false)

    assert.equal(recordCommandReceipt(root, 'test:spec', { env: cleanEnv }), true)
    assert.equal(recordCommandReceipt(root, 'test:e2e', { env: cleanEnv }), true)
    fs.writeFileSync(path.join(root, 'openspec/triggers.md'), '# Triggers v2\n', 'utf8')
    assert.equal(hasCommandReceipt(root, 'test:spec', { env: cleanEnv }), false, 'test:spec still keys openspec/')
    assert.equal(hasCommandReceipt(root, 'test:e2e', { env: cleanEnv }), false, 'test:e2e still keys openspec/')

    assert.equal(recordCommandReceipt(root, 'test:spec', { env: cleanEnv }), true)
    assert.equal(recordCommandReceipt(root, 'test:e2e', { env: cleanEnv }), true)
    fs.writeFileSync(path.join(root, 'packages/bizsim-pack/src/app.ts'), 'export const v = 2\n', 'utf8')
    assert.equal(hasCommandReceipt(root, 'test:spec', { env: cleanEnv }), false, 'test:spec still keys code bytes')
    assert.equal(hasCommandReceipt(root, 'test:e2e', { env: cleanEnv }), false, 'test:e2e still keys code bytes')

    assert.equal(isCodeOnlyCommand('test:e2e'), false)
    assert.equal(isCodeOnlyCommand('test:spec'), false)
    assert.equal(hasCommandReceipt(root, 'test:spec', { env: { ...cleanEnv, CI: 'true' } }), false)
    assert.equal(hasCommandReceipt(root, 'test:e2e', { noCache: true, env: cleanEnv }), false)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('closeout digests include tracked root inputs, executable modes, and gitignored vendor lib/types declarations', () => {
  const root = makeFixtureRepo()
  try {
    fs.writeFileSync(path.join(root, '.nvmrc'), '24\n', 'utf8')
    fs.mkdirSync(path.join(root, 'vendor'), { recursive: true })
    fs.writeFileSync(path.join(root, 'vendor/README.md'), '# Vendor\n', 'utf8')
    fs.mkdirSync(path.join(root, 'tools/dev'), { recursive: true })
    fs.writeFileSync(path.join(root, 'tools/dev/run-silent.sh'), '#!/bin/sh\n', 'utf8')
    fs.appendFileSync(path.join(root, '.gitignore'), 'vendor/dsh/**/lib/\n', 'utf8')
    git(root, ['add', '.'])
    git(root, ['commit', '-qm', 'extra-inputs'])

    const before = computeCloseoutDigests(root)
    assert.ok(before)
    fs.appendFileSync(path.join(root, '.gitignore'), '# changed\n')
    const afterIgnore = computeCloseoutDigests(root)
    assert.ok(afterIgnore)
    assert.notEqual(afterIgnore.codeDigest, before.codeDigest)
    assert.notEqual(afterIgnore.docsDigest, before.docsDigest)
    assert.notEqual(afterIgnore.proseDigest, before.proseDigest)

    fs.writeFileSync(path.join(root, 'vendor/README.md'), '# Vendor changed\n')
    const afterVendor = computeCloseoutDigests(root)
    assert.ok(afterVendor)
    assert.notEqual(afterVendor.codeDigest, afterIgnore.codeDigest)

    fs.chmodSync(path.join(root, 'tools/dev/run-silent.sh'), 0o755)
    const afterMode = computeCloseoutDigests(root)
    assert.ok(afterMode)
    assert.notEqual(afterMode.codeDigest, afterVendor.codeDigest)

    const dts = path.join(root, 'vendor/dsh/packages/demo/lib/types/index.d.ts')
    fs.mkdirSync(path.dirname(dts), { recursive: true })
    fs.writeFileSync(dts, 'export interface SlotMap { demo?: string }\n')
    const beforeDts = computeCloseoutDigests(root)
    assert.ok(beforeDts)
    fs.writeFileSync(dts, 'export interface SlotMap { demo?: number }\n')
    const afterDts = computeCloseoutDigests(root)
    assert.ok(afterDts)
    assert.notEqual(afterDts.codeDigest, beforeDts.codeDigest)
    assert.notEqual(afterDts.docsDigest, beforeDts.docsDigest)
    assert.notEqual(afterDts.proseDigest, beforeDts.proseDigest)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
