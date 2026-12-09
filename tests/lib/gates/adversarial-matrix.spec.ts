import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { GATES, runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { registerCockpitRoutes, type CockpitRouteRequest, type CockpitRouteResponse } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { CORRUPT_JSON, createAdversarialWorld } from '../../helpers/adversarial.ts'
import { writeBasis } from '../../helpers/run.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'

function makeResponseCapture() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    writeHead(status: number, headers: Record<string, string> = {}) {
      this.statusCode = status
      this.headers = headers
    },
    end(payload = '') {
      this.body = payload
    },
  }
}

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

function fakeReq(method: string | undefined, url: string | undefined, jsonBody: unknown = null) {
  const chunks = jsonBody === null ? [] : [Buffer.from(JSON.stringify(jsonBody), 'utf8')]
  const stream = Readable.from(chunks)
  return Object.assign(stream, { method, url })
}

test('auto-enumerated GATES fail closed without uncaught exceptions on symlinked, directory-colliding, and corrupt inputs', () => {
  const world = createAdversarialWorld()
  const snap = world.snapshot()

  const singleGates = GATES.filter(name => name !== 'all' && name !== 'full')
  assert.ok(singleGates.length >= 15, 'expected all registered individual gates')

  // 1. Symlink-poisoned run across artifact slots
  const symRun = path.join(world.root, 'sym-gates-ws', 'runs', 'case-sym')
  fs.cpSync(world.runDir, symRun, { recursive: true })
  for (const rel of [
    'RUN_RECORD.md',
    'basis/BASIS.md',
    'basis/sources.json',
    'scenarios/SCENARIO_MATRIX.md',
    'assessment/ASSESSMENT.md',
    'assessment/DECISION.json',
    'deliverables/FINAL.md',
    'panel/PANEL.md',
    'pev/PEV.md',
    'logs/checks.md',
    'logs/present.jsonl',
  ]) {
    const abs = path.join(symRun, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.rmSync(abs, { force: true, recursive: true })
    fs.symlinkSync(world.outsideSecret, abs)
  }

  for (const gate of singleGates) {
    const res = runGate(symRun, gate)
    assert.equal(typeof res.ok, 'boolean', `gate ${gate} must return structured result`)
    assert.ok(Array.isArray(res.errors), `gate ${gate} must return errors array`)
    if (!['pack', 'pev', 'plan'].includes(gate)) assert.equal(res.ok, false, `gate ${gate} must fail on poisoned run`)
    assert.ok(!res.errors.join('\n').includes('TOP-SECRET-CANARY-BYTES'), `gate ${gate} must never leak secret bytes`)
  }

  // Symlinked state.json must fail EVERY single gate including pack, pev, and plan.
  const symStateRun = path.join(world.root, 'sym-state-ws', 'runs', 'case-sym-state')
  fs.cpSync(world.runDir, symStateRun, { recursive: true })
  fs.rmSync(path.join(symStateRun, 'state.json'), { force: true })
  fs.symlinkSync(world.outsideSecret, path.join(symStateRun, 'state.json'))
  for (const gate of singleGates) {
    const res = runGate(symStateRun, gate)
    assert.equal(res.ok, false, `gate ${gate} must fail when state.json is a symlink`)
    assert.ok(!res.errors.join('\n').includes('TOP-SECRET-CANARY-BYTES'), `gate ${gate} must not leak state symlink target`)
  }

  // 2. Directory-at-file collisions and corrupted state.json
  for (const [kind, body] of CORRUPT_JSON) {
    const badRun = path.join(world.root, `bad-gates-${kind}`, 'runs', 'case-bad')
    fs.cpSync(world.runDir, badRun, { recursive: true })
    fs.writeFileSync(path.join(badRun, 'state.json'), body ?? '', 'utf8')
    fs.rmSync(path.join(badRun, 'deliverables', 'FINAL.md'), { force: true })
    fs.mkdirSync(path.join(badRun, 'deliverables', 'FINAL.md'), { recursive: true })

    const allRes = runGate(badRun, 'all')
    assert.equal(allRes.ok, false, `${kind} state must fail runGate(all)`)
    assert.ok(allRes.errors.length > 0)
  }

  world.assertIntact(snap, 'gate adversarial matrix')
})

test('cockpit read routes fail closed cleanly on symlinks, run sets, dir collisions, and malformed JSON', async () => {
  const world = createAdversarialWorld()
  const snap = world.snapshot()

  const handlers = new Map<string, RouteHandler>()
  registerCockpitRoutes({
    connection: { requestRejection: () => undefined },
    webServer: {
      register(route) {
        handlers.set(route.path, route.handler)
        return () => handlers.delete(route.path)
      },
    },
    get() {
      return null
    },
  })

  const finalDir = path.join(world.runDir, 'deliverables')
  fs.mkdirSync(finalDir, { recursive: true })
  fs.symlinkSync(world.outsideSecret, path.join(finalDir, 'FINAL.md'))

  const routes: Array<[string, string, Record<string, unknown>?]> = [
    ['GET', `/bizsim/projection?run=${encodeURIComponent(world.runDir)}`],
    ['GET', `/bizsim/projection?run=${encodeURIComponent(path.join(world.fixtureWs, 'runs'))}`],
    ['GET', `/bizsim/projection?run=${encodeURIComponent(path.join(world.root, 'missing-case'))}`],
    ['GET', `/bizsim/projection?run=${encodeURIComponent(world.runDir)}&detail=process`],
    ['GET', `/bizsim/final?run=${encodeURIComponent(world.runDir)}`],
    ['GET', `/bizsim/final?run=${encodeURIComponent(world.linkCase)}`],
    ['GET', `/bizsim/final?run=${encodeURIComponent(path.join(world.fixtureWs, 'runs'))}`],
    ['GET', '/bizsim/workspace'],
    ['POST', '/bizsim/cases', { paths: [world.runsSymlinkWs] }],
    ['POST', '/bizsim/cases', { paths: [world.runsFileWs] }],
    ['POST', '/bizsim/cases', { paths: [path.join(world.fixtureWs, 'runs')] }],
    ['GET', `/bizsim/run-settings?workspace=${encodeURIComponent(world.runsSymlinkWs)}`],
    ['GET', `/bizsim/run-settings?workspace=${encodeURIComponent(world.fixtureWs)}`],
  ]

  // Also test corrupted runs/_run-settings.json (returns 500 machine error without crashing handler).
  fs.writeFileSync(path.join(world.fixtureWs, 'runs', '_run-settings.json'), '{"truncated":', 'utf8')

  // The symlinked FINAL has its own refusal code: a broad catch-all would still
  // answer 400 without leaking, so the code is what proves containment was seen.
  {
    const handler = handlers.get('/bizsim/final')
    assert.ok(handler)
    const res = makeResponseCapture()
    await handler(fakeReq('GET', `/bizsim/final?run=${encodeURIComponent(world.runDir)}`, null), res)
    assert.match(res.body, /"code":"symlink-final"/)
  }

  for (const [method, url, body] of routes) {
    const pathname = url.split('?')[0] ?? ''
    const handler = handlers.get(pathname)
    assert.ok(handler, `missing route ${pathname}`)
    const route = handler
    const res = makeResponseCapture()
    await route(fakeReq(method, url, body ?? null), res)
    assert.ok(res.statusCode >= 200 && res.statusCode < 600, `${method} ${url} returned invalid status ${res.statusCode}`)
    assert.ok(!res.body.includes('TOP-SECRET-CANARY-BYTES'), `${method} ${url} leaked outside secret through symlink`)
  }

  // Symlinked FINAL.md must specifically refuse 400 (never 200).
  const finalRes = makeResponseCapture()
  await handlers.get('/bizsim/final')!(fakeReq('GET', `/bizsim/final?run=${encodeURIComponent(world.runDir)}`), finalRes)
  assert.equal(finalRes.statusCode, 400)

  // Directory at deliverables/FINAL.md must refuse 400 as a non-regular file.
  fs.rmSync(path.join(finalDir, 'FINAL.md'), { force: true })
  fs.mkdirSync(path.join(finalDir, 'FINAL.md'), { recursive: true })
  const dirFinalRes = makeResponseCapture()
  await handlers.get('/bizsim/final')!(fakeReq('GET', `/bizsim/final?run=${encodeURIComponent(world.runDir)}`), dirFinalRes)
  assert.equal(dirFinalRes.statusCode, 400)

  // Symlinked runs/ workspace in POST /bizsim/cases must refuse 400.
  const casesRes = makeResponseCapture()
  await handlers.get('/bizsim/cases')!(fakeReq('POST', '/bizsim/cases', { paths: [world.runsSymlinkWs] }), casesRes)
  assert.equal(casesRes.statusCode, 400)

  world.assertIntact(snap, 'cockpit read routes adversarial matrix')
})

test('checkBasis fails closed when state.json is corrupt or symlink-escaped even with valid BASIS artifacts', () => {
  const world = createAdversarialWorld()
  const snap = world.snapshot()

  const makeValidBasisRun = (name: string) => {
    const runDir = path.join(world.root, name, 'runs', 'case-basis')
    fs.cpSync(world.runDir, runDir, { recursive: true })
    writeBasis(runDir)
    assert.equal(runGate(runDir, 'basis').ok, true, `${name} starts valid`)
    return runDir
  }

  // Corrupt state.json
  const corruptRun = makeValidBasisRun('basis-corrupt-ws')
  fs.writeFileSync(path.join(corruptRun, 'state.json'), '{bad json', 'utf8')
  const corruptRes = runGate(corruptRun, 'basis')
  assert.equal(corruptRes.ok, false)
  assert.ok(corruptRes.errors.some(e => /state/i.test(e)), corruptRes.errors.join('; '))

  // Escaping symlink state.json
  const symRun = makeValidBasisRun('basis-sym-ws')
  fs.rmSync(path.join(symRun, 'state.json'), { force: true })
  fs.symlinkSync(world.outsideSecret, path.join(symRun, 'state.json'))
  const symRes = runGate(symRun, 'basis')
  assert.equal(symRes.ok, false)
  assert.ok(symRes.errors.some(e => /G18|symlink|state/i.test(e)), symRes.errors.join('; '))

  // Boundary: legitimate v0 legacy state.json (without run_schema_version) still skips frame_ref.
  const legacyRun = makeValidBasisRun('basis-legacy-ws')
  const stFile = path.join(legacyRun, 'state.json')
  const st = JSON.parse(fs.readFileSync(stFile, 'utf8')) as RunState & Record<string, unknown>
  delete st.run_schema_version
  delete st.created_with
  delete st.agent_pack
  fs.writeFileSync(stFile, `${JSON.stringify(st, null, 2)}\n`, 'utf8')
  assert.equal(runGate(legacyRun, 'basis').ok, true)

  world.assertIntact(snap, 'basis corrupt/symlink state')
})
