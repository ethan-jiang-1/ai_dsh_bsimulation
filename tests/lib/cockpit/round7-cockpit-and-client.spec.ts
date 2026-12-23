import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { renderToStaticMarkup } from 'react-dom/server'
import { readCases } from '../../../packages/bizsim-pack/src/cockpit/cases.ts'
import { buildProjection } from '../../../packages/bizsim-pack/src/cockpit/projection.ts'
import { registerCockpitRoutes } from '../../../packages/bizsim-pack/src/cockpit/routes.ts'
import { buildStudioDetail } from '../../../packages/bizsim-pack/src/cockpit/studio.ts'
import { askOptions } from '../../../packages/bizsim-pack/src/client/contract/format.ts'
import { loadSettings, resetSettings, settingsEntry, syncSettingsLocale, updateSettings } from '../../../packages/bizsim-pack/src/client/contract/settings.ts'
import { entry, load, resetStore } from '../../../packages/bizsim-pack/src/client/contract/store.ts'
import { resolveTargetWorkspace, resumePendingCaseInChat } from '../../../packages/bizsim-pack/src/client/contract/viewer-lock.ts'
import { extractWhatIfDrivers } from '../../../packages/bizsim-pack/src/client/contract/what-if-calc.ts'
import { SensitivityTornado } from '../../../packages/bizsim-pack/src/client/decision/charts.tsx'
import { BizSimToolCard } from '../../../packages/bizsim-pack/src/client/expert/tool-views.tsx'
import { processDocument } from '../../../packages/bizsim-pack/src/client/process/process.tsx'
import { freshRun, writeBasis } from '../../helpers/run.ts'
import { writeFile } from '../../helpers/paths.ts'

const t = (k: string): string => k

async function invokePost(
  handler: (req: IncomingMessage, res: ServerResponse) => unknown,
  url: string,
  payload: Record<string, unknown>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const req = Readable.from([JSON.stringify(payload)]) as never as IncomingMessage
  req.method = 'POST'
  req.url = url
  req.headers = { 'content-type': 'application/json' }
  let status = 200
  let raw = ''
  const res = {
    writeHead(code: number) { status = code; return res },
    setHeader() { return res },
    end(chunk?: string | Buffer) { if (chunk !== undefined) raw += chunk.toString(); return res },
  } as never as ServerResponse
  await handler(req, res)
  return { status, body: raw ? (JSON.parse(raw) as Record<string, unknown>) : {} }
}

function mountRoutes(home: string) {
  const map = new Map<string, (req: IncomingMessage, res: ServerResponse) => unknown>()
  registerCockpitRoutes(
    {
      webServer: {
        register(spec: { path: string; handler: (req: IncomingMessage, res: ServerResponse) => unknown }) {
          map.set(spec.path, spec.handler)
          return () => {}
        },
      },
      get(name: string) {
        return name === 'connection' ? { admit: () => ({ peer: {} }) } : undefined
      },
    },
    { defaultWorkspace: { home } },
  )
  return map
}

