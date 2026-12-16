// unit-blind-spot: tests standalone bin/bsim.mjs subprocess exit 127 vs 0 and $DSH_HOME/profiles/* fallback without BSIM_PACK
import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import type { CockpitRouteRequest, CockpitRouteResponse } from '../../packages/bizsim-pack/src/cockpit/routes.ts'
import { bsim, ROOT } from '../helpers/run.ts'

const PACK = path.join(ROOT, 'packages/bizsim-pack')
const PACK_PKG = JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8')) as { version: string }

interface StateFile {
  created_with: string
  run_schema_version?: number
  agent_pack?: { name?: string; version?: string; digest?: string } | null
  pack_accept?: { version?: string; digest?: string } | null
}

function setupDriftedCase(): { root: string; home: string; workspace: string; runDir: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-compat-fallback-'))
  const workspace = path.join(root, 'workspace')
  fs.mkdirSync(workspace, { recursive: true })
  const created = bsim([
    'init',
    '--workspace', workspace,
    '--slug', 'drift',
    '--bp', path.join(ROOT, 'tests/fixtures/bp/sample.md'),
    '--type', 'quick_review',
    '--question', 'Compat drift test?',
  ])
  assert.equal(created.status, 0, created.stderr)
  const runDir = path.join(workspace, 'runs/case-drift')

  // Simulate an older same-schema pack (0.6.1, schema v11) while DSH_HOME has current pack installed.
  const statePath = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as StateFile
  state.created_with = 'dsh-bizsim-pack@0.6.1'
  state.run_schema_version = 11
  state.agent_pack = { name: 'dsh-bizsim-pack', version: '0.6.1', digest: '0'.repeat(64) }
  state.pack_accept = null
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8')

  const home = path.join(root, 'home')
  const profilePack = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack')
  fs.mkdirSync(path.dirname(profilePack), { recursive: true })
  fs.symlinkSync(PACK, profilePack, 'dir')

  return { root, home, workspace, runDir }
}

function runCaseCli(runDir: string, home: string, args: string[], via: 'mjs' | 'sh' = 'mjs') {
  const env = {
    ...process.env,
    DSH_HOME: home,
    BSIM_PACK: '',
    PATH: [path.dirname(process.execPath), '/usr/bin', '/bin'].join(path.delimiter),
  }
  if (via === 'sh') {
    return spawnSync(path.join(runDir, 'bin/bsim'), args, { cwd: runDir, encoding: 'utf8', env })
  }
  return spawnSync(process.execPath, [path.join(runDir, 'bin/bsim.mjs'), ...args], { cwd: runDir, encoding: 'utf8', env })
}

test('case-local bin/bsim.mjs allows status, accept-pack, and migrate-case on same-schema drift while blocking unaccepted writes', () => {
  const { home, workspace, runDir } = setupDriftedCase()

  // Bare --which still refuses on mismatch (preserving resolver contract).
  const bareWhich = runCaseCli(runDir, home, ['--which'])
  assert.equal(bareWhich.status, 127, 'bare --which must refuse mismatched pack')

  // Normal write commands must fail exit 127 before accept-pack.
  const decideBefore = runCaseCli(runDir, home, ['decide', '.', '--type', 'frame_run', '--option', 'confirm'])
  assert.equal(decideBefore.status, 127, `expected decide to be refused (got ${decideBefore.status}: ${decideBefore.stderr})`)

  const advanceBefore = runCaseCli(runDir, home, ['advance', '.', '--to', 'framed'])
  assert.equal(advanceBefore.status, 127, `expected advance to be refused (got ${advanceBefore.status}: ${advanceBefore.stderr})`)

  // Allowlisted diagnostic status runs via installed pack fallback.
  const statusRes = runCaseCli(runDir, home, ['status', '.'], process.platform === 'win32' ? 'mjs' : 'sh')
  assert.equal(statusRes.status, 0, `status should succeed via compat fallback: ${statusRes.stderr}`)
  const statusJson = JSON.parse(statusRes.stdout) as { run_id: string; phase: string }
  assert.equal(statusJson.run_id, 'case-drift')
  assert.equal(statusJson.phase, 'intake')

  // Allowlisted migrate-case copies forward cleanly without accepting source in place.
  const migratedDir = path.join(workspace, 'runs/case-migrated')
  const migrateRes = runCaseCli(runDir, home, ['migrate-case', '.', migratedDir])
  assert.equal(migrateRes.status, 0, `migrate-case should succeed via compat fallback: ${migrateRes.stderr}`)
  assert.equal(fs.existsSync(path.join(migratedDir, 'state.json')), true)

  // Allowlisted accept-pack records acceptance of current pack, unblocking subsequent writes.
  const acceptRes = runCaseCli(runDir, home, ['accept-pack', '.'])
  assert.equal(acceptRes.status, 0, `accept-pack should succeed via compat fallback: ${acceptRes.stderr}`)
  const updatedState = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as StateFile
  assert.equal(updatedState.pack_accept?.version, PACK_PKG.version)

  const decideAfter = runCaseCli(runDir, home, ['decide', '.', '--type', 'frame_run', '--option', 'confirm'])
  assert.equal(decideAfter.status, 0, `decide should succeed after accept-pack: ${decideAfter.stderr}`)
})

