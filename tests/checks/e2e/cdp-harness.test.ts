import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import {
  allocateFreePort,
  buildFourInOneOracle,
  exchangeAuthCookie,
  parseDevToolsListeningUrl,
  readDiskOracle,
  startIsolatedDsh,
} from '../../../probes/e2e/cdp-harness.mjs'

interface AuthCookieClient {
  cookie: string
  fetchJson: (pathname: string) => Promise<{
    status: number
    ok: boolean
    body: { cases: unknown[] }
  }>
}

interface DiskOracleResult {
  workspaceStorePresent: boolean
  workspaces: { w1: { path: string } }
  runSettings: { pace: string }
  hostLog: { total: number; counts: { warn: number } }
}

interface FourInOneInput {
  dom?: {
    viewport: { width: number; height: number }
    docOverflow: boolean
    composerRect: { left: number; right: number; width: number }
    dockRects: Array<{ name: string; left: number; right: number; width: number }>
    popovers: Array<{ name: string; left: number; right: number; width: number }>
  } | null
  disk?: {
    runSettings: { locale: string } | null
    hostLog: { counts: { error: number; warn: number } }
  } | null
  inspector?: {
    ok: boolean
    summary: { host: { connection: { state: string } } }
  } | null
  diagnostics?: {
    exceptions: string[]
    bootWarnings: string[]
    sseWarnings: string[]
    failedRequests: Array<{ status: number; class: string; url: string }>
  } | null
}

const runStartIsolatedDsh = startIsolatedDsh as (opts?: { dshHome?: string | undefined }) => ReturnType<typeof startIsolatedDsh>
const runAllocateFreePort = allocateFreePort as () => Promise<number>
const runExchangeAuthCookie = exchangeAuthCookie as (tokenUrl: string) => Promise<AuthCookieClient>
const runReadDiskOracle = readDiskOracle as (opts: { dshHome: string; workspace?: string }) => DiskOracleResult
const runBuildFourInOneOracle = buildFourInOneOracle as (opts: FourInOneInput) => { ok: boolean; problems: string[] }

test('startIsolatedDsh refuses the user global DSH home', async () => {
  const userGlobalHome = path.join(os.homedir(), '.dsh')
  await assert.rejects(
    runStartIsolatedDsh({ dshHome: userGlobalHome }),
    /refusing to operate on global DSH home|isolated home/i,
  )
})

test('allocateFreePort yields an ephemeral bindable port', async () => {
  const port = await runAllocateFreePort()
  assert.equal(Number.isInteger(port) && port > 0 && port <= 65535, true)
})

test('exchangeAuthCookie obtains session cookie from token URL and authenticates fetchJson', async () => {
  const seenCookies: string[] = []
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (url.pathname === '/' && url.searchParams.get('token') === 'boot-tok-xyz') {
      res.writeHead(200, { 'set-cookie': 'dsh_session=sess-cookie-42; Path=/; HttpOnly' })
      res.end('ok')
      return
    }
    if (url.pathname === '/bizsim/cases') {
      seenCookies.push(req.headers.cookie || '')
      if (req.headers.cookie !== 'dsh_session=sess-cookie-42') {
        res.writeHead(401, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ error: 'unauthorized' }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ cases: [{ path: '/ws', runs: [] }], currentRun: null }))
      return
    }
    res.writeHead(404).end('not found')
  })
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const { port } = address
  try {
    const auth = await runExchangeAuthCookie(`http://127.0.0.1:${port}/?token=boot-tok-xyz`)
    assert.equal(auth.cookie, 'dsh_session=sess-cookie-42')
    const res = await auth.fetchJson('bizsim/cases')
    assert.equal(res.status, 200)
    assert.equal(res.ok, true)
    assert.equal(res.body.cases.length, 1)
    assert.deepEqual(seenCookies, ['dsh_session=sess-cookie-42'])
  } finally {
    await new Promise<void>((resolve) => { server.close(() => { resolve() }) })
  }
})

