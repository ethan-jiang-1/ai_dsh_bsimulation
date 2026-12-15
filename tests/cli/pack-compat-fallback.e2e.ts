// unit-blind-spot: tests standalone bin/bsim.mjs subprocess exit 127 vs 0 and $DSH_HOME/profiles/* fallback without BSIM_PACK
import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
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
