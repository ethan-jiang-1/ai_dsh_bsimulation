import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'
import { webEgressDecision } from '../../packages/bizsim-pack/src/hitl/egress.ts'
import { registerCockpitRoutes } from '../../packages/bizsim-pack/src/cockpit/routes.ts'
import { resolveRunForSession } from '../../packages/bizsim-pack/src/host/workspace.ts'
import { buildProjection } from '../../packages/bizsim-pack/src/cockpit/projection.ts'
import { buildProcessDetail } from '../../packages/bizsim-pack/src/cockpit/process.ts'
import { readCases } from '../../packages/bizsim-pack/src/cockpit/cases.ts'
import { checkAgentPack } from '../../packages/bizsim-pack/src/lib/gates/agent-pack.ts'
import { checkBrief } from '../../packages/bizsim-pack/src/lib/gates/brief.ts'
import { appendDecision } from '../../packages/bizsim-pack/src/lib/ledger.ts'
import { checkFinal } from '../../packages/bizsim-pack/src/lib/gates/final.ts'
import { checkSources } from '../../packages/bizsim-pack/src/lib/gates/sources.ts'
import { readSetupRegistry } from '../../packages/bizsim-pack/src/lib/setup-record.ts'
import { mutateState, readState, sha256 } from '../../packages/bizsim-pack/src/lib/state.ts'
import { initRun } from '../../packages/bizsim-pack/src/lib/init.ts'
import { BP, bsim, freshRun } from '../helpers/run.ts'
import { tempDir, writeFile } from '../helpers/paths.ts'

const LEGACY_FIXTURES = fileURLToPath(new URL('../fixtures/legacy-homes', import.meta.url))

function copyDirWithTokens(src: string, dst: string, replacements: Record<string, string>) {
  fs.mkdirSync(dst, { recursive: true })
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name)
    const to = path.join(dst, entry.name)
    if (entry.isDirectory()) {
      copyDirWithTokens(from, to, replacements)
      continue
    }
    let body = fs.readFileSync(from, 'utf8')
    for (const [token, value] of Object.entries(replacements)) {
      body = body.replaceAll(token, value)
    }
    fs.writeFileSync(to, body, 'utf8')
  }
}

test('cross-consumer differential matrix agrees across CLI, Cockpit, Host, and Gates on healthy, corrupt, null-JSON, and escaped cases', () => {
  const root = tempDir('bsim-xconsumer-')
  const outside = path.join(root, 'outside-secret.txt')
  fs.writeFileSync(outside, 'TOP-SECRET-CANARY\n', 'utf8')
  const outsideHashBefore = sha256(fs.readFileSync(outside, 'utf8'))

  // Case A: healthy v11 run
  const healthyRun = freshRun({ type: 'quick_review' })
  assert.equal(bsim(['status', healthyRun]).status, 0)
  const healthyProj = buildProjection(healthyRun)
  assert.ok(healthyProj.run.id)
  const healthyProc = buildProcessDetail(healthyRun, readState(healthyRun))
  assert.equal(healthyProc.schema, 'bizsim-process/1')
  assert.equal(checkAgentPack(healthyRun).ok, true)

  // Case B: corrupt state.json -> every consumer fails closed or flags row.error
  const corruptWs = path.join(root, 'corrupt-ws')
  const corruptRun = path.join(corruptWs, 'runs', 'case-corrupt')
  initRun({ runDir: corruptRun, bpPath: BP, runType: 'quick_review' })
  fs.writeFileSync(path.join(corruptRun, 'state.json'), '{bad-json', 'utf8')

  assert.notEqual(bsim(['status', corruptRun]).status, 0, 'CLI refuses corrupt state.json')
  assert.throws(() => buildProjection(corruptRun), /JSON|parse|Unexpected/i)
  assert.equal(checkAgentPack(corruptRun).ok, false)
  const [corruptCases] = readCases([corruptWs])
  assert.ok(corruptCases, 'readCases must return the corrupt workspace row')
  assert.ok(corruptCases.runs[0]?.error, 'readCases marks corrupt row with error')
  assert.equal(webEgressDecision(corruptRun, 'web_search')?.kind, 'deny')

  // Case C: null-JSON DECISION.json -> unreadable:brief across consumers (never PASS)
  const nullBriefWs = path.join(root, 'null-brief-ws')
  const nullBriefRun = path.join(nullBriefWs, 'runs', 'case-null-brief')
  initRun({ runDir: nullBriefRun, bpPath: BP, runType: 'quick_review' })
  writeFile(path.join(nullBriefRun, 'assessment/DECISION.json'), 'null\n')

  const briefProj = buildProjection(nullBriefRun)
  assert.equal(briefProj.readiness.completeness, 'unreadable:brief')
  assert.ok(briefProj.errors.some(err => /object/i.test(err)))
  const briefCheck = bsim(['check', nullBriefRun, '--gate', 'brief'])
  assert.notEqual(briefCheck.status, 0, 'CLI brief gate refuses null-JSON DECISION.json')
  assert.equal(checkBrief(nullBriefRun).ok, false)

  // Case D: null-JSON basis/sources.json -> projection error, egress deny, sources gate fail
  const nullSrcRun = freshRun({ type: 'quick_review' })
  writeFile(path.join(nullSrcRun, 'basis/sources.json'), 'null\n')
  const srcProj = buildProjection(nullSrcRun)
  assert.ok(srcProj.errors.some(err => /basis\/sources\.json/.test(err)))
  assert.equal(webEgressDecision(nullSrcRun, 'web_search')?.kind, 'deny')
  assert.equal(checkSources(nullSrcRun).ok, false)
  const srcCli = bsim(['check', nullSrcRun, '--gate', 'sources'])
  assert.notEqual(srcCli.status, 0)

  // Case E: symlink-escaped deliverables/FINAL.md (G18)
  const escapedFinalRun = freshRun({ type: 'quick_review' })
  fs.mkdirSync(path.join(escapedFinalRun, 'deliverables'), { recursive: true })
  fs.symlinkSync(outside, path.join(escapedFinalRun, 'deliverables/FINAL.md'))
  // BUG-251: the gate returns data for a malformed document; it never throws.
  const escapedVerdict = checkFinal(escapedFinalRun)
  assert.equal(escapedVerdict.ok, false)
  assert.match(escapedVerdict.errors.join('; '), /G18|outside the case|FINAL/)
  const finalCli = bsim(['check', escapedFinalRun, '--gate', 'final'])
  assert.notEqual(finalCli.status, 0)
  const finalProj = buildProjection(escapedFinalRun)
  assert.ok(finalProj.errors.some(err => /FINAL\.md|G18|outside/i.test(err)))

  // Case F: symlink-escaped state.json -> host, egress, CLI, and pack gate refuse without touching canary
  const escapedStateWs = path.join(root, 'escaped-state-ws')
  const escapedStateRun = path.join(escapedStateWs, 'runs', 'case-escaped-state')
  initRun({ runDir: escapedStateRun, bpPath: BP, runType: 'quick_review' })
  fs.rmSync(path.join(escapedStateRun, 'state.json'))
  fs.symlinkSync(outside, path.join(escapedStateRun, 'state.json'))

  assert.notEqual(bsim(['status', escapedStateRun]).status, 0)
  assert.equal(checkAgentPack(escapedStateRun).ok, false)
  assert.equal(webEgressDecision(escapedStateRun, 'web_search')?.kind, 'deny')
  const sessionResolved = resolveRunForSession({ header: { cwd: escapedStateWs } })
  assert.notEqual(sessionResolved.run, escapedStateRun)
  assert.equal(sha256(fs.readFileSync(outside, 'utf8')), outsideHashBefore)
})

