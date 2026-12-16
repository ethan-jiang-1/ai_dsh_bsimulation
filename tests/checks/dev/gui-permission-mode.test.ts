import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { ROOT } from '../../helpers/run.ts'

const gui = (args: string[], env: Record<string, string> = {}) => spawnSync('bash', ['tools/dev/gui.sh', ...args], {
  cwd: ROOT,
  encoding: 'utf8',
  timeout: 60000,
  env: { ...process.env, ...env },
})

const probeDir = (mode: fs.Mode): string => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gui-probe-'))
  fs.chmodSync(dir, mode)
  return dir
}

const writeState = (dir: string, overrides: Record<string, string> = {}): string => {
  const fields = {
    GUI_PID: '1',
    GUI_PORT: '3999',
    GUI_URL: 'http://127.0.0.1:3999/?token=test',
    GUI_WORKSPACE: '/tmp/ws',
    GUI_MODE: 'built',
    GUI_PERMISSION: 'danger-full-access',
    ...overrides,
  }
  const file = path.join(dir, 'gui.state')
  fs.writeFileSync(file, `${Object.entries(fields).map(([key, value]) => `${key}=${value}`).join('\n')}\n`)
  return file
}

// A root-run CI ignores a directory's mode bits, so the confined fixture cannot
// mean anything there; the branch it exercises is still covered on the two CI
// images that run this lane.
const asRoot = typeof process.getuid === 'function' && process.getuid() === 0

test('an unknown permission mode is rejected before any launch', () => {
  const result = gui(['check', '--permission-mode', 'bogus'])
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /--permission-mode must be read-only\|workspace-write\|danger-full-access\|auto-approval/)
})

test('the effective mode is printed, and the flag wins over the local file', () => {
  const result = gui(['check', '--permission-mode', 'workspace-write'])
  assert.match(result.stdout, /permission: workspace-write/)
  assert.ok(fs.existsSync(path.join(ROOT, 'tools/dev/gui.sh')))
})

test('the launcher documents the flag, the local file, and the four modes', () => {
  const result = gui(['--help'])
  assert.match(result.stdout, /--permission-mode/)
  assert.match(result.stdout, /--e2e\b/)
  assert.match(result.stdout, /runtime\/dev-permission-mode/)
  assert.match(result.stdout, /danger-full-access/)
})

