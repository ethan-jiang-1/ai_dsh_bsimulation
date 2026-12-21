import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { buildProcessDetail } from '../../../packages/bizsim-pack/src/cockpit/process.ts'
import {
  registerCockpitRoutes,
  type CockpitRouteRequest,
  type CockpitRouteResponse,
} from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

function invokeRoute(handler: RouteHandler, reqUrl: string): Promise<{ status: number; text: string }> {
  return new Promise((resolve) => {
    let status = 0
    const res: CockpitRouteResponse = {
      writeHead(code) { status = code },
      end(raw = '{}') { resolve({ status, text: raw }) },
    }
    void handler({ method: 'GET', url: reqUrl }, res)
  })
}

function projectionRoute(): RouteHandler {
  const routes = new Map<string, RouteHandler>()
  registerCockpitRoutes(
    {
      connection: { admit: () => ({ peer: {} }) },
      webServer: {
        register: (def: { path: string; handler: RouteHandler }) => {
          routes.set(def.path, def.handler)
          return () => {}
        },
      },
      logger: () => ({ info() {}, warn() {}, error() {} }),
    },
  )
  const handler = routes.get('/bizsim/projection')
  assert.ok(handler)
  return handler
}

test('detail=process errors never carry the absolute run directory', async () => {
  const root = tempDir('bsim-process-portable-')
  const runDir = path.join(root, 'runs', 'case-portable')
  initRun({ runDir, bpPath: BP, runType: 'quick_review', question: 'Portable detail?' })

  // Replace the artifacts handed to readBounded with directories, so the
  // failure path that used to prefix the absolute path is exercised.
  fs.mkdirSync(path.join(runDir, 'logs'), { recursive: true })
  fs.rmSync(path.join(runDir, 'logs', 'checks.md'), { recursive: true, force: true })
  fs.mkdirSync(path.join(runDir, 'logs', 'checks.md'))
  fs.mkdirSync(path.join(runDir, 'pev', 'a', 'iter-1'), { recursive: true })
  fs.mkdirSync(path.join(runDir, 'pev', 'a', 'iter-1', 'VALIDATE.md'))
  fs.mkdirSync(path.join(runDir, 'panel', 'verdicts', 'finance.json'), { recursive: true })

  const detail = buildProcessDetail(runDir, readState(runDir))
  const joined = detail.errors.join('\n')
  assert.ok(detail.errors.length > 0)
  assert.equal(joined.includes(runDir), false, `process errors leak the run directory:\n${joined}`)
  assert.ok(detail.errors.some(line => line.startsWith('logs/checks.md:')), joined)
  assert.ok(detail.errors.some(line => line.startsWith('pev/a/iter-1/VALIDATE.md:')), joined)
  assert.ok(detail.errors.some(line => line.startsWith('panel/verdicts/finance.json:')), joined)

  // The public route body is the contract surface: it must be portable too.
  const handler = projectionRoute()
  const bad = await invokeRoute(handler, `/bizsim/projection?detail=process&run=${encodeURIComponent(runDir)}`)
  assert.equal(bad.status, 200)
  assert.equal(bad.text.includes(runDir), false, `detail=process route leaks the run directory: ${bad.text}`)
  const badBody = JSON.parse(bad.text) as { schema?: string; errors?: string[] }
  assert.equal(badBody.schema, 'bizsim-process/1')
  assert.ok((badBody.errors ?? []).length > 0)

  // Keep the valid detail=process output shape.
  const cleanDir = path.join(root, 'runs', 'case-clean')
  initRun({ runDir: cleanDir, bpPath: BP, runType: 'quick_review', question: 'Clean detail?' })
  const clean = await invokeRoute(handler, `/bizsim/projection?detail=process&run=${encodeURIComponent(cleanDir)}`)
  assert.equal(clean.status, 200)
  const cleanBody = JSON.parse(clean.text) as { schema?: string; phases?: unknown[]; errors?: string[] }
  assert.equal(cleanBody.schema, 'bizsim-process/1')
  assert.equal(cleanBody.phases?.length, 8)
  assert.deepEqual(cleanBody.errors, [])
})