test('legacy-homes corpus materializes cleanly for v7 bundles, schema-1 setup, stale dead-PID locks, and legacy viewer sessions', () => {
  const work = tempDir('bsim-legacy-homes-')
  const home = path.join(work, 'home')
  const ws = path.join(work, 'workspace')
  const v7Run = path.join(ws, 'runs', 'case-legacy-v7')
  const digest = 'a'.repeat(64)

  copyDirWithTokens(path.join(LEGACY_FIXTURES, 'v7-case'), v7Run, {})
  copyDirWithTokens(path.join(LEGACY_FIXTURES, 'schema1-setup'), home, {
    __HOME__: home,
    __WORKSPACE__: ws,
    __PACK_DIGEST__: digest,
  })

  // 1. Retired v7 run bundle (< SUPPORTED_SCHEMA_MIN = 11): fail-closed on compat/mutations, read-only safe
  const v7Pack = checkAgentPack(v7Run)
  assert.equal(v7Pack.ok, false)
  assert.match(v7Pack.errors.join('; '), /v11\.\.v14/)
  const v7Proj = buildProjection(v7Run)
  assert.equal(v7Proj.legacy, true)
  assert.equal(v7Proj.pack_compat.status, 'incompatible')
  const [wsView] = readCases([ws])
  assert.ok(wsView, 'readCases must return the legacy workspace row')
  assert.equal(wsView.runs[0]?.ready, 'legacy')
  const statusRes = bsim(['status', v7Run], { DSH_HOME: home, BSIM_HOME: home })
  assert.equal(statusRes.status, 0, statusRes.stderr)
  assert.match(statusRes.stdout, /case-legacy-v7/)
  assert.throws(() => mutateState(v7Run, (next) => { next.iteration += 1 }), /outside this pack's supported range/)

  // 2. Schema-1 setup.json read-compatibility & doctor --data --json
  const registry = readSetupRegistry(home)
  assert.equal(registry?.schema, 1)
  assert.equal(registry?.record.profile, 'bizsim')
  const docRes = bsim(
    ['doctor', '--home', home, '--dsh', process.execPath, '--no-port', '--data', '--json'],
    { DSH_HOME: home, BSIM_HOME: home },
  )
  assert.notEqual(docRes.status, undefined)
  assert.ok(
    !(docRes.stderr + docRes.stdout).includes('unsupported schema'),
    `doctor must accept schema-1 setup.json: ${docRes.stdout} ${docRes.stderr}`,
  )

  // 3. Stale dead-PID .bsim.lock + .reclaim cleanup on live mutation (supported run)
  const liveRun = path.join(ws, 'runs', 'case-live-reclaim')
  initRun({ runDir: liveRun, bpPath: BP, runType: 'quick_review' })
  copyDirWithTokens(path.join(LEGACY_FIXTURES, 'stale-claim'), liveRun, {})
  const updated = mutateState(liveRun, (next) => { next.iteration += 1 })
  assert.equal(updated.iteration, 1)
  assert.equal(fs.existsSync(path.join(liveRun, '.bsim.lock')), false)
  assert.equal(fs.existsSync(path.join(liveRun, '.bsim.lock.reclaim')), false)

  // 4. Pre-upgrade blank non-transient viewer session with cwd === runDir
  const rawSession = fs.readFileSync(
    path.join(LEGACY_FIXTURES, 'legacy-viewer-sessions/blank-non-transient.jsonl'),
    'utf8',
  ).replaceAll('__RUN__', v7Run)
  const header = JSON.parse(rawSession.trim().split('\n')[0] ?? '') as { data: unknown }
  const resolved = resolveRunForSession({ header: header.data })
  assert.match(resolved.error ?? '', /legacy-cwd-is-run/)
  const [runAsWs] = readCases([v7Run])
  assert.ok(runAsWs, 'readCases must return the run-shaped row')
  assert.equal(runAsWs.legacyRun, true)
})

test('an unreadable runs directory degrades its own row across bsim list, readCases, and /bizsim/cases', async () => {
  const work = tempDir('bsim-eacces-runs-')
  const ws = path.join(work, 'ws')
  const runsDir = path.join(ws, 'runs')
  fs.mkdirSync(runsDir, { recursive: true })
  fs.chmodSync(runsDir, 0o000)
  try {
    if (process.getuid?.() === 0) return

    const listRes = bsim(['list', '--workspace', ws])
    assert.notEqual(listRes.status, 0)
    assert.match(listRes.stderr, /EACCES|permission/i)

    const [row] = readCases([ws])
    assert.equal(row?.isWorkspace, true, 'the workspace keeps its identity')
    assert.equal(row?.runs.length, 0)
    assert.equal(row?.error, 'runs directory is unreadable', 'one unreadable workspace degrades its own row')

    const handlers = new Map<string, unknown>()
    registerCockpitRoutes({
      connection: { admit: () => ({ peer: {} }) },
      webServer: {
        register(entry) {
          handlers.set(entry.path, entry.handler)
          return () => {}
        },
      },
    })
    const handler = handlers.get('/bizsim/cases') as ((req: unknown, res: unknown) => Promise<unknown>) | undefined
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ paths: [ws] }), 'utf8')]), { method: 'POST' })
    let statusCode = 0
    let rawBody = ''
    const res = {
      writeHead(code: number) { statusCode = code },
      end(chunk = '') { rawBody += chunk },
    }
    assert.ok(handler, 'the cases route is registered')
    await handler(req, res)
    assert.equal(statusCode, 200, rawBody)
    const body = JSON.parse(rawBody) as { cases?: Array<{ error?: string | null }> }
    assert.equal(body.cases?.[0]?.error, 'runs directory is unreadable')
  } finally {
    fs.chmodSync(runsDir, 0o755)
  }
})

