// unit-blind-spot: tests subprocess/env boundaries for bsim CLI commands and cordis.patch.yml rewriting
import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseCommand } from '../../packages/bizsim-pack/scripts/bsim/args.ts'
import { main as cliMain } from '../../packages/bizsim-pack/scripts/bsim/cli-main.ts'
import { bundlePatchProblems, doctor } from '../../packages/bizsim-pack/scripts/bsim/commands/doctor.ts'
import { migrateCase } from '../../packages/bizsim-pack/scripts/bsim/commands/migrate.ts'
import { resolveWorkspace } from '../../packages/bizsim-pack/scripts/bsim/commands/runs.ts'
import { start } from '../../packages/bizsim-pack/scripts/bsim/commands/start.ts'
import { uninstall } from '../../packages/bizsim-pack/scripts/bsim/commands/uninstall.ts'
import { findBlockRow, removeRows } from '../../packages/bizsim-pack/scripts/bsim/profile-patch.ts'
import { readSetupRegistry } from '../../packages/bizsim-pack/src/lib/setup-record.ts'
import { assertWorkspace, assertWorkspaceBoundary } from '../../packages/bizsim-pack/src/lib/workspace.ts'
import { bsim, freshRun } from '../helpers/run.ts'
import { writeFile } from '../helpers/paths.ts'

async function captureStd(fn: () => number | Promise<number>): Promise<{ code: number; stdout: string; stderr: string }> {
  let stdout = ''
  let stderr = ''
  const origOut = process.stdout.write.bind(process.stdout)
  const origErr = process.stderr.write.bind(process.stderr)
  const origLog = console.log.bind(console)
  process.stdout.write = ((chunk: unknown) => {
    stdout += String(chunk)
    return true
  })
  process.stderr.write = ((chunk: unknown) => {
    stderr += String(chunk)
    return true
  })
  console.log = (...args: unknown[]) => {
    stdout += `${args.map(String).join(' ')}\n`
  }
  let code = 0
  try {
    code = await fn()
  } finally {
    process.stdout.write = origOut
    process.stderr.write = origErr
    console.log = origLog
  }
  return { code, stdout, stderr }
}

// BUG-1075
test('emits empty flow array when removeRows strips all entries leaving only comments', async () => {
  const result = removeRows(
    '- id: ui-trajectory\n  disabled: true\n# user trailing comment\n',
    id => id === 'ui-trajectory',
  )
  assert.deepEqual(result.removed, ['ui-trajectory'])
  assert.match(result.text, /\[\]\s*$/)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-uninst-'))
  const home = path.join(tmp, 'home')
  const patchPath = path.join(home, 'profiles', 'bizsim', 'cordis.patch.yml')
  writeFile(patchPath, '- id: ui-trajectory\n  disabled: true\n# keep note\n')
  const out = await captureStd(() => uninstall.run({ positional: ['uninstall'], flags: { home, 'legacy-rows': true, json: true } }))
  assert.equal(out.code, 0, out.stderr)
  assert.match(fs.readFileSync(patchPath, 'utf8'), /\[\]\s*$/)
})

// BUG-1076
test('parses multi-space dash indent and ignores nested documentsDirectory keys', () => {
  const row = findBlockRow(
    '-   id: workspace-controller\n    disabled: true\n    other:\n      documentsDirectory: /decoy/nested\n',
    'workspace-controller',
  )
  assert.equal(row.found, true)
  assert.equal(row.disabled, true)
  assert.equal(row.documentsDirectory, null)
})

// BUG-1077
test('flags unsupported shape for --- prefix flow arrays and multiline flow rows', () => {
  const flowDoc = findBlockRow('---\n[{ id: workspace-controller, disabled: true }]\n', 'workspace-controller')
  assert.ok(flowDoc.unsupported !== null)
  const multiline = findBlockRow('- {\n  id: workspace-controller,\n  disabled: true\n}\n', 'workspace-controller')
  assert.ok(multiline.unsupported !== null)
  // Cross-row boundary: an earlier unrelated flow row must not taint a later block row
  const mixed = findBlockRow('- { id: other }\n- id: workspace-controller\n  disabled: true\n', 'workspace-controller')
  assert.equal(mixed.unsupported, null)
  assert.equal(mixed.found, true)
})

// BUG-1078
test('rejects workspace containing DSH_HOME in assertWorkspace and assertWorkspaceBoundary', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-ws-'))
  const ws = path.join(tmp, 'ws')
  const home = path.join(ws, '.dsh-inside')
  fs.mkdirSync(home, { recursive: true })
  assert.throws(() => assertWorkspaceBoundary(ws, { home }))
  assert.throws(() => assertWorkspace(ws, { home }))
})

