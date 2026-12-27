#!/usr/bin/env node
/**
 * Keyless clean-profile smoke: pack the current tree, install it into a
 * temporary DSH_HOME/web profile, and assert the BizSim rows compose.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import { spawn, type ChildProcess } from 'node:child_process'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { packIdentity } from '../../packages/bizsim-pack/src/lib/pack-id.ts'
import { createVendorDshWrapper, makeRunner, resolveInstalledDshBin } from './smoke-run.ts'
import { RESIDENT_SURFACE_BUDGETS, readSurface, surfaceDiff, surfaceOf } from '../../tools/evidence/surface.ts'
import { assertSingleWriter } from './single-writer.ts'
import { bootPayloadProblems } from './boot-page.ts'
import { workspaceRouteProblems } from './boot-workspace.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
process.env.DSH_PERMISSION_MODE = 'workspace-write'
const pack = path.join(root, 'packages/bizsim-pack')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-profile-smoke-'))
const home = path.join(tmp, 'home')
const keep = process.argv.includes('--keep')

function packHash(): string {
  const hash = crypto.createHash('sha256')
  const walk = (dir: string, rel = ''): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name === 'node_modules' || entry.name === '.DS_Store' || entry.name.endsWith('.tgz')) continue
      const child = path.join(dir, entry.name)
      const childRel = path.posix.join(rel, entry.name)
      if (entry.isDirectory()) walk(child, childRel)
      else {
        hash.update(childRel, 'utf8')
        hash.update('\0')
        hash.update(fs.readFileSync(child))
        hash.update('\0')
      }
    }
  }
  walk(pack)
  return hash.digest('hex')
}

const run = makeRunner(root)
const vendorWeb = path.join(root, 'vendor/dsh/apps/web/dist/index.html')
const resolvedDshBin = process.env.DSH_BIN || (!fs.existsSync(vendorWeb) ? resolveInstalledDshBin(process.env, root) : null)

function dsh(args: readonly string[], env: NodeJS.ProcessEnv): string {
  if (resolvedDshBin) return run(resolvedDshBin, args, env)
  return run(process.execPath, ['--import', 'tsx/esm', path.join(root, 'vendor/dsh/apps/cli/src/bin.ts'), ...args], env)
}

function assertRows(config: string, label: string): number {
  const required = ['preset-lead', 'preset-analyst', 'preset-critic', 'preset-panelist', 'preset-validator', 'bizsim-hitl-answerer']
  const missing = required.filter(row => !config.includes(`id: ${row}`) && !config.includes(`id: '${row}'`))
  if (missing.length > 0) throw new Error(`${label} is missing: ${missing.join(', ')}`)
  const stale = [
    '@deepseek-ai/dsh-experimental-agent-team-profile',
    '@deepseek-ai/dsh-tool-subagent-control/list-agents',
    'tool-subagent-list-agents',
  ].filter(needle => config.includes(needle))
  if (stale.length > 0) throw new Error(`${label} still contains: ${stale.join(', ')}`)
  for (const disabledId of ['ui-agent-team', 'ui-brand-official', 'skill-office']) {
    const rowMatch = new RegExp(`- id: '?${disabledId}'?(?:(?!\\n- id: )[\\s\\S])*?\\n  disabled: true\\b`).test(config)
    if (!rowMatch) throw new Error(`${label} did not disable ${disabledId}`)
  }
  return required.length
}

function waitForPort(port: number, child: ChildProcess, output: () => string, timeoutMs = 45000): Promise<void> {
  return new Promise((resolve, reject) => {
    const started = Date.now()
    const attempt = (): void => {
      if (child.exitCode !== null) {
        reject(new Error(`profile exited (${child.exitCode}) before port ${port} opened: ${output().slice(-600)}`))
        return
      }
      const socket = net.connect(port, '127.0.0.1')
      socket.once('connect', () => {
        socket.destroy()
        resolve()
      })
      socket.once('error', () => {
        socket.destroy()
        if (Date.now() - started > timeoutMs) {
          reject(new Error(`port ${port} did not open in ${timeoutMs}ms: ${output().slice(-600)}`))
        } else setTimeout(attempt, 250)
      })
    }
    attempt()
  })
}

interface BootPageResult {
  readonly status: number
  readonly body: string
  readonly cookie?: string | undefined
}

function cookieHeader(headers: Headers): string {
  return headers.getSetCookie()
    .map(entry => entry.split(';')[0] ?? '')
    .filter(Boolean)
    .join('; ')
}

async function bootPage(url: string, timeoutMs = 15000): Promise<BootPageResult> {
  const signal = (): AbortSignal => AbortSignal.timeout(timeoutMs)
  const first = await fetch(url, { redirect: 'manual', signal: signal() })
  const firstCookie = cookieHeader(first.headers)
  if (first.status < 300 || first.status >= 400) {
    return { status: first.status, body: await first.text(), ...(firstCookie ? { cookie: firstCookie } : {}) }
  }
  const location = first.headers.get('location') ?? '/'
  const second = await fetch(new URL(location, url), {
    headers: firstCookie ? { cookie: firstCookie } : {},
    signal: signal(),
  })
  const cookie = [firstCookie, cookieHeader(second.headers)].filter(Boolean).join('; ')
  return { status: second.status, body: await second.text(), ...(cookie ? { cookie } : {}) }
}

async function fetchWorkspaceRoute(url: string, cookie: string | undefined): Promise<{ status: number; body: unknown }> {
  const base = url.split('?')[0] ?? url
  const response = await fetch(new URL('/bizsim/workspace', base), {
    headers: cookie ? { cookie } : {},
    signal: AbortSignal.timeout(15000),
  })
  const text = await response.text()
  try {
    const body: unknown = JSON.parse(text)
    return { status: response.status, body }
  } catch {
    return { status: response.status, body: text }
  }
}

async function waitForBootUrl(getOutput: () => string, port: number, timeoutMs = 10000): Promise<string> {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    const match = /dsh web: (http:\/\/\S+)/.exec(getOutput())
    if (match?.[1]) return match[1]
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 100)
    })
  }
  return `http://127.0.0.1:${port}/`
}

/**
 * Ask the OS for a loopback port that is free right now.
 *
 * The previous choice was `3200 + (process.pid % 200)`: a fixed 200-port window
 * keyed on the pid, so two smoke processes whose pids differ by a multiple of
 * 200 claim the same port, and any other process already holding one is never
 * noticed. Binding port 0 lets the kernel pick a free port, which is the only
 * way to get a number that is free at the moment of the answer.
 *
 * The number is still released before the child binds it — that window is
 * inherent to handing a port to another process — but it removes the
 * self-inflicted collisions between smoke runs.
 */
function reserveLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      if (address === null || typeof address === 'string') {
        server.close(() => { reject(new Error('could not read the reserved loopback port')) })
        return
      }
      const { port } = address
      server.close(() => { resolve(port) })
    })
  })
}

async function bootProfile(homeDir: string): Promise<void> {
  const port = await reserveLoopbackPort()
  const bootWorkspace = path.join(tmp, 'boot-workspace')
  fs.mkdirSync(bootWorkspace, { recursive: true })
  const sourceCli = path.join(root, 'vendor/dsh/apps/cli/src/bin.ts')
  if (!resolvedDshBin && !fs.existsSync(vendorWeb)) {
    throw new Error(
      `no vendored Web build (${vendorWeb}) and no installed dsh in DSH_BIN or PATH; `
      + 'install dsh, set DSH_BIN, or run pnpm vendor:build',
    )
  }
  const args = ['--profile', 'bizsim', '--port', String(port), '--no-open']
  const child = spawn(
    resolvedDshBin ?? process.execPath,
    resolvedDshBin ? args : ['--import', 'tsx/esm', sourceCli, ...args],
    {
      cwd: root,
      env: {
        ...process.env,
        NODE_V8_COVERAGE: '',
        DSH_HOME: homeDir,
        BSIM_INHERIT_CREDENTIALS: '0',
        BSIM_AUTO_DEFAULT_WORKSPACE: '0',
        BSIM_WORKSPACE: bootWorkspace,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  let output = ''
  child.stdout.on('data', (chunk: Buffer | string) => {
    output += String(chunk)
  })
  child.stderr.on('data', (chunk: Buffer | string) => {
    output += String(chunk)
  })
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
    child.once('exit', (code, signal) => {
      resolve({ code, signal })
    })
  })
  try {
    await waitForPort(port, child, () => output)
    const fatal = output.split('\n').filter(line => /activation (failed|error)|failed to load|cannot find module/i.test(line))
    if (fatal.length > 0) {
      // Keep the line that matched, not only the tail: a failed row prints before
      // the pending cascade that follows it, so a tail slice hides the cause.
      try {
        const logDir = path.join(root, 'runtime/reports')
        fs.mkdirSync(logDir, { recursive: true })
        fs.writeFileSync(path.join(logDir, 'profile-smoke-boot.log'), output)
      } catch (error) {
        process.stderr.write(`profile smoke: cannot save the boot log (${String(error)})\n`)
      }
      throw new Error(`boot reported an activation error:\n${fatal.join('\n')}\n--- tail ---\n${output.slice(-1200)}`)
    }
    const url = await waitForBootUrl(() => output, port)
    let page = await bootPage(url)
    for (let attempt = 0; attempt < 20 && page.status !== 200; attempt += 1) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 150)
      })
      page = await bootPage(url)
    }
    const problems = [
      ...bootPayloadProblems(page),
      ...workspaceRouteProblems(await fetchWorkspaceRoute(url, page.cookie), bootWorkspace),
    ]
    if (problems.length > 0) {
      throw new Error(`${problems.join('; ')} (${url})`)
    }
  } finally {
    child.kill('SIGTERM')
    await exited
  }
}

