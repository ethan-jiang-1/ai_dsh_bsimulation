#!/usr/bin/env node
/**
 * Windows data-path canary. Runs only on win32; on other platforms it reports
 * SKIP so a macOS/Linux preflight does not claim Windows coverage.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { makeFakeDsh } from '../../tests/helpers/fake-dsh.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const pack = path.join(root, 'packages/bizsim-pack')
const cli = path.join(pack, 'scripts/bsim/cli.mjs')
const bp = path.join(root, 'tests/fixtures/bp/sample.md')

if (process.platform !== 'win32') {
  process.stdout.write(`windows canary: SKIP (platform=${process.platform}; run on windows-latest)\n`)
  process.exit(0)
}

function run(args: readonly string[], env: NodeJS.ProcessEnv = {}): string {
  return execFileSync(process.execPath, [cli, ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 180000,
    env: { ...process.env, NODE_V8_COVERAGE: '', ...env },
  })
}

/**
 * Whether two paths name the same directory, compared by identity.
 *
 * `bsim setup` records `path.resolve(--workspace)` and resolves nothing, so its
 * value keeps the long user name (`<USERPROFILE>\…`). `fs.realpathSync` on
 * win32 answers with the 8.3 short name (`<USERPROFILE>` spelled `RUNNER~1`)
 * and may prefix `\\?\`, so comparing one against the other failed on every run.
 * Resolving both sides does not help: realpath is the very thing that produces
 * the short name, so it turns the expected side into `RUNNER~1` while setup's
 * recorded side stays the long spelling:
 *
 *   Error: setup recorded <TEMP>\bizsim-windows-XXXX\project 空格;
 *          expected <TEMP>\bizsim-windows-XXXX\project 空格   (different spelling)
 *
 * Both spellings are one directory. `statSync` reports the same `dev`/`ino` for
 * them, which is the only comparison that does not depend on how a name is
 * spelled. Non-win32 keeps the same helper; `ino` is stable there too.
 */
function sameDirectory(a: string, b: string): boolean {
  const identity = (target: string): string => {
    try {
      const stat = fs.statSync(target)
      // `ino` can be 0 on some filesystems; fall back to the resolved spelling
      // so an unhelpful identity never reports a false match.
      if (stat.ino !== 0) return `${stat.dev}:${stat.ino}`
      return fs.realpathSync(target)
    } catch {
      return `unresolvable:${path.resolve(target)}`
    }
  }
  return identity(a) === identity(b)
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-windows-'))
const home = path.join(tmp, 'home with space')
const workspace = path.join(tmp, 'project 空格')
fs.mkdirSync(workspace, { recursive: true })
try {
  const dsh = makeFakeDsh(tmp, pack)
  const dshEnv = { ...process.env, DSH_HOME: home }
  // BUG-717: Windows has no executable association for `.mjs`; run the script through node.
  execFileSync(process.execPath, [dsh, '--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], {
    cwd: root,
    env: dshEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  execFileSync(process.execPath, [dsh, 'plugin', '--profile', 'bizsim', 'add', `file:${pack}`], {
    cwd: root,
    env: dshEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const setup = JSON.parse(run(['setup', '--home', home, '--workspace', workspace, '--dsh', dsh, '--json'])) as {
    workspace?: { path?: string }
  }
  if (!setup.workspace?.path || !sameDirectory(setup.workspace.path, workspace)) {
    throw new Error(
      `setup recorded ${setup.workspace?.path ?? '(missing)'}; expected ${workspace}`,
    )
  }
  if (!fs.existsSync(path.join(home, 'bizsim/setup.json'))) throw new Error('setup record missing')

  const doctor = JSON.parse(run(['doctor', '--home', home, '--profile', 'bizsim', '--dsh', dsh, '--no-port', '--data', '--json'])) as {
    ok: boolean
    checks: unknown
    data: Array<{ id: string }>
  }
  if (!doctor.ok) throw new Error(`doctor failed: ${JSON.stringify(doctor.checks)}`)
  if (!Array.isArray(doctor.data) || !doctor.data.some(row => row.id === 'run-set')) {
    throw new Error('doctor --data inventory missing')
  }

  run(['init', '--workspace', workspace, '--slug', 'windows', '--bp', bp, '--type', 'quick_review'])
  const caseDir = path.join(workspace, 'runs', 'case-windows')
  const status = run(['status', caseDir])
  if (!status.includes('case-windows')) throw new Error('status did not name the case')
  const listed = run(['list'], { DSH_HOME: home, BSIM_CASES: '' })
  if (!listed.includes('case-windows')) throw new Error('list did not use the setup root')
  run(['index', '--workspace', workspace])

  const local = execFileSync(process.execPath, [path.join(caseDir, 'bin/bsim.mjs'), 'status', caseDir], {
    cwd: caseDir,
    encoding: 'utf8',
    env: { ...process.env, BSIM_PACK: pack },
  })
  if (!local.includes('case-windows')) throw new Error('case-local Node resolver failed')
  if (!fs.existsSync(path.join(caseDir, 'bin/bsim.cmd'))) throw new Error('case-local cmd shim missing')

  const target = path.join(workspace, 'runs', 'case-migrated')
  const migrated = JSON.parse(run(['migrate-case', caseDir, target])) as { run_id: string; session_id: string | null }
  if (migrated.run_id !== 'case-migrated' || migrated.session_id !== null) throw new Error('migrate-case identity is wrong')
  if (!fs.existsSync(path.join(caseDir, 'state.json'))) throw new Error('migrate-case moved the source')

  run(['clean', '--home', home, '--profile', 'bizsim', '--yes'])
  if (fs.existsSync(path.join(home, 'bizsim/setup.json'))) throw new Error('clean did not remove the record')
  if (!fs.existsSync(path.join(caseDir, 'state.json'))) throw new Error('clean removed a case')
  process.stdout.write('windows canary: PASS (spaces/Unicode, setup/doctor --data, list/index, local resolver, migrate, clean)\n')
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
