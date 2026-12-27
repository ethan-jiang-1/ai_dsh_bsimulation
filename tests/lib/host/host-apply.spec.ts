import { test } from 'vitest'
import assert from 'node:assert/strict'
import { apply, Config, type HostChildContext, type HostContext } from '../../../packages/bizsim-pack/src/index.ts'
import type { CockpitRouteRequest, CockpitRouteResponse } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { sessionDirectoryOf } from '../../../packages/bizsim-pack/src/host/workspace.ts'
import fs from 'node:fs'
import path from 'node:path'
import { tempDir } from '../../helpers/paths.ts'

type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => void | Promise<void>

function makeRouteHost(
  connection: unknown,
  routes: Map<string, RouteHandler>,
): HostContext {
  const child: HostChildContext = {
    get: () => null,
    effect: fn => fn(),
    inject: (deps, callback) => {
      if (!deps.includes('connection')) return
      callback({
        get: name => (name === 'connection' ? connection : null),
        effect: fn => fn(),
      })
    },
    webServer: {
      register: (spec) => {
        routes.set(spec.path, spec.handler)
        return () => {}
      },
    },
  }
  const on = (() => () => {}) as HostContext['on']
  return {
    on,
    get: () => null,
    inject: (deps, callback) => {
      if (deps.includes('webServer')) callback(child)
    },
  }
}

test('the host half wires the present receipt and its existing listeners', () => {
  const listeners: Array<{ name: string; fn: (...args: never[]) => unknown }> = []
  const guards: unknown[] = []
  const on: HostContext['on'] = (name: string, fn: (...args: never[]) => unknown) => {
    listeners.push({ name, fn })
    return () => {}
  }
  const ctx: HostContext = {
    on,
    inject: (deps, cb) => {
      if (Array.isArray(deps) && deps.includes('tools')) {
        const tools = {
          register: () => () => {},
          guard: (fn: unknown) => {
            guards.push(fn)
            return () => {}
          },
        }
        cb({
          get: (key: string) => (key === 'tools' ? tools : null),
          effect: fn => fn(),
          tools,
        })
      }
    },
    get: () => null,
  }
  assert.doesNotThrow(() => { apply(ctx) })
  assert.ok(listeners.some(entry => entry.name === 'session/event'), 'missing session/event listener')
  assert.ok(listeners.some(entry => entry.name === 'user-questions/request'), 'missing HITL listener')
  assert.ok(listeners.some(entry => entry.name === 'tools/result'), 'missing tools/result listener')
  assert.ok(guards.length >= 2, 'missing monotonic ctx.tools.guard() registrations')
})

test('the present listener is harmless for a non-present event', () => {
  const listeners: Array<{ name: string; fn: (...args: never[]) => unknown }> = []
  const on: HostContext['on'] = (name: string, fn: (...args: never[]) => unknown) => {
    listeners.push({ name, fn })
    return () => {}
  }
  apply({ on, inject: () => {}, get: () => null })
  const present = listeners.find(entry => entry.name === 'session/event')
  const presentFn = present!.fn as (session: unknown, event: unknown) => void
  assert.doesNotThrow(() => { presentFn({ header: { id: 'session-host-apply' } }, { type: 'turn/end', seq: 1 }) })
})

test('Config validates nested blocks and sessionDirectoryOf handles corrupt single-run fallback', () => {
  const nonObj = Config['~standard'].validate({ hostLog: 'bad' })
  assert.ok('issues' in nonObj && nonObj.issues.some(issue => issue.message.includes('$.hostLog expected object')))
  const badMax = Config['~standard'].validate({ hostLog: { maxBytes: 0 } })
  assert.ok('issues' in badMax && badMax.issues.some(issue => issue.message.includes('$.hostLog.maxBytes expected positive integer')))
  const answerFile = Config['~standard'].validate({ headlessAnswerFile: '/tmp/host-only-answers.json' })
  assert.ok('value' in answerFile, 'Config must accept an optional host-only answer file path')
  const badAnswerFile = Config['~standard'].validate({ headlessAnswerFile: 42 })
  assert.ok('issues' in badAnswerFile && badAnswerFile.issues.some(issue => issue.message.includes('$.headlessAnswerFile expected string')))

  const ws = tempDir('bsim-host-apply-ws-')
  const outside = path.join(ws, 'outside-state.json')
  fs.writeFileSync(outside, '{"run_id":"x","session_id":"session-other"}', 'utf8')
  const badRun = path.join(ws, 'runs', 'case-bad')
  fs.mkdirSync(badRun, { recursive: true })
  fs.symlinkSync(outside, path.join(badRun, 'state.json'))
  fs.writeFileSync(path.join(badRun, 'RUN_RECORD.md'), '# RUN_RECORD\n', 'utf8')
  assert.equal(sessionDirectoryOf(null, { session: { header: { id: 'session-other', cwd: ws } } }), null)
})

test('the host route admission seam uses the injected connection service and fails closed when it cannot', async () => {
  const variants: Array<{ label: string; connection: unknown; expected: number }> = [
    { label: 'missing service', connection: null, expected: 503 },
    { label: 'service without admit', connection: {}, expected: 503 },
    { label: 'working admission', connection: { admit: () => ({ peer: {} }) }, expected: 400 },
  ]
  for (const variant of variants) {
    const routes = new Map<string, RouteHandler>()
    apply(makeRouteHost(variant.connection, routes))
    const handler = routes.get('/bizsim/run-settings')
    assert.ok(handler, `${variant.label}: run-settings route must be registered`)
    const response = { status: 0, body: '' }
    await handler(
      { method: 'POST', url: '/bizsim/run-settings' },
      {
        writeHead: (status) => { response.status = status },
        end: (body = '') => { response.body = body },
      },
    )
    assert.equal(response.status, variant.expected, `${variant.label}: unexpected admission result`)
  }
})

// BUG-900 regression
test('Loader config rejects a non-string defaultWorkspace.env value', () => {
  for (const value of [5, true, null]) {
    const invalid = Config['~standard'].validate({
      defaultWorkspace: { env: { BSIM_AUTO_DEFAULT_WORKSPACE: value } },
    })
    assert.ok(
      'issues' in invalid && invalid.issues.some(issue => issue.message.includes('defaultWorkspace.env')),
      `defaultWorkspace.env value ${JSON.stringify(value)} must be rejected`,
    )
  }
  const valid = Config['~standard'].validate({
    defaultWorkspace: { env: { BSIM_AUTO_DEFAULT_WORKSPACE: '1', BSIM_WORKSPACE: '~/workspace' } },
  })
  assert.ok('value' in valid, 'string defaultWorkspace.env values must still validate')
})
