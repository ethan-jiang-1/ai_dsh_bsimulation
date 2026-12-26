import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from '../../helpers/run.ts'
import {
  computePageUiDigest,
  pageUiDigestFiles,
  pageEvidenceProblems,
  PAGE_EVIDENCE_VERSION,
} from '../../../checks/release/page-evidence.ts'

const NOW = Date.parse('2026-12-12T12:00:00.000Z')
const BASELINE = 'dsh-v0.2.2-rc.5'
const COMMIT = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim()
const UI_DIGEST = computePageUiDigest(ROOT) ?? 'a'.repeat(64)

const record = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  version: PAGE_EVIDENCE_VERSION,
  mode: 'dsh-page',
  ok: true,
  startedAt: '2026-12-11T11:59:00.000Z',
  finishedAt: '2026-12-11T12:00:00.000Z',
  checks: { exit: true, report: true, surface: true, start: true, screenshot: true },
  screenshot: 'runtime/e2e/dsh-page/replay.png',
  host: { baseline: BASELINE, version: '0.2.2-rc.5', dsh: 'dsh' },
  source: { commit: COMMIT, packDirty: false, uiDigest: UI_DIGEST },
  ...overrides,
})

const problems = (
  value: unknown,
  options: { baseline?: string | null; commit?: string | null; uiDigest?: string | null } = {},
): string =>
  pageEvidenceProblems(value, { baseline: BASELINE, now: NOW, uiDigest: UI_DIGEST, ...options }).join('\n')

test('a fresh, passing evidence record with the pinned baseline has no problems', () => {
  assert.deepEqual(pageEvidenceProblems(record(), { baseline: BASELINE, now: NOW, commit: COMMIT }), [])
})

test('missing evidence names the command that collects it', () => {
  assert.match(problems(null), /pnpm test:page:dsh/)
})

test('a foreign schema version is refused instead of half-read', () => {
  assert.match(problems(record({ version: PAGE_EVIDENCE_VERSION + 1 })), /version/)
})

test('evidence without a source commit is refused', () => {
  assert.match(problems(record({ source: undefined })), /no source commit/)
})

test('a newer HEAD (a docs-only commit) does not invalidate a UI-digest-bound record', () => {
  assert.deepEqual(
    pageEvidenceProblems(record(), {
      baseline: BASELINE,
      now: NOW,
      commit: 'f'.repeat(40),
      uiDigest: UI_DIGEST,
    }),
    [],
  )
})

test('a changed client UI digest expires the record and names the rerun command', () => {
  const text = problems(record(), { uiDigest: 'b'.repeat(64) })
  assert.match(text, /UI digest/)
  assert.match(text, /test:page:dsh/)
  assert.match(text, /b{12}/)
})

test('a current record without a UI digest is refused', () => {
  assert.match(problems(record({ source: { commit: COMMIT, packDirty: false } })), /UI content digest/)
})

test('a legacy v2 record without a UI digest is grandfathered, keeping its commit binding', () => {
  const legacy = record({ version: 2 })
  assert.deepEqual(pageEvidenceProblems(legacy, { baseline: BASELINE, now: NOW, commit: COMMIT }), [])
  assert.match(
    pageEvidenceProblems(legacy, { baseline: BASELINE, now: NOW, commit: 'f'.repeat(40) }).join('\n'),
    /collected at commit/,
  )
})

test('evidence collected with a dirty pack tree is refused', () => {
  assert.match(problems(record({ source: { commit: COMMIT, packDirty: true } })), /uncommitted packages\/bizsim-pack changes/)
})

test('a failed run is refused even when every other field is well formed', () => {
  assert.match(problems(record({ ok: false })), /failed/)
})

test('a single failed check is named, not collapsed into a generic failure', () => {
  const text = problems(record({ checks: { exit: true, screenshot: false } }))
  assert.match(text, /screenshot/)
  assert.doesNotMatch(text, /exit/)
})

test('an empty checks object proves nothing', () => {
  assert.match(problems(record({ checks: {} })), /checks/)
})

test('evidence older than the window is stale and names both ages', () => {
  const text = problems(record({ finishedAt: '2026-11-01T00:00:00.000Z' }))
  assert.match(text, /42 days/)
  assert.match(text, /14/)
})

test('a future timestamp is not accepted as fresh', () => {
  assert.match(problems(record({ finishedAt: '2026-12-12T13:00:00.000Z' })), /future/)
})

test('evidence collected against another host baseline is refused with both values', () => {
  const text = problems(record({ host: { baseline: 'dsh-v0.2.1-rc.5' } }))
  assert.match(text, /dsh-v0\.2\.1-rc\.5/)
  assert.match(text, new RegExp(BASELINE))
})

