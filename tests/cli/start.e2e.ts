import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { at, tempDir } from '../helpers/paths.ts'

/** One `start --dry-run --json` plan this suite reads. */
interface StartPlan {
  workspace: string | null
  profile: string
  port: number
  args: string[]
  file: string
}

const CLI = path.join('packages', 'bizsim-pack', 'scripts', 'bsim', 'cli.mjs')
function bsim(args: string[], env: Record<string, string | undefined> = {}, cwd?: string  ) {
  const cli = cwd ? path.resolve(CLI) : CLI
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', cwd: cwd ?? process.cwd(), env: { ...process.env, DSH_HOME: '', BSIM_HOME: '', BSIM_WORKSPACE: '', ...env } })
  return { status: result.status, stdout: result.stdout, stderr: result.stderr }
}
function tmp() {
  return tempDir('bsim-start-')
}
function workspaceWithRun() {
  const base = tmp()
  const ws = path.join(base, 'project')
  const run = path.join(ws, 'runs', 'case-a')
  fs.mkdirSync(run, { recursive: true })
  fs.writeFileSync(path.join(run, 'state.json'), '{"run_id":"a"}')
  return ws
}

test('start --dry-run plans the native profile launch with BSIM_WORKSPACE', () => {
  const ws = workspaceWithRun()
  const result = bsim(['start', '--workspace', ws, '--port', '3210', '--dry-run'])
  assert.equal(result.status, 0, result.stderr)
  const planned = JSON.parse(result.stdout) as StartPlan
  assert.equal(planned.workspace, fs.realpathSync(ws))
  assert.equal(planned.profile, 'bizsim')
  assert.equal(planned.port, 3210)
  assert.ok(planned.args.includes('--no-open'))
  assert.deepEqual(planned.args.slice(0, 2), ['--profile', 'bizsim'])
})

test('start passes the selected home to the spawned dsh', () => {
  const home = tmp()
  const ws = workspaceWithRun()
  const marker = path.join(home, 'seen-home.txt')
  const fake = path.join(home, 'fake-dsh.sh')
  fs.writeFileSync(fake, `#!/bin/sh\nprintf '%s' \"$DSH_HOME\" > \"${marker}\"\nexit 0\n`)
  fs.chmodSync(fake, 0o755)
  const result = bsim(['start', '--home', home, '--workspace', ws, '--dsh', fake, '--port', '3211'])
  assert.equal(result.status, 0, result.stderr)
  assert.equal(fs.readFileSync(marker, 'utf8'), path.resolve(home))
})

test('start --dry-run with no workspace still plans a launch', () => {
  const away = tmp()
  const result = bsim(['start', '--dry-run'], {}, away)
  assert.equal(result.status, 0, result.stderr)
  assert.equal((JSON.parse(result.stdout) as StartPlan).workspace, null)
})

test('start rejects an invalid port', () => {
  assert.notEqual(bsim(['start', '--port', 'abc', '--dry-run']).status, 0)
  assert.notEqual(bsim(['start', '--port', '70000', '--dry-run']).status, 0)
})

test('start rejects the removed data root and a file home', () => {
  const removed = bsim(['start', '--dry-run'], { BSIM_CASES: 'legacy' })
  assert.equal(removed.status, 2)
  assert.match(removed.stderr, /BSIM_CASES was removed/)
})


test('start refuses a profile that carries both Agent Teams owners', () => {
  // `doctor` and `setup` already report the conflict, but a user who installed
  // both bundles from the Plugins page runs neither before starting. The two
  // layers are not interchangeable: the official bundle disables `tool-subagent*`
  // and this pack's presets declare it.
  const home = tmp()
  const dir = path.join(home, 'profiles', 'bizsim')
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'package.json'), `${JSON.stringify({
    name: 'bizsim',
    dsh: { profile: { bundles: ['dsh-bizsim-pack', '@deepseek-ai/dsh-experimental-agent-team-profile'] } },
  }, null, 2)}\n`)
  const result = bsim(['start', '--home', home, '--profile', 'bizsim', '--dry-run'])
  assert.equal(result.status, 2, result.stderr)
  assert.match(result.stderr, /selects both dsh-bizsim-pack and @deepseek-ai\/dsh-experimental-agent-team-profile/)
})

