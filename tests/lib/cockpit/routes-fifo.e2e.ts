import { test } from 'vitest'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { writeRunSetMarker } from '../../../packages/bizsim-pack/src/lib/case-create.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

test('a FIFO state.json is refused as a non-regular file and the host keeps serving other routes', () => {
  const root = tempDir('bsim-routes-fifo-')
  const project = path.join(root, 'project')
  const runs = path.join(project, 'runs')
  fs.mkdirSync(runs, { recursive: true })
  writeRunSetMarker(runs)
  const runDir = path.join(runs, 'case-fifo')
  initRun({ runDir, bpPath: BP, runType: 'decision_review' })

  const statePath = path.join(runDir, 'state.json')
  fs.rmSync(statePath, { force: true })
  execFileSync('mkfifo', [statePath])

  const script = `
    import assert from 'node:assert/strict'
    import { Readable } from 'node:stream'
    import { registerCockpitRoutes } from './packages/bizsim-pack/src/cockpit/routes.ts'
    const routes = new Map()
    registerCockpitRoutes({
      connection: { admit: () => ({ peer: {} }) },
      webServer: { register: (def) => { routes.set(def.path, def.handler); return () => {} } },
    })
    async function call(p, opts = {}) {
      const h = routes.get(p)
      const req = Object.assign(Readable.from(opts.body ? [JSON.stringify(opts.body)] : []), {
        method: opts.method ?? 'GET',
        url: opts.query ? p + '?' + opts.query : p,
      })
      const out = { status: 0, raw: '' }
      await h(req, { writeHead: (s) => { out.status = s }, end: (d = '') => { out.raw = d } })
      return { status: out.status, json: JSON.parse(out.raw) }
    }
    const proj = await call('/bizsim/projection', { query: 'run=' + encodeURIComponent(process.argv[1]) })
    assert.equal(proj.status, 400)
    assert.equal(proj.json.code, 'state-unreadable')
    const cases = await call('/bizsim/cases', { method: 'POST', body: { paths: [process.argv[2]] } })
    assert.equal(cases.status, 200)
  `
  const res = spawnSync(
    process.execPath,
    ['--import', 'tsx/esm', '--input-type=module', '-e', script, runDir, project],
    { cwd: process.cwd(), encoding: 'utf8', timeout: 3000 },
  )
  assert.equal(
    res.status,
    0,
    `FIFO projection must fail closed without hanging host (status=${String(res.status)} err=${res.error?.message ?? ''} stderr=${res.stderr})`,
  )
})