test('readDiskOracle reads workspace.json, _run-settings.json, and redacted bizsim-host.jsonl', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-disk-oracle-'))
  try {
    const home = path.join(root, 'home')
    const ws = path.join(root, 'workspace')
    fs.mkdirSync(path.join(home, 'storages'), { recursive: true })
    fs.mkdirSync(path.join(home, 'logs'), { recursive: true })
    fs.mkdirSync(path.join(ws, 'runs'), { recursive: true })

    fs.writeFileSync(
      path.join(home, 'storages/workspace.json'),
      JSON.stringify({ tables: { workspaces: { w1: { path: ws, sessionIds: ['s-1'] } } } }),
    )
    fs.writeFileSync(
      path.join(ws, 'runs/_run-settings.json'),
      JSON.stringify({ pace: 'fast', pace_text: '', evidence: 'auto', output: 'auto', locale: 'en' }),
    )
    fs.writeFileSync(
      path.join(home, 'logs/bizsim-host.jsonl'),
      [
        JSON.stringify({ ts: '2026-12-07T00:00:00.000Z', level: 'info', data: { note: 'http://127.0.0.1:9999/?token=secret-url-tok' } }),
        JSON.stringify({ ts: '2026-12-07T00:00:01.000Z', level: 'warn', data: { auth: 'Bearer sk-real-secret-key-999', token: 'secret-tok' } }),
      ].join('\n') + '\n',
    )

    const oracle = runReadDiskOracle({ dshHome: home, workspace: ws })
    assert.equal(oracle.workspaceStorePresent, true)
    assert.equal(oracle.workspaces.w1.path, ws)
    assert.equal(oracle.runSettings.pace, 'fast')
    assert.equal(oracle.hostLog.total, 2)
    assert.equal(oracle.hostLog.counts.warn, 1)
    const dumped = JSON.stringify(oracle)
    assert.doesNotMatch(dumped, /secret-url-tok/)
    assert.doesNotMatch(dumped, /sk-real-secret-key-999/)
    assert.doesNotMatch(dumped, /secret-tok/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('buildFourInOneOracle combines DOM, disk, inspector, and diagnostics into pass/fail verdict', () => {
  const pass = runBuildFourInOneOracle({
    dom: {
      viewport: { width: 390, height: 820 },
      docOverflow: false,
      composerRect: { left: 16, right: 367, width: 351 },
      dockRects: [{ name: 'quickstart', left: 16, right: 367, width: 351 }],
      popovers: [{ name: 'pace-menu', left: 180, right: 360, width: 180 }],
    },
    disk: { runSettings: { locale: 'en' }, hostLog: { counts: { error: 0, warn: 0 } } },
    inspector: { ok: true, summary: { host: { connection: { state: 'connected' } } } },
    diagnostics: { exceptions: [], bootWarnings: [], sseWarnings: [], failedRequests: [] },
  })
  assert.equal(pass.ok, true, JSON.stringify(pass.problems))
  assert.deepEqual(pass.problems, [])

  const fail = runBuildFourInOneOracle({
    dom: {
      viewport: { width: 390, height: 820 },
      docOverflow: true,
      composerRect: { left: 16, right: 367, width: 351 },
      dockRects: [{ name: 'quickstart', left: 0, right: 383, width: 383 }],
      popovers: [{ name: 'header-popover', left: -12, right: 180, width: 192 }],
    },
    disk: { runSettings: null, hostLog: { counts: { error: 1, warn: 0 } } },
    inspector: null,
    diagnostics: {
      exceptions: ['ReferenceError: x'],
      bootWarnings: ['web boot: warning — broken'],
      sseWarnings: [],
      failedRequests: [],
    },
  })
  assert.equal(fail.ok, false)
  assert.ok(fail.problems.some(p => /horizontal overflow/i.test(p)))
  assert.ok(fail.problems.some(p => /quickstart.*left/i.test(p)))
  assert.ok(fail.problems.some(p => /header-popover.*clips left/i.test(p)))
  assert.ok(fail.problems.some(p => /page exception/i.test(p)))
  assert.ok(fail.problems.some(p => /boot warning/i.test(p)))
})

test('parseDevToolsListeningUrl parses atomic Chrome --remote-debugging-port=0 stderr output and buildFourInOneOracle surfaces 4xx requests', () => {
  const parsed = parseDevToolsListeningUrl('\nDevTools listening on ws://127.0.0.1:49321/devtools/browser/abc-123\n')
  assert.deepEqual(parsed, {
    wsUrl: 'ws://127.0.0.1:49321/devtools/browser/abc-123',
    port: 49321,
  })
  assert.equal(parseDevToolsListeningUrl('no devtools line yet'), null)
  assert.equal(parseDevToolsListeningUrl('DevTools listening on ws://127.0.0.1:0/devtools/browser/bad'), null)

  const fourOhFour = runBuildFourInOneOracle({
    diagnostics: {
      exceptions: [],
      bootWarnings: [],
      sseWarnings: [],
      failedRequests: [{ status: 400, class: '4xx', url: 'http://127.0.0.1:4123/bizsim/intake/import' }],
    },
  })
  assert.equal(fourOhFour.ok, false)
  assert.ok(fourOhFour.problems.some(p => /HTTP 400:/.test(p)))
})
