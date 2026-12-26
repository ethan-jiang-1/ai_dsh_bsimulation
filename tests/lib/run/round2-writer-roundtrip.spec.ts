import { afterEach, test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { checkSources } from '../../../packages/bizsim-pack/src/lib/gates/sources.ts'
import { research } from '../../../packages/bizsim-pack/scripts/bsim/commands/research.ts'
import { writeBasis, writeFrame } from '../../helpers/run.ts'
import { BP } from '../../helpers/paths.ts'

const tempDirs: string[] = []
function tempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-r2-writer-${prefix}-`))
  tempDirs.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

function setState(runDir: string, patch: Record<string, unknown>): void {
  const file = path.join(runDir, 'state.json')
  const current = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(file, `${JSON.stringify({ ...current, ...patch }, null, 2)}\n`)
}

async function recordBacktickSource(runDir: string, root: string): Promise<void> {
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(runDir, { evidence: 'public_research' })
  writeBasis(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent' })
  const url = 'https://example.com/a`b'
  const planFile = path.join(root, 'plan.json')
  fs.writeFileSync(planFile, JSON.stringify({
    schema: 1,
    plan_id: 'P1',
    gap_basis_refs: ['B-1'],
    purpose: 'api',
    urls: [{ url, purpose: 'data' }],
    limits: { max_pages: 1 },
    output_handling: 'summarize in basis/sources.json',
    status: 'draft',
  }))
  await research.run({ positional: ['research', 'plan', runDir], flags: { file: planFile } })
  await research.run({ positional: ['research', 'approve', runDir], flags: { plan: 'P1', owner: 'operator' } })
  await research.run({
    positional: ['research', 'record', runDir],
    flags: {
      url,
      sha256: 'b'.repeat(64),
      'retrieved-at': '2026-12-01T00:00:00Z',
      license: 'MIT`x',
      freshness: 'current',
      quality: 'high',
    },
  })
}

async function recordUrlSource(runDir: string, root: string, url: string): Promise<void> {
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(runDir, { evidence: 'public_research' })
  writeBasis(runDir)
  setState(runDir, { phase: 'basis', status: 'draft_by_agent' })
  const planFile = path.join(root, 'plan.json')
  fs.writeFileSync(planFile, JSON.stringify({
    schema: 1,
    plan_id: 'P1',
    gap_basis_refs: ['B-1'],
    purpose: 'api',
    urls: [{ url, purpose: 'data' }],
    limits: { max_pages: 1 },
    output_handling: 'summarize in basis/sources.json',
    status: 'draft',
  }))
  await research.run({ positional: ['research', 'plan', runDir], flags: { file: planFile } })
  await research.run({ positional: ['research', 'approve', runDir], flags: { plan: 'P1', owner: 'operator' } })
  await research.run({
    positional: ['research', 'record', runDir],
    flags: {
      url,
      sha256: 'b'.repeat(64),
      'retrieved-at': '2026-12-01T00:00:00Z',
      license: 'MIT',
      freshness: 'current',
      quality: 'high',
    },
  })
}

test('research record round-trips a backtick and backslash URL through checkSources', async () => {
  const root = tempDir('research')
  const runDir = path.join(root, 'case')
  await recordBacktickSource(runDir, root)
  const sources = checkSources(runDir)
  assert.equal(sources.ok, true, `checkSources: ${sources.errors.join('; ')}`)
  assert.equal(sources.errors.some(error => /G11/.test(error)), false)
  assert.equal(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8').includes('https://example.com/a`b'), true)

  const root2 = tempDir('research-backslash')
  const runDir2 = path.join(root2, 'case')
  initRun({ runDir: runDir2, bpPath: BP, runType: 'quick_review', question: 'q' })
  writeFrame(runDir2, { evidence: 'public_research' })
  writeBasis(runDir2)
  setState(runDir2, { phase: 'basis', status: 'draft_by_agent' })
  const url = 'https://example.com/a\\b'
  const planFile = path.join(root2, 'plan.json')
  fs.writeFileSync(planFile, JSON.stringify({
    schema: 1,
    plan_id: 'P1',
    gap_basis_refs: ['B-1'],
    purpose: 'api',
    urls: [{ url, purpose: 'data' }],
    limits: { max_pages: 1 },
    output_handling: 'summarize in basis/sources.json',
    status: 'draft',
  }))
  await research.run({ positional: ['research', 'plan', runDir2], flags: { file: planFile } })
  await research.run({ positional: ['research', 'approve', runDir2], flags: { plan: 'P1', owner: 'operator' } })
  await research.run({
    positional: ['research', 'record', runDir2],
    flags: { url, sha256: 'b'.repeat(64), 'retrieved-at': '2026-12-01T00:00:00Z', license: 'MIT', freshness: 'current', quality: 'high' },
  })
  const sources2 = checkSources(runDir2)
  assert.equal(sources2.ok, true, `checkSources backslash: ${sources2.errors.join('; ')}`)
})

test('research record round-trips a comment delimiter or CRLF URL through checkSources', async () => {
  for (const url of ['https://example.com/a<!--b', 'https://example.com/a-->b', 'https://example.com/a\nb', 'https://example.com/a\rb']) {
    const root = tempDir('research-special')
    const runDir = path.join(root, 'case')
    await recordUrlSource(runDir, root, url)
    const sources = checkSources(runDir)
    assert.equal(sources.ok, true, `${JSON.stringify(url)}: ${sources.errors.join('; ')}`)
    const ledger = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8')) as {
      sources: Array<{ source_id: string; locator: string }>
    }
    assert.equal(ledger.sources.find(source => source.source_id === 'SRC-2')?.locator, url)
  }
})