// BUG-798 regression
test('a case scaffolded by an older pack still runs status and accept-pack through its own bin/bsim after a pack upgrade', async () => {
  const { home, runDir } = setupDriftedCase()
  const { enterSession } = await import('../../packages/bizsim-pack/src/host/workspace.ts')
  // Replace bin/bsim.mjs with an older pre-upgrade resolver lacking COMPAT_FALLBACK_VERBS.
  const staleShim = [
    "import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';",
    'const state = JSON.parse(fs.readFileSync(new URL("../state.json", import.meta.url), "utf8"));',
    'const rec = /^dsh-bizsim-pack@(\\S+)$/.exec(String(state?.created_with ?? ""))?.[1];',
    'const home = process.env.DSH_HOME;',
    'const packs = home ? fs.readdirSync(path.join(home, "profiles")).map(n => ({ name: n, dir: path.join(home, "profiles", n, "node_modules/dsh-bizsim-pack") })).filter(p => fs.existsSync(path.join(p.dir, "scripts/bsim/cli.mjs"))).map(p => ({ ...p, version: JSON.parse(fs.readFileSync(path.join(p.dir, "package.json"), "utf8")).version })) : [];',
    'const exact = packs.find(p => p.version === rec);',
    'if (exact) { process.exit(spawnSync(process.execPath, [path.join(exact.dir, "scripts/bsim/cli.mjs"), ...process.argv.slice(2)], { stdio: "inherit" }).status ?? 1); }',
    'console.error(`bsim: case records dsh-bizsim-pack@${rec}, but DSH_HOME has ${packs.map(p => `${p.name}@${p.version}`).join(", ")}; install the recorded pack or set BSIM_PACK`);',
    'process.exit(127);',
  ].join('\n')
  fs.writeFileSync(path.join(runDir, 'bin/bsim.mjs'), staleShim, 'utf8')
  assert.equal(runCaseCli(runDir, home, ['status', '.'], 'mjs').status, 127)

  // Entering the drifted case on host refreshes its stale bin/bsim shim without auto-accepting the pack.
  const ws = path.dirname(path.dirname(runDir))
  const agent = { session: { id: 'session-upgrade-798', header: { id: 'session-upgrade-798', agentPreset: 'lead', cwd: ws } } }
  const entered = await enterSession({
    get: (name: string) => {
      if (name === 'agents') return { get: (id: string) => (id === 'session-upgrade-798' ? agent : null) }
      if (name === 'workingDirectory') return { set: async (_a: unknown, dir: string) => dir }
      return null
    },
  }, { sessionId: 'session-upgrade-798', run: runDir, mode: 'bind' })
  assert.equal(entered.error, undefined)

  // Still refuses unaccepted writes (exit 127), while status and accept-pack succeed via ./bin/bsim.
  assert.equal(runCaseCli(runDir, home, ['decide', '.', '--type', 'frame_run', '--option', 'confirm'], 'mjs').status, 127)
  const via = process.platform === 'win32' ? 'mjs' : 'sh'
  const statusRes = runCaseCli(runDir, home, ['status', '.'], via)
  assert.equal(statusRes.status, 0, `upgraded case shim status failed: ${statusRes.stderr}`)
  const acceptRes = runCaseCli(runDir, home, ['accept-pack', '.'], via)
  assert.equal(acceptRes.status, 0, `upgraded case shim accept-pack failed: ${acceptRes.stderr}`)
  assert.equal(runCaseCli(runDir, home, ['decide', '.', '--type', 'frame_run', '--option', 'confirm'], via).status, 0)
})

