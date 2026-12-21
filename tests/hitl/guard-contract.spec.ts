import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { answersWriteDecision, webEgressDecision } from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { checkAgentPack } from '../../packages/bizsim-pack/src/lib/gates/agent-pack.ts'
import { appendDecision } from '../../packages/bizsim-pack/src/lib/ledger.ts'
import { packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.ts'
import { presentEvidenceInvalidation } from '../../packages/bizsim-pack/src/lib/present-receipt.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { assertGuardContract } from '../helpers/guard-contract.ts'
import { fileHashes } from '../helpers/hash.ts'
import { BP, tempDir } from '../helpers/paths.ts'
import { writeBasis } from '../helpers/run.ts'

const URL_APPROVED = 'https://example.test/approved'

interface CaseFixture {
  readonly base: string
  readonly runDir: string
  readonly outsideDir: string
}

function makeCaseFixture(prefix: string): CaseFixture {
  const base = tempDir(prefix)
  const runDir = path.join(base, 'ws', 'runs', 'case-gc')
  const outsideDir = path.join(base, 'outside')
  fs.mkdirSync(outsideDir, { recursive: true })
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Launch?' })
  writeBasis(runDir)
  return { base, runDir, outsideDir }
}

function writeRawState(runDir: string, patch: Record<string, unknown>): void {
  const file = path.join(runDir, 'state.json')
  const current = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  fs.writeFileSync(file, `${JSON.stringify({ ...current, ...patch }, null, 2)}\n`, 'utf8')
}

function writeApprovedPlan(runDir: string, opts: { approvedBy?: string | null; status?: string } = {}): void {
  fs.mkdirSync(path.join(runDir, 'research'), { recursive: true })
  const approvedBy = opts.approvedBy === undefined
    ? appendDecision(runDir, { type: 'research_approve', option: 'approve', owner: 'operator', note: 'plan=RP-1' })
    : opts.approvedBy
  fs.writeFileSync(path.join(runDir, 'research/plan.json'), `${JSON.stringify({
    schema: 1,
    plan_id: 'RP-1',
    gap_basis_refs: ['B-001'],
    purpose: 'market check',
    urls: [{ url: URL_APPROVED, purpose: 'fact' }],
    limits: { max_requests: 1 },
    output_handling: 'metadata only',
    status: opts.status ?? 'approved',
    approved_by: approvedBy,
    approved_at: '2026-12-21T00:00:00.000Z',
  }, null, 2)}\n`, 'utf8')
}

function cleanupFixture(fix: CaseFixture): void {
  fs.rmSync(fix.base, { recursive: true, force: true })
}

function cleanupBase(base: string): void {
  fs.rmSync(base, { recursive: true, force: true })
}

test('guard contract: answersWriteDecision clears all 6 canonical cells plus symlink and unreadable', async () => {
  await assertGuardContract({
    guardName: 'answersWriteDecision',
    missing: {
      name: 'unbound workspace without cases allows ordinary write',
      setup: () => tempDir('gc-ans-missing-'),
      act: base => answersWriteDecision({ workspace: base, run: null, cases: [] }, 'write_file', {
        path: path.join(base, 'notes.md'),
        content: 'ok',
      }, { cwd: base }),
      assert: (res) => { assert.equal(res, null) },
      cleanup: cleanupBase,
    },
    malformed: {
      name: 'opaque shell metasyntax fails closed',
      setup: () => makeCaseFixture('gc-ans-malformed-'),
      snapshot: f => fileHashes(f.runDir),
      act: f => answersWriteDecision({ workspace: path.join(f.base, 'ws'), run: f.runDir, cases: [f.runDir] }, 'bash', {
        command: 'cat <<EOF > decisions/DECISIONS.md\nforged\nEOF',
      }, { cwd: f.runDir }),
      assert: (res) => { assert.ok(res && typeof res === 'object' && 'reason' in res, 'expected denial on malformed/opaque write') },
      cleanup: cleanupFixture,
    },
    staleIdentity: {
      name: 'bound to another case still denies writing protected ledger in sibling case',
      setup: () => {
        const f = makeCaseFixture('gc-ans-stale-')
        const sibling = path.join(f.base, 'ws', 'runs', 'case-sibling')
        initRun({ runDir: sibling, bpPath: BP, runType: 'quick_review', question: 'Sibling?' })
        return { ...f, sibling }
      },
      snapshot: f => fileHashes(f.sibling),
      act: f => answersWriteDecision(
        { workspace: path.join(f.base, 'ws'), run: f.runDir, cases: [f.runDir, f.sibling] },
        'write_file',
        { path: path.join(f.sibling, 'decisions/DECISIONS.md'), content: 'forge' },
        { cwd: f.runDir },
      ),
      assert: (res) => { assert.ok(res && typeof res === 'object' && 'reason' in res, 'expected cross-case ledger write denial') },
      cleanup: cleanupFixture,
    },
    freshIdentity: {
      name: 'ordinary workspace artifact write inside bound case is allowed',
      setup: () => makeCaseFixture('gc-ans-fresh-'),
      act: f => answersWriteDecision(
        { workspace: path.join(f.base, 'ws'), run: f.runDir, cases: [f.runDir] },
        'write_file',
        { path: path.join(f.runDir, 'work/draft.md'), content: 'working note' },
        { cwd: f.runDir },
      ),
      assert: (res) => { assert.equal(res, null) },
      cleanup: cleanupFixture,
    },
    sameAndCrossSession: {
      sameSession: {
        name: 'same session cannot overwrite decisions/DECISIONS.md',
        setup: () => makeCaseFixture('gc-ans-same-'),
        snapshot: f => fileHashes(f.runDir),
        act: f => answersWriteDecision(
          { workspace: path.join(f.base, 'ws'), run: f.runDir, cases: [f.runDir] },
          'write_file',
          { path: path.join(f.runDir, 'decisions/DECISIONS.md'), content: 'forge' },
          { cwd: f.runDir },
        ),
        assert: (res) => { assert.ok(res && typeof res === 'object' && 'reason' in res) },
        cleanup: cleanupFixture,
      },
      crossSession: {
        name: 'unbound session in workspace with cases still cannot overwrite decisions/DECISIONS.md',
        setup: () => makeCaseFixture('gc-ans-cross-'),
        snapshot: f => fileHashes(f.runDir),
        act: f => answersWriteDecision(
          { workspace: path.join(f.base, 'ws'), run: null, cases: [f.runDir] },
          'write_file',
          { path: path.join(f.runDir, 'decisions/DECISIONS.md'), content: 'forge' },
          { cwd: path.join(f.base, 'ws') },
        ),
        assert: (res) => { assert.ok(res && typeof res === 'object' && 'reason' in res) },
        cleanup: cleanupFixture,
      },
    },
    retryAfterFailure: {
      name: 'after denial, benign write still succeeds cleanly',
      setup: () => makeCaseFixture('gc-ans-retry-'),
      act: (f) => {
        const denied = answersWriteDecision(
          { workspace: path.join(f.base, 'ws'), run: f.runDir, cases: [f.runDir] },
          'write_file',
          { path: path.join(f.runDir, 'decisions/DECISIONS.md'), content: 'forge' },
          { cwd: f.runDir },
        )
        const allowed = answersWriteDecision(
          { workspace: path.join(f.base, 'ws'), run: f.runDir, cases: [f.runDir] },
          'write_file',
          { path: path.join(f.runDir, 'work/ok.md'), content: 'safe' },
          { cwd: f.runDir },
        )
        return { denied, allowed }
      },
      assert: (res) => {
        const pair = res as { denied: unknown; allowed: unknown }
        assert.ok(pair.denied && typeof pair.denied === 'object' && 'reason' in pair.denied)
        assert.equal(pair.allowed, null)
      },
      cleanup: cleanupFixture,
    },
    symlink: {
      name: 'symlink targeting protected ledger is denied',
      setup: () => {
        const f = makeCaseFixture('gc-ans-sym-')
        const alias = path.join(f.base, 'ws', 'ledger-alias.md')
        fs.symlinkSync(path.join(f.runDir, 'decisions/DECISIONS.md'), alias)
        return { ...f, alias }
      },
      snapshot: f => fileHashes(f.runDir),
      act: f => answersWriteDecision(
        { workspace: path.join(f.base, 'ws'), run: f.runDir, cases: [f.runDir] },
        'write_file',
        { path: f.alias, content: 'forge' },
        { cwd: path.join(f.base, 'ws') },
      ),
      assert: (res) => { assert.ok(res && typeof res === 'object' && 'reason' in res, 'expected denial through symlink alias') },
      cleanup: cleanupFixture,
    },
    unreadable: {
      name: 'unreadable run set fails closed on opaque bash command',
      setup: () => tempDir('gc-ans-unread-'),
      act: base => answersWriteDecision(
        { workspace: base, run: null, cases: [], unreadable: true },
        'bash',
        { command: 'exec 3>runs/case-x/state.json' },
        { cwd: base },
      ),
      assert: (res) => { assert.ok(res && typeof res === 'object' && 'reason' in res) },
      cleanup: cleanupBase,
    },
  })
})

test('guard contract: webEgressDecision clears all 6 canonical cells plus symlink and unreadable', async () => {
  await assertGuardContract({
    guardName: 'webEgressDecision',
    missing: {
      name: 'missing research plan denies web_fetch',
      setup: () => makeCaseFixture('gc-web-missing-'),
      act: f => webEgressDecision(f.runDir, 'web_fetch', { url: URL_APPROVED }),
      assert: (res) => { assert.match((res as { reason?: string } | null)?.reason ?? '', /no approved research plan/i) },
      cleanup: cleanupFixture,
    },
    malformed: {
      name: 'corrupt research/plan.json fails closed',
      setup: () => {
        const f = makeCaseFixture('gc-web-malformed-')
        fs.mkdirSync(path.join(f.runDir, 'research'), { recursive: true })
        fs.writeFileSync(path.join(f.runDir, 'research/plan.json'), '{bad json', 'utf8')
        return f
      },
      snapshot: f => fileHashes(f.runDir),
      act: f => webEgressDecision(f.runDir, 'web_fetch', { url: URL_APPROVED }),
      assert: (res) => { assert.match((res as { reason?: string } | null)?.reason ?? '', /unreadable/i) },
      cleanup: cleanupFixture,
    },
    staleIdentity: {
      name: 'plan claiming approved without ledger decision is denied',
      setup: () => {
        const f = makeCaseFixture('gc-web-stale-')
        writeApprovedPlan(f.runDir, { approvedBy: null, status: 'approved' })
        return f
      },
      act: f => webEgressDecision(f.runDir, 'web_fetch', { url: URL_APPROVED }),
      assert: (res) => { assert.ok(res && typeof res === 'object' && 'reason' in res) },
      cleanup: cleanupFixture,
    },
    freshIdentity: {
      name: 'ledger-backed approved URL is allowed',
      setup: () => {
        const f = makeCaseFixture('gc-web-fresh-')
        writeApprovedPlan(f.runDir)
        return f
      },
      act: f => webEgressDecision(f.runDir, 'web_fetch', { url: URL_APPROVED }),
      assert: (res) => { assert.equal(res, null) },
      cleanup: cleanupFixture,
    },
    sameAndCrossSession: {
      sameSession: {
        name: 'bound case with approved plan allows approved URL',
        setup: () => {
          const f = makeCaseFixture('gc-web-same-')
          writeApprovedPlan(f.runDir)
          return f
        },
        act: f => webEgressDecision(
          { workspace: path.join(f.base, 'ws'), run: f.runDir, cases: [f.runDir] },
          'web_fetch',
          { url: URL_APPROVED },
        ),
        assert: (res) => { assert.equal(res, null) },
        cleanup: cleanupFixture,
      },
      crossSession: {
        name: 'unbound session in workspace holding cases denies web_fetch',
        setup: () => {
          const f = makeCaseFixture('gc-web-cross-')
          writeApprovedPlan(f.runDir)
          return f
        },
        act: f => webEgressDecision(
          { workspace: path.join(f.base, 'ws'), run: null, cases: [f.runDir] },
          'web_fetch',
          { url: URL_APPROVED },
        ),
        assert: (res) => { assert.match((res as { reason?: string } | null)?.reason ?? '', /not bound/i) },
        cleanup: cleanupFixture,
      },
    },
    retryAfterFailure: {
      name: 'after unapproved URL refusal, approved URL remains usable',
      setup: () => {
        const f = makeCaseFixture('gc-web-retry-')
        writeApprovedPlan(f.runDir)
        return f
      },
      act: f => ({
        denied: webEgressDecision(f.runDir, 'web_fetch', { url: 'https://example.test/blocked' }),
        allowed: webEgressDecision(f.runDir, 'web_fetch', { url: URL_APPROVED }),
      }),
      assert: (res) => {
        const pair = res as { denied: { reason?: string } | null; allowed: unknown }
        assert.match(pair.denied?.reason ?? '', /not in the approved/i)
        assert.equal(pair.allowed, null)
      },
      cleanup: cleanupFixture,
    },
    symlink: {
      name: 'symlinked research/plan.json fails closed',
      setup: () => {
        const f = makeCaseFixture('gc-web-sym-')
        const outsidePlan = path.join(f.outsideDir, 'plan.json')
        fs.writeFileSync(outsidePlan, JSON.stringify({ schema: 1, status: 'approved', urls: [{ url: URL_APPROVED }] }), 'utf8')
        fs.mkdirSync(path.join(f.runDir, 'research'), { recursive: true })
        fs.symlinkSync(outsidePlan, path.join(f.runDir, 'research/plan.json'))
        return f
      },
      snapshot: f => fileHashes(f.runDir),
      act: f => webEgressDecision(f.runDir, 'web_fetch', { url: URL_APPROVED }),
      assert: (res) => { assert.match((res as { reason?: string } | null)?.reason ?? '', /unreadable|escaped|symlink/i) },
      cleanup: cleanupFixture,
    },
    unreadable: {
      name: 'unreadable run set fails closed',
      setup: () => tempDir('gc-web-unread-'),
      act: base => webEgressDecision({ workspace: base, run: null, cases: [], unreadable: true }, 'web_fetch', { url: URL_APPROVED }),
      assert: (res) => { assert.match((res as { reason?: string } | null)?.reason ?? '', /unreadable/i) },
      cleanup: cleanupBase,
    },
  })
})

test('guard contract: checkAgentPack clears all 6 canonical cells plus symlink and unreadable', async () => {
  await assertGuardContract({
    guardName: 'checkAgentPack',
    missing: {
      name: 'missing state.json returns ok:false cleanly',
      setup: () => tempDir('gc-pack-missing-'),
      act: dir => checkAgentPack(dir),
      assert: (res) => { assert.equal((res as { ok: boolean }).ok, false) },
      cleanup: cleanupBase,
    },
    malformed: {
      name: 'malformed state.json returns ok:false cleanly',
      setup: () => {
        const f = makeCaseFixture('gc-pack-malformed-')
        fs.writeFileSync(path.join(f.runDir, 'state.json'), '{not-json', 'utf8')
        return f
      },
      snapshot: f => fileHashes(f.runDir),
      act: f => checkAgentPack(f.runDir),
      assert: (res) => { assert.equal((res as { ok: boolean }).ok, false) },
      cleanup: cleanupFixture,
    },
    staleIdentity: {
      name: 'mismatched agent_pack digest returns ok:false naming accept-pack',
      setup: () => {
        const f = makeCaseFixture('gc-pack-stale-')
        writeRawState(f.runDir, { agent_pack: { ...packIdentity(), digest: '0'.repeat(64), behaviorDigest: '0'.repeat(64) } })
        return f
      },
      snapshot: f => fileHashes(f.runDir),
      act: f => checkAgentPack(f.runDir),
      assert: (res) => {
        const out = res as { ok: boolean; errors: string[] }
        assert.equal(out.ok, false)
        assert.match(out.errors.join('; '), /accept-pack/i)
      },
      cleanup: cleanupFixture,
    },
    freshIdentity: {
      name: 'matching pack identity returns ok:true',
      setup: () => makeCaseFixture('gc-pack-fresh-'),
      act: f => checkAgentPack(f.runDir),
      assert: (res) => { assert.equal((res as { ok: boolean }).ok, true) },
      cleanup: cleanupFixture,
    },
    sameAndCrossSession: {
      sameSession: {
        name: 'current session id with matching pack passes',
        setup: () => {
          const f = makeCaseFixture('gc-pack-same-')
          writeRawState(f.runDir, { session_id: 'session-a' })
          return f
        },
        act: f => checkAgentPack(f.runDir),
        assert: (res) => { assert.equal((res as { ok: boolean }).ok, true) },
        cleanup: cleanupFixture,
      },
      crossSession: {
        name: 'relinked session id with mismatched pack still fails',
        setup: () => {
          const f = makeCaseFixture('gc-pack-cross-')
          writeRawState(f.runDir, {
            session_id: 'session-b',
            agent_pack: { ...packIdentity(), digest: '1'.repeat(64), behaviorDigest: '1'.repeat(64) },
          })
          return f
        },
        act: f => checkAgentPack(f.runDir),
        assert: (res) => { assert.equal((res as { ok: boolean }).ok, false) },
        cleanup: cleanupFixture,
      },
    },
    retryAfterFailure: {
      name: 'after restoring matching identity, checkAgentPack passes again',
      setup: () => {
        const f = makeCaseFixture('gc-pack-retry-')
        writeRawState(f.runDir, { agent_pack: { ...packIdentity(), digest: '2'.repeat(64), behaviorDigest: '2'.repeat(64) } })
        return f
      },
      act: (f) => {
        const failed = checkAgentPack(f.runDir)
        writeRawState(f.runDir, { agent_pack: packIdentity() })
        const passed = checkAgentPack(f.runDir)
        return { failed, passed }
      },
      assert: (res) => {
        const pair = res as { failed: { ok: boolean }; passed: { ok: boolean } }
        assert.equal(pair.failed.ok, false)
        assert.equal(pair.passed.ok, true)
      },
      cleanup: cleanupFixture,
    },
    symlink: {
      name: 'symlinked state.json fails closed',
      setup: () => {
        const f = makeCaseFixture('gc-pack-sym-')
        const outsideState = path.join(f.outsideDir, 'state.json')
        fs.copyFileSync(path.join(f.runDir, 'state.json'), outsideState)
        fs.rmSync(path.join(f.runDir, 'state.json'))
        fs.symlinkSync(outsideState, path.join(f.runDir, 'state.json'))
        return f
      },
      act: f => checkAgentPack(f.runDir),
      assert: (res) => { assert.equal((res as { ok: boolean }).ok, false) },
      cleanup: cleanupFixture,
    },
    unreadable: {
      name: 'directory-shaped state.json returns ok:false cleanly',
      setup: () => {
        const f = makeCaseFixture('gc-pack-unread-')
        fs.rmSync(path.join(f.runDir, 'state.json'))
        fs.mkdirSync(path.join(f.runDir, 'state.json'))
        return f
      },
      act: f => checkAgentPack(f.runDir),
      assert: (res) => { assert.equal((res as { ok: boolean }).ok, false) },
      cleanup: cleanupFixture,
    },
  })
})

test('guard contract: presentEvidenceInvalidation clears all 6 canonical cells plus symlink and unreadable', async () => {
  const writeMarker = (runDir: string, content: unknown): void => {
    fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
    const text = typeof content === 'string' ? content : `${JSON.stringify(content, null, 2)}\n`
    fs.writeFileSync(path.join(runDir, 'logs/present.invalidated.json'), text, 'utf8')
  }

  await assertGuardContract({
    guardName: 'presentEvidenceInvalidation',
    missing: {
      name: 'absent invalidation marker returns null',
      setup: () => makeCaseFixture('gc-inv-missing-'),
      act: f => presentEvidenceInvalidation(f.runDir),
      assert: (res) => { assert.equal(res, null) },
      cleanup: cleanupFixture,
    },
    malformed: {
      name: 'malformed JSON marker fails closed with MAX_SAFE_INTEGER watermark',
      setup: () => {
        const f = makeCaseFixture('gc-inv-malformed-')
        writeMarker(f.runDir, '{corrupt')
        return f
      },
      snapshot: f => fileHashes(f.runDir),
      act: f => presentEvidenceInvalidation(f.runDir),
      assert: (res) => {
        assert.deepEqual(res, {
          at: Number.MAX_SAFE_INTEGER,
          sessionId: null,
          watermark: { kind: 'seq', maxSeq: Number.MAX_SAFE_INTEGER },
        })
      },
      cleanup: cleanupFixture,
    },
    staleIdentity: {
      name: 'negative max_seq sentinel fails closed to MAX_SAFE_INTEGER',
      setup: () => {
        const f = makeCaseFixture('gc-inv-stale-')
        writeMarker(f.runDir, { invalidated_at: '2026-12-21T00:00:00.000Z', session_id: 'session-old', max_seq: -1 })
        return f
      },
      act: f => presentEvidenceInvalidation(f.runDir),
      assert: (res) => {
        assert.deepEqual((res as { watermark: unknown }).watermark, { kind: 'seq', maxSeq: Number.MAX_SAFE_INTEGER })
      },
      cleanup: cleanupFixture,
    },
    freshIdentity: {
      name: 'valid non-negative max_seq returns seq watermark',
      setup: () => {
        const f = makeCaseFixture('gc-inv-fresh-')
        writeMarker(f.runDir, { invalidated_at: '2026-12-21T00:00:00.000Z', session_id: 'session-new', max_seq: 12 })
        return f
      },
      act: f => presentEvidenceInvalidation(f.runDir),
      assert: (res) => {
        const out = res as { sessionId: string | null; watermark: unknown }
        assert.equal(out.sessionId, 'session-new')
        assert.deepEqual(out.watermark, { kind: 'seq', maxSeq: 12 })
      },
      cleanup: cleanupFixture,
    },
    sameAndCrossSession: {
      sameSession: {
        name: 'null max_seq returns since_rerun discriminated union for same session',
        setup: () => {
          const f = makeCaseFixture('gc-inv-same-')
          writeMarker(f.runDir, { invalidated_at: '2026-12-21T00:00:00.000Z', session_id: 'session-same', max_seq: null })
          return f
        },
        act: f => presentEvidenceInvalidation(f.runDir),
        assert: (res) => { assert.deepEqual((res as { watermark: unknown }).watermark, { kind: 'since_rerun' }) },
        cleanup: cleanupFixture,
      },
      crossSession: {
        name: 'null session_id marker stays fail-closed as since_rerun across sessions',
        setup: () => {
          const f = makeCaseFixture('gc-inv-cross-')
          writeMarker(f.runDir, { invalidated_at: '2026-12-21T00:00:00.000Z', session_id: null })
          return f
        },
        act: f => presentEvidenceInvalidation(f.runDir),
        assert: (res) => {
          const out = res as { sessionId: string | null; watermark: unknown }
          assert.equal(out.sessionId, null)
          assert.deepEqual(out.watermark, { kind: 'since_rerun' })
        },
        cleanup: cleanupFixture,
      },
    },
    retryAfterFailure: {
      name: 'replacing corrupt marker with valid marker yields exact seq watermark',
      setup: () => {
        const f = makeCaseFixture('gc-inv-retry-')
        writeMarker(f.runDir, '{bad')
        return f
      },
      act: (f) => {
        const first = presentEvidenceInvalidation(f.runDir)
        writeMarker(f.runDir, { invalidated_at: '2026-12-21T01:00:00.000Z', session_id: 'session-ok', max_seq: 4 })
        const second = presentEvidenceInvalidation(f.runDir)
        return { first, second }
      },
      assert: (res) => {
        const pair = res as { first: { watermark: unknown }; second: { watermark: unknown } }
        assert.deepEqual(pair.first.watermark, { kind: 'seq', maxSeq: Number.MAX_SAFE_INTEGER })
        assert.deepEqual(pair.second.watermark, { kind: 'seq', maxSeq: 4 })
      },
      cleanup: cleanupFixture,
    },
    symlink: {
      name: 'symlinked invalidation marker fails closed',
      setup: () => {
        const f = makeCaseFixture('gc-inv-sym-')
        const outside = path.join(f.outsideDir, 'present.invalidated.json')
        fs.writeFileSync(outside, JSON.stringify({ invalidated_at: '2026-12-21T00:00:00.000Z', max_seq: 0 }), 'utf8')
        fs.mkdirSync(path.join(f.runDir, 'logs'), { recursive: true })
        fs.symlinkSync(outside, path.join(f.runDir, 'logs/present.invalidated.json'))
        return f
      },
      act: f => presentEvidenceInvalidation(f.runDir),
      assert: (res) => {
        assert.deepEqual((res as { watermark: unknown }).watermark, { kind: 'seq', maxSeq: Number.MAX_SAFE_INTEGER })
      },
      cleanup: cleanupFixture,
    },
    unreadable: {
      name: 'directory-shaped invalidation marker fails closed',
      setup: () => {
        const f = makeCaseFixture('gc-inv-unread-')
        fs.mkdirSync(path.join(f.runDir, 'logs/present.invalidated.json'), { recursive: true })
        return f
      },
      act: f => presentEvidenceInvalidation(f.runDir),
      assert: (res) => {
        assert.deepEqual((res as { watermark: unknown }).watermark, { kind: 'seq', maxSeq: Number.MAX_SAFE_INTEGER })
      },
      cleanup: cleanupFixture,
    },
  })
})

test('negative control: assertGuardContract fails when a guard fails open on malformed or symlink cells', async () => {
  const buggyGuard = (input: string): { ok: boolean } => (input === 'stale' ? { ok: false } : { ok: true })
  await assert.rejects(
    () => assertGuardContract({
      guardName: 'buggyFailOpenGuard',
      missing: { setup: () => 'missing', act: buggyGuard, assert: (r) => { assert.equal((r as { ok: boolean }).ok, true) } },
      malformed: { setup: () => 'malformed', act: buggyGuard, assert: (r) => { assert.equal((r as { ok: boolean }).ok, false) } },
      staleIdentity: { setup: () => 'stale', act: buggyGuard, assert: (r) => { assert.equal((r as { ok: boolean }).ok, false) } },
      freshIdentity: { setup: () => 'fresh', act: buggyGuard, assert: (r) => { assert.equal((r as { ok: boolean }).ok, true) } },
      sameAndCrossSession: {
        sameSession: { setup: () => 'same', act: buggyGuard, assert: (r) => { assert.equal((r as { ok: boolean }).ok, true) } },
        crossSession: { setup: () => 'cross', act: buggyGuard, assert: (r) => { assert.equal((r as { ok: boolean }).ok, true) } },
      },
      retryAfterFailure: { setup: () => 'retry', act: buggyGuard, assert: (r) => { assert.equal((r as { ok: boolean }).ok, true) } },
      symlink: { setup: () => 'symlink', act: buggyGuard, assert: (r) => { assert.equal((r as { ok: boolean }).ok, false) } },
    }),
    /malformed.*symlink|2 cell\(s\)/s,
  )
})