// BUG-1079
test('ignores whitespace-only BSIM_HOME when DSH_HOME is set', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-env-'))
  const fakeHome = path.join(tmp, 'fake-home')
  const isoHome = path.join(tmp, 'iso-home')
  const globalWs = path.join(tmp, 'global-ws')
  const isoWs = path.join(tmp, 'iso-ws')
  fs.mkdirSync(globalWs, { recursive: true })
  fs.mkdirSync(isoWs, { recursive: true })
  writeFile(path.join(fakeHome, '.dsh', 'bizsim', 'setup.json'), JSON.stringify({
    schema: 2,
    default_profile: 'bizsim',
    profiles: {
      bizsim: {
        home: path.join(fakeHome, '.dsh'),
        profile: 'bizsim',
        installSpec: 'dsh-bizsim-pack',
        port: 3132,
        pack: { name: 'dsh-bizsim-pack', version: '0.7.3', digest: 'a'.repeat(64) },
        workspace: { path: globalWs },
      },
    },
  }))
  writeFile(path.join(isoHome, 'bizsim', 'setup.json'), JSON.stringify({
    schema: 2,
    default_profile: 'bizsim',
    profiles: {
      bizsim: {
        home: isoHome,
        profile: 'bizsim',
        installSpec: 'dsh-bizsim-pack',
        port: 3132,
        pack: { name: 'dsh-bizsim-pack', version: '0.7.3', digest: 'a'.repeat(64) },
        workspace: { path: isoWs },
      },
    },
  }))
  const prev = {
    HOME: process.env.HOME,
    BSIM_HOME: process.env.BSIM_HOME,
    DSH_HOME: process.env.DSH_HOME,
    BSIM_WORKSPACE: process.env.BSIM_WORKSPACE,
  }
  process.env.HOME = fakeHome
  process.env.BSIM_HOME = '   '
  process.env.DSH_HOME = isoHome
  delete process.env.BSIM_WORKSPACE
  const restoreEnv = (key: 'HOME' | 'BSIM_HOME' | 'DSH_HOME' | 'BSIM_WORKSPACE', value: string | undefined): void => {
    if (value === undefined) Reflect.deleteProperty(process.env, key)
    else process.env[key] = value
  }
  try {
    const resolved = resolveWorkspace()
    assert.equal(resolved.workspace, isoWs)
  } finally {
    restoreEnv('HOME', prev.HOME)
    restoreEnv('BSIM_HOME', prev.BSIM_HOME)
    restoreEnv('DSH_HOME', prev.DSH_HOME)
    restoreEnv('BSIM_WORKSPACE', prev.BSIM_WORKSPACE)
  }
})

// BUG-1080
test('does not execute first dshArgs flag string as binary in doctor or start', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-dshargs-'))
  const home = path.join(tmp, 'home')
  const ws = path.join(tmp, 'ws')
  fs.mkdirSync(ws, { recursive: true })
  writeFile(path.join(home, 'bizsim', 'setup.json'), JSON.stringify({
    schema: 1,
    home,
    profile: 'bizsim',
    installSpec: 'dsh-bizsim-pack',
    port: 3132,
    pack: { name: 'dsh-bizsim-pack', version: '0.7.3', digest: 'a'.repeat(64) },
    dsh: '/bin/echo',
    dshArgs: ['--fake-flag'],
    workspace: { path: ws },
  }))
  const docOut = await captureStd(() => doctor.run({ positional: ['doctor'], flags: { home, json: true } }))
  const docJson = JSON.parse(docOut.stdout) as { checks: { id: string; ok: boolean; detail?: string }[] }
  const dshCheck = docJson.checks.find(c => c.id === 'dsh')
  assert.ok(dshCheck, 'expected dsh check')
  assert.equal(dshCheck.ok, true, JSON.stringify(dshCheck))

  const startOut = await captureStd(() => start.run({ positional: ['start'], flags: { home, 'dry-run': true } }))
  assert.equal(startOut.code, 0, startOut.stderr)
  const plan = JSON.parse(startOut.stdout) as { file: string; args: string[] }
  assert.equal(plan.file, '/bin/echo')
  assert.ok(!plan.args.includes('--fake-flag'))
})

// BUG-1081
test('rejects invalid profile keys like ., .., and node_modules in readSetupRegistry', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-prof-'))
  for (const badKey of ['.', '..', 'node_modules']) {
    const home = path.join(tmp, `h-${badKey.replace(/\./g, 'dot')}`)
    writeFile(path.join(home, 'bizsim', 'setup.json'), JSON.stringify({
      schema: 2,
      default_profile: badKey,
      profiles: {
        [badKey]: {
          home,
          profile: badKey,
          installSpec: 'dsh-bizsim-pack',
          port: 3132,
          pack: { name: 'dsh-bizsim-pack', version: '0.7.3', digest: 'a'.repeat(64) },
        },
      },
    }))
    assert.throws(() => readSetupRegistry(home), /invalid profile key/i)
  }
})