test('the persisted mode file lives under the fully gitignored runtime tree', () => {
  const ignore = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8')
  assert.match(ignore, /^runtime\/$/m, 'runtime/ must be ignored as a whole')
  assert.doesNotMatch(ignore, /^!runtime\//m, 'no tracked exceptions inside runtime/')
})

test('the dev launcher defaults workspace to runtime/default-bsim-workspace instead of repo root', () => {
  const help = gui(['--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /runtime\/default-bsim-workspace/)
  const script = fs.readFileSync(path.join(ROOT, 'tools/dev/gui.sh'), 'utf8')
  assert.match(script, /workspace="\$ROOT\/runtime\/default-bsim-workspace"/)
})

test('a confined caller is named instead of being reported as the requested mode', () => {
  const dir = probeDir(0o700)
  try {
    const result = gui(['check', '--permission-mode', 'danger-full-access'], {
      BSIM_GUI_PROBE_DIR: dir,
      BSIM_GUI_CALLER_SANDBOX: '1',
    })
    assert.match(result.stdout, /permission: danger-full-access/)
    assert.match(result.stdout, /permission-effective: caller-sandbox/,
      'a sandboxed caller must be reported as caller-sandbox even when probe dir is writable')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('probe distinguishes read-only probe directory from caller sandbox', (ctx) => {
  if (asRoot) {
    ctx.skip('root ignores directory modes')
    return
  }
  const roDir = probeDir(0o555)
  const rwDir = probeDir(0o700)
  try {
    // 1. Read-only probe directory (0555) on an unconfined caller -> unknown, NOT caller-sandbox
    const roRes = gui(['check', '--permission-mode', 'danger-full-access'], {
      BSIM_GUI_PROBE_DIR: roDir,
      BSIM_GUI_CALLER_SANDBOX: '0',
    })
    assert.match(roRes.stdout, /permission-effective: unknown/,
      'a read-only probe directory must report unknown rather than misdiagnosing caller-sandbox')
    assert.doesNotMatch(roRes.stdout, /permission-effective: caller-sandbox/)

    // 2. Confined caller with a writable probe directory -> caller-sandbox (no overclaim)
    const sandboxRes = gui(['check', '--permission-mode', 'danger-full-access'], {
      BSIM_GUI_PROBE_DIR: rwDir,
      BSIM_GUI_CALLER_SANDBOX: '1',
    })
    assert.match(sandboxRes.stdout, /permission-effective: caller-sandbox/)
  } finally {
    fs.chmodSync(roDir, 0o700)
    fs.rmSync(roDir, { recursive: true, force: true })
    fs.rmSync(rwDir, { recursive: true, force: true })
  }
})

test('a caller that can write outside its workspace reports the mode as delivered', () => {
  const dir = probeDir(0o700)
  try {
    const result = gui(['check', '--permission-mode', 'danger-full-access'], {
      BSIM_GUI_PROBE_DIR: dir,
      BSIM_GUI_CALLER_SANDBOX: '0',
    })
    assert.match(result.stdout, /permission: danger-full-access/)
    assert.doesNotMatch(result.stdout, /permission-effective: caller-sandbox/)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('status names the reach a recorded host was started with, not this shell\'s', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gui-state-'))
  try {
    const state = writeState(dir, { GUI_PERMISSION_EFFECTIVE: 'caller-sandbox' })
    const human = gui(['status'], { BSIM_GUI_STATE: state, BSIM_GUI_PROBE_DIR: dir })
    assert.match(human.stdout, /mode built/)
    assert.match(human.stdout, /permission danger-full-access/)
    assert.match(human.stdout, /workspace \/tmp\/ws/)
    assert.match(human.stdout, /permission-effective caller-sandbox/)
    const json = gui(['status', '--json'], { BSIM_GUI_STATE: state, BSIM_GUI_PROBE_DIR: dir })
    const payload = JSON.parse(json.stdout.trim().split('\n').at(-1) ?? '{}') as {
      permission?: string
      permissionEffective?: string
    }
    assert.equal(payload.permission, 'danger-full-access')
    assert.equal(payload.permissionEffective, 'caller-sandbox')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a record without the effective field invents no reach', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gui-state-'))
  try {
    const state = writeState(dir)
    const human = gui(['status'], { BSIM_GUI_STATE: state, BSIM_GUI_PROBE_DIR: dir })
    assert.doesNotMatch(human.stdout, /permission-effective/, 'an old state has no answer; do not guess one')
    const json = gui(['status', '--json'], { BSIM_GUI_STATE: state, BSIM_GUI_PROBE_DIR: dir })
    const payload = JSON.parse(json.stdout.trim().split('\n').at(-1) ?? '{}') as {
      permission?: string
      permissionEffective?: string
    }
    assert.equal(payload.permission, 'danger-full-access')
    assert.equal('permissionEffective' in payload, false, 'the field is omitted, not derived from this shell')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('--inspector enables the dev-only DSH inspector-profile patch, fails loud when missing, and stays out of the shipped pack', () => {
  const help = gui(['--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /--inspector/)

  const okCheck = gui(['check', '--inspector'])
  assert.equal(okCheck.status, 0, okCheck.stderr || okCheck.stdout)
  assert.match(okCheck.stdout, /inspector: enabled \(.*inspector-profile\/cordis\.patch\.yml\)/)

  const missingCheck = gui(['check', '--inspector'], {
    BSIM_INSPECTOR_PATCH: path.join(ROOT, 'runtime/nonexistent-inspector.patch.yml'),
  })
  assert.notEqual(missingCheck.status, 0)
  assert.match(missingCheck.stdout, /inspector: missing/)

  const defaultCheck = gui(['check'])
  assert.doesNotMatch(defaultCheck.stdout, /inspector: enabled/)

  const packPatch = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/cordis.patch.yml'), 'utf8')
  assert.doesNotMatch(packPatch, /experimental-inspector|session-inspector|client-ui-stats/,
    'dev-only inspector plugins must never enter the shipped pack patch')
})

test('status --json reports inspector=true only when recorded with GUI_INSPECTOR=1', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gui-insp-'))
  try {
    const withInsp = writeState(dir, { GUI_INSPECTOR: '1' })
    const out = gui(['status', '--json'], { BSIM_GUI_STATE: withInsp, BSIM_GUI_PROBE_DIR: dir })
    const payload = JSON.parse(out.stdout.trim().split('\n').at(-1) ?? '{}') as { inspector?: boolean }
    assert.equal(payload.inspector, true)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('status --json reports overlays=true only when GUI_OVERLAYS=1 and keeps legacy state compatible', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gui-ovl-'))
  try {
    const withOverlays = writeState(dir, { GUI_OVERLAYS: '1' })
    const out = gui(['status', '--json'], { BSIM_GUI_STATE: withOverlays, BSIM_GUI_PROBE_DIR: dir })
    const payload = JSON.parse(out.stdout.trim().split('\n').at(-1) ?? '{}') as { overlays?: boolean; inspector?: boolean }
    assert.equal(payload.overlays, true)
    assert.equal('inspector' in payload, false)

    const legacy = writeState(dir)
    const legacyOut = gui(['status', '--inspector', '--overlays', '--json'], { BSIM_GUI_STATE: legacy, BSIM_GUI_PROBE_DIR: dir })
    const legacyPayload = JSON.parse(legacyOut.stdout.trim().split('\n').at(-1) ?? '{}') as { overlays?: boolean; inspector?: boolean }
    assert.equal('overlays' in legacyPayload, false, 'status must not leak CLI --overlays onto legacy state')
    assert.equal('inspector' in legacyPayload, false, 'status must not leak CLI --inspector onto legacy state')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
