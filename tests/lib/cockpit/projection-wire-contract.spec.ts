import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'vitest'

import { readCases } from '../../../packages/bizsim-pack/src/cockpit/cases.ts'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import {
  registerCockpitRoutes,
  type CockpitRouteRequest,
  type CockpitRouteResponse,
} from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { createRetryBreakerTracker } from '../../../packages/bizsim-pack/src/host/retry-breaker.ts'
import { readRunSettingsResult, writeRunSettings } from '../../../packages/bizsim-pack/src/lib/run-settings.ts'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { readState, mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { advance as advanceCmd } from '../../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts'
import { decide as decideCmd } from '../../../packages/bizsim-pack/scripts/bsim/commands/ledger.ts'
import { ensureBrief } from '../../helpers/brief.ts'
import {
  confirmFrame,
  freshRun,
  workspaceOf,
  writeAssessment,
  writeBasis,
  writePanel,
  writePevLane,
  writeScenarios,
} from '../../helpers/run.ts'

const SNAPSHOT_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../fixtures/cockpit/projection-wire-snapshot.json',
)

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

function quiet<T>(fn: () => T): T {
  const out = process.stdout.write.bind(process.stdout)
  const err = process.stderr.write.bind(process.stderr)
  process.stdout.write = () => true
  process.stderr.write = () => true
  try {
    return fn()
  } finally {
    process.stdout.write = out
    process.stderr.write = err
  }
}

function advance(runDir: string, to: string): void {
  quiet(() => advanceCmd.run({ positional: ['advance', runDir], flags: { to } }))
}

function seedReviewedRun(): string {
  const runDir = freshRun({ type: 'decision_review' })
  confirmFrame(runDir)
  advance(runDir, 'framed')
  writeBasis(runDir)
  advance(runDir, 'basis')
  quiet(() => decideCmd.run({
    positional: ['decide', runDir, '--owner', 'operator'],
    flags: { type: 'basis_authorize', option: 'approve', digest: basisDigest(runDir), owner: 'operator' },
  }))
  writeScenarios(runDir)
  advance(runDir, 'simulated')
  writePanel(runDir)
  writePevLane(runDir, 'pev/a', 1, 'pass')
  writeAssessment(runDir)
  advance(runDir, 'reviewed')
  ensureBrief(runDir)
  return runDir
}

function invokeRoute(handler: RouteHandler, url: string): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve) => {
    let status = 0
    const res: CockpitRouteResponse = {
      writeHead(code) { status = code },
      end(raw = '{}') { resolve({ status, body: JSON.parse(raw) }) },
    }
    void handler({ method: 'GET', url }, res)
  })
}

function routesFor(retryBreaker?: ReturnType<typeof createRetryBreakerTracker>): Map<string, RouteHandler> {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes({
    connection: { admit: () => ({ peer: {} }) },
    webServer: {
      register: (def: { path: string; handler: RouteHandler }) => {
        routes.set(def.path, def.handler)
        return () => {}
      },
    },
    logger: () => ({ info() {}, warn() {}, error() {} }),
  }, retryBreaker ? { retryBreaker } : {})
  return routes
}

/** Replace only unstable run roots and timestamps; everything else is the literal wire text. */
function normalize(value: unknown, workspace: string): unknown {
  if (typeof value === 'string') {
    let text = value.split(path.resolve(workspace)).join('<WORKSPACE>')
    text = text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, '<TIMESTAMP>')
    text = text.replace(/\b[a-f0-9]{64}\b/g, '<HEX>')
    return text
  }
  if (Array.isArray(value)) return value.map(item => normalize(item, workspace))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value).sort()) {
      out[key] = normalize((value as Record<string, unknown>)[key], workspace)
    }
    return out
  }
  return value
}

async function wireSnapshot(): Promise<unknown> {
  const runDir = seedReviewedRun()
  const workspace = workspaceOf(runDir)
  mutateState(runDir, (state) => { state.session_id = 'session-wire-contract' })

  const routes = routesFor()
  const reviewed = await invokeRoute(routes.get('/bizsim/projection')!, `/bizsim/projection?run=${encodeURIComponent(runDir)}`)
  assert.equal(reviewed.status, 200)

  const tracker = createRetryBreakerTracker()
  tracker.streaks.set('session-wire-contract', {
    signature: 'error:write:BIZSIM_HITL_WRITE_DENIED',
    threshold: 3,
    count: 3,
    stateRunDir: runDir,
    stateFingerprint: null,
  })
  const breakerRoutes = routesFor(tracker)
  const withBreaker = await invokeRoute(
    breakerRoutes.get('/bizsim/projection')!,
    `/bizsim/projection?run=${encodeURIComponent(runDir)}&session=session-wire-contract`,
  )
  assert.equal(withBreaker.status, 200)

  const noRun = await invokeRoute(routes.get('/bizsim/projection')!, '/bizsim/projection')
  const state = readState(runDir)
  writeRunSettings(workspace, { pace: 'fast', evidence: 'bp_only', output: 'brief', locale: 'zh' })
  const settings = readRunSettingsResult(workspace)

  return normalize({
    reviewedProjection: reviewed.body,
    reviewedProjectionWithBreaker: withBreaker.body,
    reviewedProcess: buildProcessDetail(runDir, state),
    reviewedStudio: buildStudioDetail(runDir, state),
    noRunProjection: noRun.body,
    cases: readCases([workspace]),
    settings: settings.ok ? settings : { ok: false },
  }, workspace)
}

test('legal cockpit wire JSON matches the recorded characterisation snapshot', async () => {
  const snapshot = await wireSnapshot()
  const actual = `${JSON.stringify(snapshot, null, 2)}\n`
  if (process.env.BSIM_UPDATE_WIRE_SNAPSHOT === '1') {
    fs.mkdirSync(path.dirname(SNAPSHOT_FILE), { recursive: true })
    fs.writeFileSync(SNAPSHOT_FILE, actual)
  }
  const expected = fs.readFileSync(SNAPSHOT_FILE, 'utf8')
  assert.equal(actual, expected, 'legal cockpit wire JSON must not change for legal requests')
}, 30_000)

test('breaker metadata is produced by buildProjection, not spread by the route', async () => {
  const runDir = seedReviewedRun()
  mutateState(runDir, (state) => { state.session_id = 'session-wire-contract' })
  const tracker = createRetryBreakerTracker()
  tracker.streaks.set('session-wire-contract', {
    signature: 'error:write:BIZSIM_HITL_WRITE_DENIED',
    threshold: 3,
    count: 3,
    stateRunDir: runDir,
    stateFingerprint: null,
  })
  const plain = buildProjection(runDir)
  assert.equal('breaker' in plain, false, 'no active breaker must add no wire key')
  const breaker = buildProjection(runDir, { retryBreaker: tracker, sessionId: 'session-wire-contract' }).breaker
  assert.ok(breaker && typeof breaker === 'object', 'buildProjection must emit the breaker snapshot itself')
  assert.equal(breaker.active, true)
}, 30_000)