// BUG-1103
test('redacts raw EACCES errno and host paths on cockpit write routes', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-routes-'))
  const home = path.join(tmp, 'home')
  const ws = path.join(tmp, 'ro-ws')
  const srcDir = path.join(tmp, 'src-dir')
  const secretFile = path.join(srcDir, 'secret.md')
  fs.mkdirSync(home, { recursive: true })
  fs.mkdirSync(ws, { recursive: true })
  writeFile(secretFile, 'secret\n')
  const routes = mountRoutes(home)
  fs.chmodSync(ws, 0o500)
  fs.chmodSync(secretFile, 0o000)
  try {
    const newCase = routes.get('/bizsim/cases/new')
    const runSettings = routes.get('/bizsim/run-settings')
    const intakeImport = routes.get('/bizsim/intake/import')
    assert.ok(newCase && runSettings && intakeImport)

    const r1 = await invokePost(newCase, '/bizsim/cases/new', {
      workspace: ws,
      slug: 'ro',
      question: 'Go?',
      bpText: '# BP\n',
      runType: 'quick_review',
      language: 'en',
    })
    const errText = (body: Record<string, unknown>): string => (typeof body.error === 'string' ? body.error : '')
    assert.equal(r1.status, 400)
    assert.match(errText(r1.body), /permission denied|filesystem error/i)
    assert.doesNotMatch(errText(r1.body), new RegExp(tmp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.doesNotMatch(errText(r1.body), /EACCES:/)

    const r2 = await invokePost(runSettings, '/bizsim/run-settings', {
      workspace: ws,
      settings: { pace: 'auto' },
    })
    assert.equal(r2.status, 400)
    assert.match(errText(r2.body), /permission denied|filesystem error/i)
    assert.doesNotMatch(errText(r2.body), /EACCES:/)

    fs.chmodSync(ws, 0o700)
    const r3 = await invokePost(intakeImport, '/bizsim/intake/import', {
      workspace: ws,
      sourcePath: secretFile,
    })
    assert.equal(r3.status, 400)
    assert.match(errText(r3.body), /permission denied|filesystem error/i)
    assert.doesNotMatch(errText(r3.body), /EACCES:/)
  } finally {
    fs.chmodSync(ws, 0o700)
    fs.chmodSync(secretFile, 0o600)
  }
})

// BUG-1104
test('clears stale data on run-set-as-workspace, invalid-run, and projection-unreadable codes', async () => {
  const prevFetch = globalThis.fetch
  try {
    for (const [code, status] of [
      ['run-set-as-workspace', 404],
      ['invalid-run', 400],
      ['projection-unreadable', 400],
    ] as const) {
      resetStore()
      const rec = entry('session:s-term')
      rec.data = { code: 'ok' } as never
      globalThis.fetch = async () => new Response(JSON.stringify({ code, error: code }), {
        status,
        headers: { 'content-type': 'application/json' },
      })
      load('session:s-term')
      await new Promise(resolve => setTimeout(resolve, 25))
      assert.equal(rec.data, null, `${code} must clear stale data`)
      assert.equal(rec.syncStale, false, `${code} must clear syncStale`)
    }
  } finally {
    globalThis.fetch = prevFetch
    resetStore()
  }
})

// BUG-1105
test('preserves unsaved user settings draft when syncSettingsLocale persists locale', async () => {
  const prevFetch = globalThis.fetch
  const posted: Array<Record<string, unknown>> = []
  globalThis.fetch = async (_url: string | URL | Request, init?: RequestInit) => {
    if (init?.method === 'POST' && typeof init.body === 'string') {
      const parsed = JSON.parse(init.body) as { settings: Record<string, unknown> }
      posted.push(parsed.settings)
      return new Response(JSON.stringify({ settings: parsed.settings }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return new Response(JSON.stringify({ settings: { pace: 'auto', locale: 'zh' } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })
  }
  try {
    resetSettings()
    const ws = '/test/r7-ws'
    const rec = settingsEntry(ws)
    assert.ok(rec)
    rec.listeners.push(() => {})
    await loadSettings(ws)
    updateSettings(ws, { pace: 'slow', evidence: 'internal_data', output: 'board_memo', locale: 'zh' })
    syncSettingsLocale(ws, 'en')
    await new Promise(resolve => setTimeout(resolve, 30))
    assert.equal(rec.settings?.pace, 'slow')
    assert.equal(rec.settings?.locale, 'en')
    assert.equal(rec.saved, false)
    assert.equal(posted.at(-1)?.locale, 'en')
    assert.equal(posted.at(-1)?.pace, 'auto')
  } finally {
    globalThis.fetch = prevFetch
    resetSettings()
  }
})

// BUG-1106
test('normalizes trailing slashes before prefix matching in viewer-lock', async () => {
  const items = [
    { id: 'ws-wrong', workspaceId: 'ws-wrong', path: '/other' },
    { id: 'ws-right', workspaceId: 'ws-right', path: '/my/ws/' },
  ]
  const ctx = {
    workspaces: { list: { getSnapshot: () => ({ items }) } },
    sessions: {
      list: { getSnapshot: () => ({ byId: { s1: { cwd: '/my/ws/runs/case-1', retainedBy: { mainView: 1 } } } }) },
      create: async (args: { workspaceId: string }) => {
        assert.equal(args.workspaceId, 'ws-right')
        return 's-new'
      },
    },
    uiWorkspace: { openSession: async () => {} },
  } as never
  const prevFetch = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })
  try {
    const resolved = resolveTargetWorkspace(ctx)
    assert.equal(resolved.workspace?.id, 'ws-right')
    await resumePendingCaseInChat(ctx, '/my/ws/runs/case-1', { type: 'frame_run', question: 'Go?' }, t)
  } finally {
    globalThis.fetch = prevFetch
  }

  // Sibling prefix must still not match
  const siblingCtx = {
    workspaces: { list: { getSnapshot: () => ({ items }) } },
    sessions: {
      list: { getSnapshot: () => ({ byId: { s2: { cwd: '/my/ws2/runs/case-2', retainedBy: { mainView: 1 } } } }) },
    },
  } as never
  assert.equal(resolveTargetWorkspace(siblingCtx).workspace?.id, 'ws-wrong')
})

// BUG-1107
test('renders finite SVG width instead of NaN for zero-effect SensitivityTornado rows', () => {
  const html = renderToStaticMarkup(
    SensitivityTornado({
      t,
      change: [{ variable: 'Churn', current: '5%', effect: '0%', unit: '%', threshold: '10%' }],
    }),
  )
  assert.doesNotMatch(html, /width="NaN"/)
})

// BUG-1108
test('records errors for non-array basis.items and sources.sources in buildStudioDetail', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  writeFile(path.join(runDir, 'basis/basis.json'), JSON.stringify({ items: 'CORRUPT_STRING' }))
  writeFile(path.join(runDir, 'basis/sources.json'), JSON.stringify({ sources: { bad: true } }))
  const studio = buildStudioDetail(runDir)
  assert.ok(studio.errors.some(e => e.includes('basis/basis.json')))
  assert.ok(studio.errors.some(e => e.includes('basis/sources.json')))
})

// BUG-1109
test('preserves referenced Basis unit and label beyond CAPS.basis = 60 in buildStudioDetail', () => {
  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  const items = Array.from({ length: 65 }, (_, i) => ({
    basis_id: `B-${i + 1}`,
    value: i + 1 === 65 ? 1000 : 10,
    unit: 'EUR',
    label: `Item ${i + 1}`,
  }))
  writeFile(path.join(runDir, 'basis/basis.json'), JSON.stringify({ schema: 1, items }))
  writeFile(path.join(runDir, 'scenarios/model.json'), JSON.stringify({
    derived: [{ metric_id: 'rw', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-65', monthly_burn: 'B-1' } }],
  }))
  const studio = buildStudioDetail(runDir)
  const drivers = extractWhatIfDrivers(studio)
  const d65 = drivers.find(d => d.id === 'B-65')
  assert.equal(studio.basis.truncated, true)
  assert.ok(d65, 'expected B-65 driver')
  assert.equal(d65.unit, 'EUR')
  assert.equal(d65.label, 'Item 65')
})

// BUG-1110
test('surfaces corrupt basis.json and panel/verdicts/*.json errors on readCases', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const ws = path.dirname(path.dirname(runDir))
  writeFile(path.join(runDir, 'basis/basis.json'), '{bad json')
  writeFile(path.join(runDir, 'panel/verdicts/bad.json'), '{bad')
  const rows = readCases([ws])
  assert.ok(rows[0]?.runs[0]?.error, 'expected non-null error for corrupt artifacts')
  assert.match(rows[0]?.runs[0]?.error ?? '', /basis\.json|verdicts/)

  // Symlinked panel/verdicts must degrade this row instead of crashing readCases
  const symRun = freshRun({ type: 'decision_review' })
  const symWs = path.dirname(path.dirname(symRun))
  const extDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-ext-'))
  fs.mkdirSync(path.join(symRun, 'panel'), { recursive: true })
  fs.rmSync(path.join(symRun, 'panel/verdicts'), { recursive: true, force: true })
  fs.symlinkSync(extDir, path.join(symRun, 'panel/verdicts'))
  const symRows = readCases([symWs])
  assert.match(symRows[0]?.runs[0]?.error ?? '', /verdicts/)
})

// BUG-1111
test('reports reliability.validation as unreadable instead of missing on oversized VALIDATE.md', () => {
  const runDir = freshRun({ type: 'decision_review' })
  writeFile(path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), 'x'.repeat(1024 * 1024 + 64))
  const proj = buildProjection(runDir)
  assert.equal(proj.reliability.validation.state, 'unreadable')
})

// BUG-1112
test('rejects empty-string coercion and handles subnormal MIN_VALUE without NaN bounds', () => {
  const emptyDrivers = extractWhatIfDrivers({
    schema: 'bizsim-studio/1',
    method: 'what-if',
    basis: { counts: { total: 2, usable: 2, conditional: 0, missing: 0, conflicting: 0 }, items: [
      { id: 'B-1', label: 'Cash', role: '', value: '', unit: 'EUR', scope: '', materiality: '', status: '', source_ref: '', route: '' },
      { id: 'B-2', label: 'Burn', role: '', value: '100', unit: 'EUR/month', scope: '', materiality: '', status: '', source_ref: '', route: '' },
    ], truncated: false },
    sources: [],
    model: {
      derived: [{ metric_id: 'rw', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' } }],
      numericBasis: { 'B-1': '' as never, 'B-2': 100 },
    },
    scenarios: [],
    verdicts: [],
    criteria: [],
    errors: [],
  })
  assert.equal(emptyDrivers.length, 0)

  const subDrivers = extractWhatIfDrivers({
    schema: 'bizsim-studio/1',
    method: 'what-if',
    basis: { counts: { total: 2, usable: 2, conditional: 0, missing: 0, conflicting: 0 }, items: [
      { id: 'B-1', label: 'Tiny', role: '', value: String(Number.MIN_VALUE), unit: 'EUR', scope: '', materiality: '', status: '', source_ref: '', route: '' },
      { id: 'B-2', label: 'Burn', role: '', value: '100', unit: 'EUR/month', scope: '', materiality: '', status: '', source_ref: '', route: '' },
    ], truncated: false },
    sources: [],
    model: {
      derived: [{ metric_id: 'rw', formula_ref: 'calc.runway.v1', inputs: { cash: 'B-1', monthly_burn: 'B-2' } }],
      numericBasis: { 'B-1': Number.MIN_VALUE, 'B-2': 100 },
    },
    scenarios: [],
    verdicts: [],
    criteria: [],
    errors: [],
  })
  const tiny = subDrivers.find(d => d.id === 'B-1')
  assert.ok(tiny)
  assert.ok(Number.isFinite(tiny.min) && Number.isFinite(tiny.max) && tiny.step > 0)
})

// BUG-1113
test('fixes askOptions recommended 0 fallback, null verdict tag tone, NaN elapsed, and empty basis.json fallback', () => {
  const ask = askOptions(
    { options: [{ protocol_option: 'approve' }, { protocol_option: 'revise' }], recommended: 0 },
    true,
  )
  assert.equal(ask.recommended, 'approve')

  const procHtml = renderToStaticMarkup(
    processDocument({
      t,
      p: { run: { id: 'case-1' } } as never,
      d: { pev: { lane: 'a', iteration: 'iter-1', verdict: null } } as never,
    }),
  )
  assert.match(procHtml, /neutral/)
  assert.doesNotMatch(procHtml, /bsim-tag--danger">—<\/span>/)

  const toolHtml = renderToStaticMarkup(
    BizSimToolCard({
      t,
      toolName: 'bizsim_calc',
      phase: 'result',
      block: { time: Number.NaN, callTime: 1000 },
    }),
  )
  assert.doesNotMatch(toolHtml, /NaNs/)

  const runDir = freshRun({ type: 'quick_review' })
  writeBasis(runDir)
  writeFile(path.join(runDir, 'basis/basis.json'), JSON.stringify({
    schema: 1,
    items: [{ basis_id: 'B-001', value: '', unit: '' }],
  }))
  const studio = buildStudioDetail(runDir)
  assert.equal(studio.basis.items[0]?.value, '120')
  assert.equal(studio.basis.items[0]?.unit, 'EUR')
})