test('webEgressDecision denies null-JSON research/plan.json without throwing', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeFile(path.join(runDir, 'basis/sources.json'), JSON.stringify({
    schema: 1,
    sources: [{
      source_id: 'SRC-001',
      kind: 'bp',
      locator: 'bp.md',
      owner: 'founder',
      sha256: 'a'.repeat(64),
      readiness: 'evidence_ready',
      sensitivity: 'public',
    }],
  }, null, 2))

  for (const payload of ['null\n', '[]\n', '{bad json\n']) {
    writeFile(path.join(runDir, 'research/plan.json'), payload)
    const decision = webEgressDecision(runDir, 'web_fetch', { url: 'https://example.com' })
    assert.equal(decision?.kind, 'deny')
    assert.match(decision?.reason ?? '', /research plan/i)
  }

  // Boundary: a human-recorded approval with a matching URL still returns null (allow).
  const decisionId = appendDecision(runDir, {
    type: 'research_approve',
    option: 'approve',
    owner: 'operator',
    note: 'plan=P-1',
  })
  writeFile(path.join(runDir, 'research/plan.json'), JSON.stringify({
    schema: 1,
    plan_id: 'P-1',
    status: 'approved',
    approved_by: decisionId,
    urls: [{ url: 'https://example.com', purpose: 'verify' }],
  }))
  assert.equal(webEgressDecision(runDir, 'web_fetch', { url: 'https://example.com' }), null)
})
