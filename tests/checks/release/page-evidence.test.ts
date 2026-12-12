import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from '../../helpers/run.ts'
import { pageEvidenceProblems, PAGE_EVIDENCE_VERSION } from '../../../checks/release/page-evidence.ts'

const NOW = Date.parse('2026-12-12T12:00:00.000Z')
const BASELINE = 'dsh-v0.2.2-rc.5'

const record = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  version: PAGE_EVIDENCE_VERSION,
  mode: 'dsh-page',
  ok: true,
  startedAt: '2026-12-11T11:59:00.000Z',
  finishedAt: '2026-12-11T12:00:00.000Z',
  checks: { exit: true, report: true, surface: true, start: true, screenshot: true },
  screenshot: 'runtime/e2e/dsh-page/replay.png',
  host: { baseline: BASELINE, dsh: 'dsh' },
  ...overrides,
})

const problems = (value: unknown, options: { baseline?: string | null } = {}): string =>
  pageEvidenceProblems(value, { baseline: BASELINE, now: NOW, ...options }).join('\n')

test('a fresh, passing evidence record with the pinned baseline has no problems', () => {
  assert.deepEqual(pageEvidenceProblems(record(), { baseline: BASELINE, now: NOW }), [])
})

test('missing evidence names the command that collects it', () => {
  assert.match(problems(null), /pnpm test:page:dsh/)
})

test('a foreign schema version is refused instead of half-read', () => {
  assert.match(problems(record({ version: 2 })), /version/)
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
  assert.match(text, /41 days/)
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

test('the CLI exits non-zero on a failed record and zero on a passing one', () => {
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
  try {
    assert.equal(run(record({ host: { baseline: 'dsh-v0.2.2-rc.5' } })), 0)
    assert.equal(run(record({ ok: false, host: { baseline: 'dsh-v0.2.2-rc.5' } })), 1)
    assert.equal(run(record({ host: { baseline: 'dsh-v0.2.2-rc.5' }, finishedAt: '2020-01-01T00:00:00.000Z' })), 1)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