test('start refuses run-set run-bundle and protected workspaces and scrubs ambient BSIM_WORKSPACE', () => {
  const home = tmp()
  const ws = workspaceWithRun()
  const runSet = path.join(ws, 'runs')
  const runBundle = path.join(ws, 'runs', 'case-a')
  const insideHome = path.join(home, 'ws-in-home')
  fs.mkdirSync(insideHome, { recursive: true })

  // 1. Explicit run set, run bundle, and protected DSH_HOME child must exit non-zero (never silently drop to null)
  const rsRes = bsim(['start', '--home', home, '--workspace', runSet, '--dry-run'])
  assert.notEqual(rsRes.status, 0, 'start --workspace <runSet> must fail')
  assert.match(rsRes.stderr, /run set/i)

  const rbRes = bsim(['start', '--home', home, '--workspace', runBundle, '--dry-run'])
  assert.notEqual(rbRes.status, 0, 'start --workspace <runBundle> must fail')
  assert.match(rbRes.stderr, /run bundle/i)

  const homeWsRes = bsim(['start', '--home', home, '--workspace', insideHome, '--dry-run'])
  assert.notEqual(homeWsRes.status, 0, 'start --workspace <DSH_HOME/child> must fail')
  assert.match(homeWsRes.stderr, /inside the DSH home/i)

  const packWsRes = bsim(['start', '--home', home, '--workspace', at('packages/bizsim-pack'), '--dry-run'])
  assert.notEqual(packWsRes.status, 0, 'start --workspace <packRoot> must fail')
  assert.match(packWsRes.stderr, /inside the pack/i)

  // 2. When workspace resolves to null (e.g. invalid ambient BSIM_WORKSPACE), child env must NOT inherit BSIM_WORKSPACE
  const marker = path.join(home, 'seen-ws.txt')
  const fake = path.join(home, 'fake-dsh-env.sh')
  fs.writeFileSync(fake, `#!/bin/sh\nprintf 'WS=<%s>' "\${BSIM_WORKSPACE:-}" > "${marker}"\nexit 0\n`)
  fs.chmodSync(fake, 0o755)
  const spawned = bsim(['start', '--home', home, '--dsh', fake, '--port', '3212'], {
    BSIM_WORKSPACE: insideHome,
  })
  assert.equal(spawned.status, 0, spawned.stderr)
  assert.equal(fs.readFileSync(marker, 'utf8'), 'WS=<>', 'child dsh must not inherit refused ambient BSIM_WORKSPACE')
})

test('start honors sole custom profile port and dsh invocation recorded in setup.json', () => {
  const home = tmp()
  const ws = workspaceWithRun()
  const customDsh = path.join(home, 'custom-dsh.mjs')
  fs.writeFileSync(customDsh, '#!/usr/bin/env node\nprocess.exit(0);\n')
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.writeFileSync(path.join(home, 'bizsim', 'setup.json'), JSON.stringify({
    schema: 2,
    profiles: {
      'custom-bizsim': {
        home,
        profile: 'custom-bizsim',
        installSpec: 'already-installed',
        port: 3199,
        dsh: customDsh,
        dshArgs: [customDsh],
        workspace: { path: ws },
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: 'a'.repeat(64) },
      },
    },
  }, null, 2))

  const planned = bsim(['start', '--home', home, '--dry-run'])
  assert.equal(planned.status, 0, planned.stderr)
  const out = JSON.parse(planned.stdout) as StartPlan
  assert.equal(out.profile, 'custom-bizsim')
  assert.equal(out.port, 3199)
  assert.equal(out.workspace, fs.realpathSync(ws))
  assert.equal(out.file, process.execPath)
  assert.equal(out.args[0], customDsh)

  // Explicit --profile still inherits recorded port and dsh unless overridden
  const explicitProfile = bsim(['start', '--home', home, '--profile', 'custom-bizsim', '--dry-run'])
  assert.equal(explicitProfile.status, 0, explicitProfile.stderr)
  const out2 = JSON.parse(explicitProfile.stdout) as StartPlan
  assert.equal(out2.port, 3199)
  assert.equal(out2.args[0], customDsh)

  // Explicit --port and --dsh still win over setup.json
  const override = bsim(['start', '--home', home, '--port', '3222', '--dsh', 'dsh', '--dry-run'])
  assert.equal(override.status, 0, override.stderr)
  const out3 = JSON.parse(override.stdout) as StartPlan
  assert.equal(out3.port, 3222)
  assert.equal(out3.file, 'dsh')
})

test('start rejects invalid --workspace and ambiguous setup records without --profile', () => {
  const emptyWs = bsim(['start', '--workspace', '', '--dry-run'])
  assert.notEqual(emptyWs.status, 0)

  const home = tmp()
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.writeFileSync(path.join(home, 'bizsim', 'setup.json'), JSON.stringify({
    schema: 2,
    profiles: {
      alpha: {
        home,
        profile: 'alpha',
        installSpec: 'already-installed',
        port: 3201,
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: 'a'.repeat(64) },
      },
      beta: {
        home,
        profile: 'beta',
        installSpec: 'already-installed',
        port: 3202,
        pack: { name: 'dsh-bizsim-pack', version: '0.5.6', digest: 'a'.repeat(64) },
      },
    },
  }), 'utf8')
  const multi = bsim(['start', '--home', home, '--dry-run'])
  assert.notEqual(multi.status, 0)
  assert.match(multi.stderr, /multiple setup records/)
})