test('a non-ISO finishedAt is refused rather than coerced', () => {
  assert.match(problems(record({ finishedAt: 'yesterday' })), /finishedAt/)
})

test('the CLI exits non-zero on failed, stale, or foreign-baseline evidence and zero on a passing one', () => {
  const pinned = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor/MANIFEST.json'), 'utf8')) as { tag: string }
  const version = pinned.tag.replace(/^dsh-v/, '')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-page-evidence-'))
  const cli = path.join(ROOT, 'checks/release/page-evidence.ts')
  const run = (record: unknown): number => {
    const file = path.join(dir, 'evidence.json')
    fs.writeFileSync(file, JSON.stringify(record))
    const result = spawnSync(process.execPath, ['--import', 'tsx/esm', cli, '--check', '--evidence', file], {
      encoding: 'utf8',
      timeout: 60_000,
    })
    return result.status ?? -1
  }
  const fresh = {
    ...record(),
    finishedAt: new Date().toISOString(),
    host: { baseline: pinned.tag, version, dsh: process.execPath },
  }
  try {
    assert.equal(run(fresh), 0)
    assert.equal(run({ ...fresh, ok: false }), 1)
    assert.equal(run({ ...fresh, finishedAt: '2020-01-01T00:00:00.000Z' }), 1)
    assert.equal(run({ ...fresh, host: { ...fresh.host, baseline: 'dsh-v0.0.0' } }), 1)
    assert.equal(run({ ...fresh, host: { ...fresh.host, version: '9.9.9' } }), 1)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('release:preflight runs the page-evidence verdict before verify', () => {
  const source = fs.readFileSync(path.join(ROOT, 'checks/release/preflight.ts'), 'utf8')
  const evidenceAt = source.indexOf("'release:page-evidence'")
  const verifyAt = source.search(/\['verify',[^\n]*--strict-release/)
  assert.ok(evidenceAt >= 0, 'preflight no longer checks page evidence')
  assert.ok(verifyAt >= 0, 'preflight no longer runs strict-release verify')
  assert.ok(evidenceAt < verifyAt, 'page evidence must fail before the long verify matrix')
})

test('a missing pin fails closed instead of skipping the baseline comparison', () => {
  assert.match(problems(record(), { baseline: null }), /pinned host baseline/)
})

test('a record that omits the observed host version is refused', () => {
  assert.match(problems(record({ host: { baseline: BASELINE } })), /observed host version/)
})

test('an observed host version that differs from the pin is refused with both values', () => {
  const text = problems(record({ host: { baseline: BASELINE, version: '9.9.9' } }))
  assert.match(text, /9\.9\.9/)
  assert.match(text, /0\.2\.2-rc\.5/)
})

test('version spellings that name the same release are normalized', () => {
  assert.deepEqual(
    pageEvidenceProblems(record({ host: { baseline: BASELINE, version: 'dsh v0.2.2-rc.5' } }), { baseline: BASELINE, now: NOW }),
    [],
  )
})

test('the page UI digest covers only client-visible artifacts, so a docs commit cannot move it', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-ui-digest-'))
  try {
    const client = path.join(root, 'packages/bizsim-pack/src/client/screen.tsx')
    const shared = path.join(root, 'packages/bizsim-pack/src/shared/contracts.ts')
    const docs = path.join(root, 'docs/guide.md')
    const locale = path.join(root, 'packages/bizsim-pack/locale/en.json')
    const tsconfig = path.join(root, 'packages/bizsim-pack/tsconfig.client.json')
    for (const file of [client, shared, docs, locale, tsconfig]) {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, 'v1\n')
    }
    fs.writeFileSync(tsconfig, JSON.stringify({ include: ['src/client/**/*.tsx', 'src/shared/**/*.ts'] }))
    const before = computePageUiDigest(root)
    assert.match(before ?? '', /^[0-9a-f]{64}$/)
    assert.ok(
      pageUiDigestFiles(root).includes('packages/bizsim-pack/src/shared/contracts.ts'),
      'the tsconfig.client include graph (client-imported shared TS) is part of the digest',
    )
    fs.writeFileSync(docs, 'v2\n')
    fs.mkdirSync(path.join(root, 'openspec'), { recursive: true })
    fs.writeFileSync(path.join(root, 'openspec/change.md'), 'archive\n')
    assert.equal(computePageUiDigest(root), before)
    fs.writeFileSync(shared, 'v2\n')
    const sharedChanged = computePageUiDigest(root)
    assert.notEqual(sharedChanged, before, 'editing client-imported shared TS must change the UI digest')
    fs.writeFileSync(client, 'v2\n')
    const clientChanged = computePageUiDigest(root)
    assert.notEqual(clientChanged, sharedChanged)
    fs.writeFileSync(locale, 'v2\n')
    assert.notEqual(computePageUiDigest(root), clientChanged)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