// BUG-795 host route proof: POST /bizsim/case/accept-pack records pack_accept and unlocks writes
test('POST /bizsim/case/accept-pack records pack_accept and unlocks subsequent bsim writes', async () => {
  const { home, runDir } = setupDriftedCase()
  const { registerCockpitRoutes } = await import('../../packages/bizsim-pack/src/cockpit/routes.ts')
  type RouteHandler = (req: CockpitRouteRequest, res: CockpitRouteResponse) => Promise<void> | void
  const handlers = new Map<string, RouteHandler>()
  const dispose = registerCockpitRoutes({
    webServer: {
      register: (def: { path: string; handler: RouteHandler }) => {
        handlers.set(def.path, def.handler)
        return () => {}
      },
    },
  }, { admitConnection: () => ({ peer: 'test' }) })
  try {
    const handler = handlers.get('/bizsim/case/accept-pack')
    assert.ok(handler, '/bizsim/case/accept-pack route must be registered')
    assert.equal(runCaseCli(runDir, home, ['decide', '.', '--type', 'frame_run', '--option', 'confirm'], 'mjs').status, 127)

    let statusCode = 0
    let bodyText = ''
    const payload = JSON.stringify({ run: runDir })
    const req: CockpitRouteRequest = {
      method: 'POST',
      url: '/bizsim/case/accept-pack',
      headers: { host: '127.0.0.1' },
      [Symbol.asyncIterator]: async function* () { yield Buffer.from(payload) },
    }
    const res: CockpitRouteResponse = {
      writeHead: (code) => { statusCode = code },
      end: (text = '') => { bodyText = text },
    }
    await handler(req, res)
    assert.equal(statusCode, 200, bodyText)
    const parsed = JSON.parse(bodyText) as { accepted: boolean; status: { pack_accept?: { version?: string } } }
    assert.equal(parsed.accepted, true)
    assert.equal(parsed.status.pack_accept?.version, PACK_PKG.version)

    assert.equal(runCaseCli(runDir, home, ['decide', '.', '--type', 'frame_run', '--option', 'confirm'], 'mjs').status, 0)

    // Negative control: a symlinked parent runs/ directory is refused before accepting or refreshing shims.
    const symlinkWs = path.join(path.dirname(path.dirname(path.dirname(runDir))), 'sym-ws')
    fs.mkdirSync(symlinkWs, { recursive: true })
    fs.symlinkSync(path.dirname(runDir), path.join(symlinkWs, 'runs'), 'dir')
    const symRun = path.join(symlinkWs, 'runs', path.basename(runDir))
    let symStatus = 0
    let symBody = ''
    await handler(
      {
        method: 'POST',
        url: '/bizsim/case/accept-pack',
        headers: { host: '127.0.0.1' },
        [Symbol.asyncIterator]: async function* () { yield Buffer.from(JSON.stringify({ run: symRun })) },
      },
      { writeHead: (code) => { symStatus = code }, end: (txt = '') => { symBody = txt } },
    )
    assert.equal(symStatus, 400, symBody)
    assert.match(symBody, /symlink-runs/)
  } finally {
    dispose()
  }
})