interface SetupRecord {
  workspaceDocuments?: unknown
  profileMode?: unknown
  cli?: unknown
  pack?: unknown
}

function standaloneSmoke(tarball: string): void {
  const standaloneHome = path.join(tmp, 'standalone-home')
  const standaloneWorkspace = path.join(tmp, 'standalone-project')
  fs.mkdirSync(standaloneWorkspace, { recursive: true })
  const wrapper = createVendorDshWrapper(root, tmp)
  const env = { DSH_HOME: standaloneHome }
  dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env)
  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${tarball}`], env)
  const profileDir = path.join(standaloneHome, 'profiles/bizsim')
  const patchFile = path.join(profileDir, 'cordis.patch.yml')
  const patchBefore = fs.readFileSync(patchFile, 'utf8')
  if (/id: workspace-controller|id: agent-preset-registry|id: locale|id: ui-trajectory/.test(patchBefore)) {
    throw new Error('the install wrote a product row into the profile patch')
  }
  const setup = JSON.parse(run(process.execPath, [
    path.join(pack, 'scripts/bsim/cli.mjs'), 'setup',
    '--home', standaloneHome,
    '--workspace', standaloneWorkspace,
    '--dsh', wrapper,
    '--json',
  ], {}, root)) as SetupRecord
  if (setup.workspaceDocuments !== undefined || setup.profileMode !== undefined) {
    throw new Error('setup recorded a removed profile field')
  }
  if (typeof setup.cli !== 'string' || !setup.cli.endsWith(path.join('dsh-bizsim-pack', 'scripts/bsim/cli.mjs'))) {
    throw new Error(`setup recorded an unexpected CLI path: ${JSON.stringify(setup.cli)}`)
  }
  if (fs.readFileSync(patchFile, 'utf8') !== patchBefore) throw new Error('setup edited the profile patch')
  const installedRoot = path.join(profileDir, 'node_modules/dsh-bizsim-pack')
  const installedIdentity = packIdentity(installedRoot)
  if (JSON.stringify(setup.pack) !== JSON.stringify(installedIdentity)) {
    throw new Error('setup.json pack identity does not match the installed package')
  }
  if (JSON.stringify(installedIdentity) !== JSON.stringify(packIdentity(pack))) {
    throw new Error('standalone install changed pack identity')
  }
  const installed = path.join(installedRoot, 'scripts/bsim/cli.mjs')
  run(process.execPath, [installed, 'doctor', '--home', standaloneHome, '--profile', 'bizsim', '--dsh', wrapper, '--no-port'], {}, root)
  const config = dsh(['--profile', 'bizsim', '--dump-config'], env)
  const rows = assertRows(config, 'standalone profile')
  if (!/preference:\s*'?zh'?\b/.test(config)) {
    throw new Error('standalone profile did not get the Chinese locale base')
  }
  if (!/default:\s*'?lead'?\b/.test(config)) {
    throw new Error('standalone profile did not get the lead preset base')
  }
  if (!/transcriptView:\s*'?compact'?\b/.test(config)) {
    throw new Error('standalone profile did not get the compact work-details base')
  }
  if (!/performanceUsage:\s*'?compact'?\b/.test(config)) {
    throw new Error('standalone profile did not get the compact performance-usage base')
  }
  if (!/id:\s*ui-settings[\s\S]{0,120}?enabled:\s*false\b/.test(config)) {
    throw new Error('standalone profile did not get the ui-settings enabled: false base')
  }

  run(process.execPath, [
    installed, 'init', '--workspace', standaloneWorkspace, '--slug', 'smoke',
    '--bp', path.join(root, 'tests/fixtures/bp/sample.md'), '--type', 'quick_review',
  ], {}, root)
  const caseDir = path.join(standaloneWorkspace, 'runs', 'case-smoke')
  const patchBeforeUninstall = fs.readFileSync(patchFile, 'utf8')
  assertSingleWriter({
    cli: installed,
    workspace: path.join(tmp, 'single-writer-project'),
    bp: path.join(root, 'tests/fixtures/bp/sample.md'),
    cwd: root,
  })
  run(process.execPath, [installed, 'uninstall', '--home', standaloneHome, '--profile', 'bizsim', '--json'], {}, root)
  if (fs.readFileSync(patchFile, 'utf8') !== patchBeforeUninstall) throw new Error('uninstall edited the profile patch')
  if (fs.existsSync(path.join(standaloneHome, 'bizsim/setup.json'))) throw new Error('uninstall left the setup record')
  dsh(['plugin', '--profile', 'bizsim', 'remove', 'dsh-bizsim-pack'], env)
  const after = JSON.parse(fs.readFileSync(path.join(profileDir, 'package.json'), 'utf8')) as {
    dsh?: { profile?: { bundles?: string[] } }
  }
  if ((after.dsh?.profile?.bundles ?? []).includes('dsh-bizsim-pack')) throw new Error('uninstall left the pack bundle selected')
  if (!fs.existsSync(path.join(caseDir, 'state.json'))) throw new Error('uninstall removed the case')
  const status = run(process.execPath, [path.join(pack, 'scripts/bsim/cli.mjs'), 'status', caseDir], { BSIM_PACK: pack }, root)
  if (!status.includes('case-smoke')) throw new Error('case is not readable after uninstall')
  process.stdout.write(`standalone smoke: PASS (${rows} rows, uninstall kept case, home=${standaloneHome})\n`)
}

function rowBlock(text: string, id: string): string {
  const lines = text.split('\n')
  const start = lines.findIndex(line => line === `- id: ${id}`)
  if (start < 0) return ''
  const out: string[] = []
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^- id:/.test(line)) break
    if (/^#/.test(line)) continue
    out.push(line)
  }
  return out.join('\n')
}

function sharedSmoke(tarball: string): void {
  const sharedHome = path.join(tmp, 'shared-home')
  const env = { DSH_HOME: sharedHome }
  dsh(['--profile', 'shared', '--from-default-profile', 'web', '--dump-config'], env)
  const profile = path.join(sharedHome, 'profiles/shared')
  fs.writeFileSync(path.join(profile, 'cordis.patch.yml'), [
    "- id: agent-preset-registry\n  name: '@deepseek-ai/dsh-agent-preset-registry'\n  config:\n    default: standard\n",
    "- id: locale\n  name: '@deepseek-ai/dsh-client-locale'\n  config:\n    preference: en\n",
    "- id: ui-chat\n  name: '@deepseek-ai/dsh-client-ui-chat'\n  config:\n    transcriptView: detailed\n",
    "- id: ui-settings\n  name: '@deepseek-ai/dsh-client-ui-settings'\n  config:\n    enabled: true\n",
  ].join(''))
  const before = dsh(['--profile', 'shared', '--dump-config'], env)
  dsh(['plugin', '--profile', 'shared', 'add', `file:${tarball}`], env)
  const config = dsh(['--profile', 'shared', '--dump-config'], env)
  assertRows(config, 'shared profile')
  if (!config.includes('preference: en')) throw new Error('shared profile lost its locale preference')
  if (rowBlock(config, 'agent-preset-registry') !== rowBlock(before, 'agent-preset-registry')) {
    throw new Error('shared install changed the default preset row')
  }
  if (rowBlock(config, 'locale') !== rowBlock(before, 'locale')) {
    throw new Error('shared install changed the locale row')
  }
  if (rowBlock(config, 'ui-chat') !== rowBlock(before, 'ui-chat') || !rowBlock(config, 'ui-chat').includes('transcriptView: detailed')) {
    throw new Error('shared install overrode the user work-details choice')
  }
  if (rowBlock(config, 'ui-settings') !== rowBlock(before, 'ui-settings') || !rowBlock(config, 'ui-settings').includes('enabled: true')) {
    throw new Error('shared install overrode the user ui-settings enabled choice')
  }
  if (/disabled:\s*true/.test(rowBlock(config, 'tool-subagent'))
    !== /disabled:\s*true/.test(rowBlock(before, 'tool-subagent'))) {
    throw new Error('shared install changed a host subagent row')
  }
  if (config.split('\n').filter(line => line === '- id: tool-present').length
    !== before.split('\n').filter(line => line === '- id: tool-present').length) {
    throw new Error('shared install changed the host tool-present row')
  }
  process.stdout.write(`shared smoke: PASS (locale/default/host tools preserved, home=${sharedHome})\n`)
}

const requiredLib = [
  'lib/index.js',
  'lib/bsim-cli.js',
  'lib/client.js',
  'lib/types/src/index.d.ts',
].filter(rel => !fs.existsSync(path.join(pack, rel)))
if (requiredLib.length > 0) {
  throw new Error(`missing pack build output (${requiredLib.join(', ')}); run pnpm build:pack before release:profile`)
}

let failed = false
try {
  run('pnpm', ['pack', '--pack-destination', tmp], {}, pack)
  const pkg = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8')) as { version: string }
  const tarball = path.join(tmp, `dsh-bizsim-pack-${pkg.version}.tgz`)
  if (!fs.existsSync(tarball)) throw new Error(`pack did not produce ${tarball}`)
  // `prepack` builds lib/ inside the pack directory; snapshot after it, so the
  // invariant stays "install/setup did not write into the pack", not "the pack
  // lifecycle did not build".
  const packBefore = packHash()
  const env = { DSH_HOME: home }
  dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env)
  dsh(['plugin', '--profile', 'bizsim', 'add', `file:${tarball}`], env)
  const installedRoot = path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack')
  const sourceIdentity = packIdentity(pack)
  const installedIdentity = packIdentity(installedRoot)
  if (JSON.stringify(sourceIdentity) !== JSON.stringify(installedIdentity)) {
    throw new Error(`tarball install changed pack identity: source ${sourceIdentity.digest}, installed ${installedIdentity.digest}`)
  }
  const config = dsh(['--profile', 'bizsim', '--dump-config'], env)
  const rows = assertRows(config, 'tarball profile')
  const hostVersion = dsh(['--version'], env).trim().replace(/^dsh\s+/, '')
  const surface = surfaceOf({ packRoot: installedRoot, configText: config, hostVersion })
  const leadBudget = (surface.sizes.presets as Record<string, { patchBytes: number }>).lead?.patchBytes ?? 0
  if (leadBudget > RESIDENT_SURFACE_BUDGETS.leadPatchBytes) {
    throw new Error(`lead preset patchBytes (${leadBudget}) exceeds resident budget ${RESIDENT_SURFACE_BUDGETS.leadPatchBytes}`)
  }
  if (surface.sizes.totals.patchBytes > RESIDENT_SURFACE_BUDGETS.totalPatchBytes) {
    throw new Error(`total preset patchBytes (${surface.sizes.totals.patchBytes}) exceeds resident budget ${RESIDENT_SURFACE_BUDGETS.totalPatchBytes}`)
  }
  if (surface.sizes.totals.skillCatalogBytes > RESIDENT_SURFACE_BUDGETS.skillCatalogBytes) {
    throw new Error(`total skillCatalogBytes (${surface.sizes.totals.skillCatalogBytes}) exceeds resident budget ${RESIDENT_SURFACE_BUDGETS.skillCatalogBytes}`)
  }
  const surfaceFile = path.join(root, 'snapshots/surface/assembled.json')
  if (process.argv.includes('--record-surface')) {
    fs.mkdirSync(path.dirname(surfaceFile), { recursive: true })
    fs.writeFileSync(surfaceFile, `${JSON.stringify(surface, null, 2)}\n`)
    const rowCount = surface.composition?.ids.length ?? 0
    process.stdout.write(`surface: recorded ${path.relative(root, surfaceFile)} (${Object.keys(surface.presets).length} presets, ${rowCount} rows)\n`)
  } else {
    if (!fs.existsSync(surfaceFile)) throw new Error(`surface snapshot missing: ${path.relative(root, surfaceFile)}; run profile-smoke --record-surface`)
    const drift = surfaceDiff(readSurface(surfaceFile), surface)
    if (drift.length > 0) {
      throw new Error(`assembled surface drifted from the snapshot:\n${drift.map(line => `  - ${line}`).join('\n')}`)
    }
  }
  await bootProfile(home)
  process.stdout.write(`profile smoke: PASS (${rows} rows, identity stable, cockpit /bizsim/workspace 200, home=${home})\n`)
  sharedSmoke(tarball)
  standaloneSmoke(tarball)
  if (packHash() !== packBefore) throw new Error('install/setup wrote into the pack directory')
} catch (error) {
  failed = true
  process.stdout.write(`profile smoke: KEPT ${tmp} after failure\n`)
  throw error
} finally {
  if (!keep && !failed) fs.rmSync(tmp, { recursive: true, force: true })
}