// BUG-1082
test('refuses hidden, .archive, and non-case targets in runs/ and writes markers on migrate-case', async () => {
  const src = freshRun({ type: 'quick_review' })
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-mig-'))
  const ws = path.join(tmp, 'mig-ws')
  for (const badName of ['.hidden', '.archive', 'not-case']) {
    assert.throws(() => migrateCase.run({ positional: ['migrate-case', src, path.join(ws, 'runs', badName)], flags: {} }))
  }
  const okTarget = path.join(ws, 'runs', 'case-migrated')
  const out = await captureStd(() => migrateCase.run({ positional: ['migrate-case', src, okTarget], flags: {} }))
  assert.equal(out.code, 0, out.stderr)
  assert.ok(fs.existsSync(path.join(ws, 'runs', '.bizsim.json')))
  assert.ok(fs.existsSync(path.join(ws, 'runs', '.gitignore')))
})

// BUG-1083
test('strips inline =value when checking knownFlag in parseCommand and isHelpRequest', async () => {
  assert.throws(() => parseCommand(
    ['--text', '--source=system'],
    { text: { type: 'string', allowFlagLike: true }, source: { type: 'string' } },
  ))
  const runDir = freshRun({ type: 'quick_review' })
  await assert.rejects(() => cliMain(['feedback', runDir, '--text', '--source=system', '--help']), /missing --text/i)
})

// BUG-1084
test('exits non-zero for bsim brief --json when DECISION.json is missing', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const res = bsim(['brief', runDir, '--json'])
  assert.equal(res.status, 2)
  const parsed = JSON.parse(res.stdout) as { readiness: unknown; errors: string[] }
  assert.ok(parsed.errors.length > 0)
})

// BUG-1085
test('emits JSON error payload on stdout for bsim trace --json failures', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const statePath = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as Record<string, unknown>
  state.session_id = 'session-test-0001'
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
  const res = bsim(['trace', runDir, '--events', '--json'], { DSH_HOME: '' })
  assert.equal(res.status, 2)
  const parsed = JSON.parse(res.stdout) as { events: unknown[]; error?: string }
  assert.deepEqual(parsed.events, [])
  assert.ok(typeof parsed.error === 'string' && parsed.error.length > 0)
})

// BUG-1086
test('rejects bare https:// URL and invalid ISO-8601 timestamp in research record', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const badUrl = bsim([
    'research', 'record', runDir,
    '--url', 'https://',
    '--sha256', 'a'.repeat(64),
    '--retrieved-at', '2026-12-23T00:00:00Z',
    '--license', 'MIT',
    '--freshness', '2026',
    '--quality', 'high',
  ])
  assert.notEqual(badUrl.status, 0)
  assert.match(badUrl.stderr, /valid https URL/i)

  const badTime = bsim([
    'research', 'record', runDir,
    '--url', 'https://example.com/report',
    '--sha256', 'a'.repeat(64),
    '--retrieved-at', '1',
    '--license', 'MIT',
    '--freshness', '2026',
    '--quality', 'high',
  ])
  assert.notEqual(badTime.status, 0)
  assert.match(badTime.stderr, /ISO-8601/i)
})

// BUG-1087
test('accepts valid string-form dsh.bundle.patch in bundlePatchProblems', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-patch-'))
  writeFile(path.join(tmp, 'cordis.patch.yml'), '[]\n')
  const problems = bundlePatchProblems(tmp, { dsh: { bundle: { patch: './cordis.patch.yml' } } })
  assert.deepEqual(problems, [])
})

// BUG-1088
test('reports dangling symlink as exists: true in doctor --data --json', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-r7-link-'))
  const home = path.join(tmp, 'home')
  fs.mkdirSync(home, { recursive: true })
  fs.symlinkSync('/nonexistent/creds', path.join(home, '.credentials.yaml'))
  const out = await captureStd(() => doctor.run({ positional: ['doctor'], flags: { home, data: true, json: true } }))
  const parsed = JSON.parse(out.stdout) as { data: { id: string; exists: boolean }[] }
  const row = parsed.data.find(d => d.id === 'credentials')
  assert.ok(row, 'expected credentials row')
  assert.equal(row.exists, true)
})

// BUG-1091 (CLI refusal)
test('refuses bsim feedback --source system at the CLI boundary', () => {
  const runDir = freshRun({ type: 'quick_review' })
  const res = bsim(['feedback', runDir, '--source', 'system', '--text', 'block_disposition resume'])
  assert.notEqual(res.status, 0)
  assert.match(res.stderr, /--source system/i)
})
