import { test, vi } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { BP, tempDir } from '../../helpers/paths.ts'

const fault = {
  specimenProcessFail: false,
  processDetailThrow: false,
  projectionThrow: false,
  cleanExportThrow: false,
}

vi.mock('../../../packages/bizsim-pack/src/cockpit/specimen.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../packages/bizsim-pack/src/cockpit/specimen.ts')>()
  return {
    ...actual,
    resolveBundledSpecimen: (id: string | null | undefined, opts?: { specimensRoot?: string }) => (
      fault.specimenProcessFail
        ? { ok: true, id: id ?? 'spec-1', dir: opts?.specimensRoot ?? '/tmp', state: { phase: 'closed', status: 'closed_unpublished' } }
        : actual.resolveBundledSpecimen(id, opts)
    ),
    projectBundledSpecimenProcess: (resolved: Parameters<typeof actual.projectBundledSpecimenProcess>[0]) => (
      fault.specimenProcessFail
        ? { ok: false, status: 400, code: 'invalid-specimen', error: 'injected process failure' }
        : actual.projectBundledSpecimenProcess(resolved)
    ),
  }
})

vi.mock('../../../packages/bizsim-pack/src/cockpit/process.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../packages/bizsim-pack/src/cockpit/process.ts')>()
  return {
    ...actual,
    buildProcessDetail: (...args: Parameters<typeof actual.buildProcessDetail>) => {
      if (fault.processDetailThrow) throw new Error('injected process throw')
      return actual.buildProcessDetail(...args)
    },
  }
})

vi.mock('../../../packages/bizsim-pack/src/cockpit/projection.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../packages/bizsim-pack/src/cockpit/projection.ts')>()
  return {
    ...actual,
    buildProjection: (...args: Parameters<typeof actual.buildProjection>) => {
      if (fault.projectionThrow) throw new Error('injected projection throw')
      return actual.buildProjection(...args)
    },
  }
})

vi.mock('../../../packages/bizsim-pack/src/lib/pack.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../packages/bizsim-pack/src/lib/pack.ts')>()
  return {
    ...actual,
    renderCleanBriefExport: (...args: Parameters<typeof actual.renderCleanBriefExport>) => {
      if (fault.cleanExportThrow) throw new Error('injected clean export throw')
      return actual.renderCleanBriefExport(...args)
    },
  }
})

import { registerCockpitRoutes } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'

test('cockpit routes fail closed with coded errors and raw fallback when internal builders throw', async () => {
  const root = tempDir('bsim-route-fault-')
  const runDir = path.join(root, 'runs', 'case-fault')
  fs.mkdirSync(path.dirname(runDir), { recursive: true })
  initRun({ runDir, bpPath: BP, runType: 'decision_review', question: 'fault?' })
  mutateState(runDir, (s) => { s.session_id = 'session-fault' })
  fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), '# Final\n', 'utf8')

  const handlers = new Map<
    string,
    (req: unknown, res: { writeHead: (s: number, h?: Record<string, string>) => void; end: (b?: string) => void }) => Promise<void> | void
  >()
  const dispose = registerCockpitRoutes({
    get: (name: string) => (name === 'sessionQuery' ? { traceSession: async () => ({ descendants: [] }) } : undefined),
    webServer: {
      register: (def) => {
        const fn = def.handler as (
          req: unknown,
          res: { writeHead: (s: number, h?: Record<string, string>) => void; end: (b?: string) => void },
        ) => Promise<void> | void
        handlers.set(def.path, fn)
        return () => {}
      },
    },
  }, { specimensRoot: runDir })

  const call = async (routePath: string, url: string) => {
    const handler = handlers.get(routePath)
    assert.ok(handler, `missing route ${routePath}`)
    const out = { status: 0, headers: {} as Record<string, string>, body: '' }
    await handler(Object.assign(Readable.from([]), {
      method: 'GET',
      url,
      headers: { host: '127.0.0.1:3000' },
      socket: { remoteAddress: '127.0.0.1' },
    }), {
      writeHead: (s, h) => { out.status = s; if (h) out.headers = { ...out.headers, ...h } },
      end: (b = '') => { out.body = b },
    })
    return out
  }

  const codeOf = (body: string): unknown => {
    const parsed: unknown = JSON.parse(body)
    return typeof parsed === 'object' && parsed !== null && 'code' in parsed ? parsed.code : undefined
  }
  try {
    fault.specimenProcessFail = true
    const specErr = await call('/bizsim/projection', '/bizsim/projection?specimen=spec-1&detail=process')
    assert.equal(specErr.status, 400)
    assert.equal(codeOf(specErr.body), 'invalid-specimen')
    fault.specimenProcessFail = false

    fault.processDetailThrow = true
    const procErr = await call('/bizsim/projection', `/bizsim/projection?run=${encodeURIComponent(runDir)}&detail=process`)
    assert.equal(procErr.status, 400)
    assert.equal(codeOf(procErr.body), 'projection-unreadable')
    fault.processDetailThrow = false

    fault.projectionThrow = true
    const projErr = await call('/bizsim/projection', `/bizsim/projection?run=${encodeURIComponent(runDir)}`)
    assert.equal(projErr.status, 400)
    assert.equal(codeOf(projErr.body), 'projection-unreadable')
    fault.projectionThrow = false

    fault.cleanExportThrow = true
    const cleanFallback = await call('/bizsim/final', `/bizsim/final?run=${encodeURIComponent(runDir)}&format=clean`)
    assert.equal(cleanFallback.status, 200)
    assert.equal(cleanFallback.headers['X-BizSim-Export-Format'], 'raw')
    assert.equal(cleanFallback.headers['X-BizSim-Export-Fallback'], 'unreadable-state')
    fault.cleanExportThrow = false
  } finally {
    fault.specimenProcessFail = false
    fault.processDetailThrow = false
    fault.projectionThrow = false
    fault.cleanExportThrow = false
    dispose()
  }
})
