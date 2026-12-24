import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { at } from '../helpers/paths.ts'
import { advance, init, publish, status } from '../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts'
import { block, decide, feedback, session, trace } from '../../packages/bizsim-pack/scripts/bsim/commands/ledger.ts'
import { research } from '../../packages/bizsim-pack/scripts/bsim/commands/research.ts'
import { doctor } from '../../packages/bizsim-pack/scripts/bsim/commands/doctor.ts'
import { setup } from '../../packages/bizsim-pack/scripts/bsim/commands/setup.ts'
import { acceptPack } from '../../packages/bizsim-pack/scripts/bsim/commands/compat.ts'
import { migrateCase } from '../../packages/bizsim-pack/scripts/bsim/commands/migrate.ts'
import { freshRun, runCliInProcess } from '../helpers/run.ts'

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-command-spec-'))
}

test('lifecycle commands refuse missing positional and flag values', () => {
  assert.throws(() => init.run({ positional: ['init'], flags: {} }), /missing --workspace/)
  const project = tempDir()
  assert.throws(() => init.run({ positional: ['init'], flags: { workspace: project } }), /missing --bp/)
  assert.throws(() => status.run({ positional: ['status'], flags: {} }), /missing run directory/)
  const existing = freshRun()
  assert.throws(() => advance.run({ positional: ['advance', existing], flags: {} }), /missing --to/)
  assert.throws(() => advance.run({ positional: ['advance', existing], flags: { to: 'bogus' } }), /unknown phase/)
  assert.throws(() => publish.run({ positional: ['publish'], flags: {} }), /missing run directory/)
})

test('ledger commands refuse missing positional and flag values', () => {
  const runDir = freshRun()
  assert.throws(() => decide.run({ positional: ['decide', runDir], flags: {} }), /missing --type/)
  assert.throws(() => session.run({ positional: ['session', runDir], flags: {} }), /missing --id/)
  assert.throws(() => block.run({ positional: ['block', runDir], flags: {} }), /missing --reason/)
  assert.throws(() => feedback.run({ positional: ['feedback', runDir], flags: {} }), /missing --text/)
  assert.throws(() => trace.run({ positional: ['trace'], flags: {} }), /missing run directory/)
})

test('compat and migrate commands refuse missing arguments', () => {
  assert.throws(() => acceptPack.run({ positional: ['accept-pack'], flags: {} }), /missing run directory/)
  assert.throws(() => migrateCase.run({ positional: ['migrate-case'], flags: {} }), /usage: bsim migrate-case/)
})

test('migrate-case refuses a source symlink and leaves no target', () => {
  const source = freshRun()
  const secret = path.join(tempDir(), 'secret.txt')
  fs.writeFileSync(secret, 'secret\n', 'utf8')
  fs.symlinkSync(secret, path.join(source, 'logs/leak.txt'))
  const target = path.join(tempDir(), 'runs', 'case-migrated')
  assert.throws(
    () => migrateCase.run({ positional: ['migrate-case', source, target], flags: {} }),
    /symlink/,
  )
  assert.equal(fs.existsSync(target), false)
  assert.ok(fs.existsSync(path.join(source, 'state.json')), 'the source stays intact')
})

test('migrate-case refuses a symlinked target parent', () => {
  const source = freshRun()
  const base = tempDir()
  const outside = path.join(base, 'outside')
  fs.mkdirSync(path.join(outside, 'runs'), { recursive: true })
  const link = path.join(base, 'link')
  fs.symlinkSync(outside, link)
  const target = path.join(link, 'runs', 'case-moved')
  assert.throws(
    () => migrateCase.run({ positional: ['migrate-case', source, target], flags: {} }),
    /symlink|real directory/i,
    'a symlinked target parent is refused before the copy',
  )
  assert.deepEqual(fs.readdirSync(path.join(outside, 'runs')), [], 'nothing is written through the link')
  assert.ok(fs.existsSync(path.join(source, 'state.json')), 'the source stays intact')
})

test('setup rejects invalid profile, data, port, tarball, and dsh before installing', async () => {
  const dir = tempDir()
  await assert.rejects(setup.run({ positional: [], flags: { 'profile-mode': 'other' } }), /profile modes are removed/)
  await assert.rejects(setup.run({ positional: [], flags: { home: at('packages/bizsim-pack') } }), /inside the pack/)
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, profile: 'desktop' } }), /reserved/)
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, data: path.join(dir, 'profiles/bizsim') } }), /--data was removed in 0\.3\.0/)
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, 'from-tarball': true } }), /no longer installs/)
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, port: String(0) } }), /TCP port/)
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, dsh: path.join(dir, 'missing') } }), /dsh not found/)
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, dsh: path.join(dir, 'missing'), port: String(3132) } }), /dsh not found/)
  fs.mkdirSync(path.join(dir, 'project'))
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, workspace: path.join(dir, 'project') } }), /inside the DSH home/)
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, link: true } }), /no longer installs/)
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, 'confine-workspace': true } }), /confinement is removed/)
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, data: dir } }), /--data was removed in 0\.3\.0/)
  const parent = tempDir()
  await assert.rejects(setup.run({ positional: [], flags: { home: path.join(parent, 'home'), workspace: at('packages/bizsim-pack') } }), /inside the pack/)
  await assert.rejects(setup.run({ positional: [], flags: { home: dir, install: true } }), /no longer installs/)
})

test('doctor reports an empty home without throwing', async () => {
  const dir = tempDir()
  const code = await doctor.run({ positional: [], flags: { home: dir, 'no-port': true, json: true } })
  assert.ok(code === 0 || code === 1)
})

test('doctor reads a recorded profile even when the pack is not installed', async () => {
  const home = tempDir()
  const profile = path.join(home, 'profiles/bizsim')
  fs.mkdirSync(profile, { recursive: true })
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app', 'dsh-bizsim-pack'] } },
    dependencies: { 'dsh-bizsim-pack': 'file:/tmp/pack' },
  }, null, 2))
  const record = {
    home,
    profile: 'bizsim',
    workspace: { path: path.join(home, 'project') },
    workspaceDocuments: path.join(home, 'workspace-documents'),
    binDir: path.join(profile, 'node_modules/.bin'),
    installSpec: 'file:/tmp/pack',
    port: 3132,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
  }
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), JSON.stringify({ schema: 2, profiles: { bizsim: record } }, null, 2))
  const code = await doctor.run({ positional: [], flags: { home, profile: 'bizsim', 'no-port': true, json: true } })
  assert.ok(code === 0 || code === 1)
})

test('setup refuses a duplicate Agent Teams layer before install', async () => {
  const home = tempDir()
  const profile = path.join(home, 'profiles/bizsim')
  fs.mkdirSync(profile, { recursive: true })
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-experimental-agent-team-profile', 'dsh-bizsim-pack'] } },
    dependencies: { 'dsh-bizsim-pack': 'file:/tmp/pack' },
  }, null, 2))
  await assert.rejects(setup.run({ positional: [], flags: { home, profile: 'bizsim' } }), /Agent Teams/)
})

test('doctor reports an unreadable manifest and a setup-home mismatch', async () => {
  const home = tempDir()
  const profile = path.join(home, 'profiles/bizsim')
  fs.mkdirSync(profile, { recursive: true })
  fs.writeFileSync(path.join(profile, 'package.json'), '{bad')
  const record = {
    home: path.join(home, 'other'),
    profile: 'bizsim',
    casesRoot: path.join(home, 'cases'),
    workspaceDocuments: path.join(home, 'workspace-documents'),
    binDir: path.join(profile, 'node_modules/.bin'),
    installSpec: 'file:/tmp/pack',
    port: 3132,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
  }
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), JSON.stringify({ schema: 2, profiles: { bizsim: record } }, null, 2))
  const code = await doctor.run({ positional: [], flags: { home, profile: 'bizsim', 'no-port': true, json: true } })
  assert.ok(code === 0 || code === 1)
})

test('doctor reports an unreadable installed pack and a manifest without bundles', async () => {
  const home = tempDir()
  const profile = path.join(home, 'profiles/bizsim')
  fs.mkdirSync(path.join(profile, 'node_modules/dsh-bizsim-pack'), { recursive: true })
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({ dsh: { profile: {} } }, null, 2))
  fs.writeFileSync(path.join(profile, 'node_modules/dsh-bizsim-pack/package.json'), '{bad')
  const code = await doctor.run({ positional: [], flags: { home, profile: 'bizsim', 'no-port': true, json: true } })
  assert.ok(code === 0 || code === 1)
})

test('setup refuses a profile patch that already has the answerer without the pack', async () => {
  const home = tempDir()
  const profile = path.join(home, 'profiles/bizsim')
  fs.mkdirSync(profile, { recursive: true })
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app'] } },
  }, null, 2))
  fs.writeFileSync(path.join(profile, 'cordis.patch.yml'), '- id: bizsim-hitl-answerer\n')
  await assert.rejects(setup.run({ positional: [], flags: { home, profile: 'bizsim' } }), /not a profile layer/)
})

test('setup refuses an existing profile that is not a web profile', async () => {
  const home = tempDir()
  const profile = path.join(home, 'profiles/bizsim')
  fs.mkdirSync(profile, { recursive: true })
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['dsh-bizsim-pack'] } },
  }, null, 2))
  await assert.rejects(setup.run({ positional: [], flags: { home, profile: 'bizsim' } }), /without @deepseek-ai\/dsh-web-app/)
})

test('doctor reports an installed pack version that differs from the current pack', async () => {
  const home = tempDir()
  const profile = path.join(home, 'profiles/bizsim')
  const installed = path.join(profile, 'node_modules/dsh-bizsim-pack')
  fs.mkdirSync(path.dirname(installed), { recursive: true })
  fs.cpSync(at('packages/bizsim-pack'), installed, { recursive: true })
  const manifest = JSON.parse(fs.readFileSync(path.join(installed, 'package.json'), 'utf8')) as { version: string }
  manifest.version = '0.1.5'
  fs.writeFileSync(path.join(installed, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)
  const record = {
    home,
    profile: 'bizsim',
    workspace: { path: path.join(home, 'project') },
    workspaceDocuments: path.join(home, 'workspace-documents'),
    binDir: path.join(profile, 'node_modules/.bin'),
    installSpec: 'file:/tmp/pack',
    port: 3132,
    pack: { name: 'dsh-bizsim-pack', version: '0.1.6', digest: 'a'.repeat(64) },
  }
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), JSON.stringify({ schema: 2, profiles: { bizsim: record } }, null, 2))
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-web-app', 'dsh-bizsim-pack'] } },
    dependencies: { 'dsh-bizsim-pack': 'file:/tmp/pack' },
  }, null, 2))
  const code = await doctor.run({ positional: [], flags: { home, profile: 'bizsim', 'no-port': true, json: true } })
  assert.ok(code === 0 || code === 1)
})

test('trace --events reports an unlinked session', async () => {
  const runDir = freshRun()
  const result = await runCliInProcess(['trace', runDir, '--events'])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /no session linked/)
})

test('trace --events before the run directory keeps the positional', async () => {
  const runDir = freshRun()
  const result = await runCliInProcess(['trace', '--events', runDir])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /no session linked/)
})

test('trace refuses a non-integer tail value', async () => {
  const runDir = freshRun()
  for (const value of ['abc', '0', '-5']) {
    const result = await runCliInProcess(['trace', runDir, '--tail', value])
    assert.equal(result.status, 2, `${value} is refused`)
    assert.match(result.stderr, /--tail must be a positive integer/)
  }
  assert.equal((await runCliInProcess(['trace', runDir, '--tail', '5'])).status, 0)
})

test('feedback accepts --foo and --help as valued flag strings without triggering help hijack', async () => {
  const runDir = freshRun()
  const fooRes = await runCliInProcess(['feedback', runDir, '--text', '--foo'])
  assert.equal(fooRes.status, 0, fooRes.stderr)
  const helpValRes = await runCliInProcess(['feedback', runDir, '--text', '--help'])
  assert.equal(helpValRes.status, 0, helpValRes.stderr)
  assert.doesNotMatch(helpValRes.stdout, /Usage:/)
  const feedbackFile = fs.readFileSync(path.join(runDir, 'human/FEEDBACK.md'), 'utf8')
  assert.match(feedbackFile, /--foo/)
  assert.match(feedbackFile, /--help/)

  // Standalone help and missing-value errors stay intact.
  const helpCmd = await runCliInProcess(['feedback', '--help'])
  assert.equal(helpCmd.status, 0)
  assert.match(helpCmd.stdout, /Usage:/)
  const missingVal = await runCliInProcess(['feedback', runDir, '--text'])
  assert.equal(missingVal.status, 2)
  assert.match(missingVal.stderr, /missing --text/)
  const followedByKnownFlag = await runCliInProcess(['feedback', runDir, '--text', '--route', 'polish'])
  assert.equal(followedByKnownFlag.status, 2)
  assert.match(followedByKnownFlag.stderr, /missing --text/)
})

test('status on a missing run names the run instead of a lock temp file', async () => {
  const missing = path.join(tempDir(), 'no-such-run')
  const result = await runCliInProcess(['status', missing])
  assert.equal(result.status, 2)
  assert.match(result.stderr, /not a run directory/)
  assert.ok(!/\.bsim\.lock\.tmp-/.test(result.stderr), `internal lock path leaked: ${result.stderr}`)
  // An existing non-run directory keeps its distinct, actionable message.
  const empty = tempDir()
  const emptyResult = await runCliInProcess(['status', empty])
  assert.equal(emptyResult.status, 2)
  assert.match(emptyResult.stderr, /state\.json (?:is )?missing/)
})

test('every bsim command printed in the run playbook executes', async () => {
  const runDir = freshRun()
  // The documented composite repair form: `bsim check <run> --gate basis/sources`.
  const composite = await runCliInProcess(['check', runDir, '--gate', 'basis/sources'])
  assert.notEqual(composite.status, 2, composite.stderr)
  assert.doesNotMatch(composite.stderr, /unknown gate/)
  const single = await runCliInProcess(['check', runDir, '--gate', 'basis'])
  assert.notEqual(single.status, 2, single.stderr)
  // Unknown names still refuse, and the composite never accepts one.
  const unknown = await runCliInProcess(['check', runDir, '--gate', 'basis/nope'])
  assert.equal(unknown.status, 2)
  assert.match(unknown.stderr, /unknown gate/)
})

// BUG-778 regression
test('status names the artifact and the class instead of raw parser text', () => {
  // `readState` called `JSON.parse` directly, so a truncated state surfaced as
  // `bsim: Unexpected end of JSON input` with no artifact named (BUG-778).
  const runDir = freshRun()
  fs.writeFileSync(path.join(runDir, 'state.json'), '{"run_id":"case-demo","phase":', 'utf8')
  assert.throws(
    () => status.run({ positional: ['status', runDir], flags: {} }),
    (error: Error) => {
      assert.match(error.message, /state\.json/)
      assert.match(error.message, /not valid JSON/)
      assert.doesNotMatch(error.message, /Unexpected end of JSON input/)
      return true
    },
  )
})

// BUG-778 regression (lock path)
test('a run path that is a file is refused as not-a-run, not as an internal lock errno', () => {
  // `bsim status package.json` opened `<abs>/package.json/.bsim.lock.tmp-…` and
  // surfaced the raw ENOTDIR, naming no artifact and no class (BUG-778).
  assert.throws(
    () => status.run({ positional: ['status', at('package.json')], flags: {} }),
    (error: Error) => {
      assert.match(error.message, /not a run directory/)
      assert.doesNotMatch(error.message, /ENOTDIR|\.bsim\.lock/)
      return true
    },
  )
})

// BUG-778 regression (research plan input)
test('research plan names its file and class instead of the JSON parser text', () => {
  // `bsim research plan <case> --file <bad.json>` surfaced the bare parser text
  // `Unexpected end of JSON input` with no file named (BUG-778).
  const runDir = freshRun()
  const bad = path.join(tempDir(), 'bad-plan.json')
  fs.writeFileSync(bad, '{"plan_id":', 'utf8')
  assert.throws(
    () => research.run({ positional: ['research', 'plan', runDir], flags: { file: bad } }),
    (error: Error) => {
      assert.match(error.message, /research plan file is not valid JSON/)
      assert.match(error.message, /bad-plan\.json/)
      assert.doesNotMatch(error.message, /Unexpected end of JSON input/)
      return true
    },
  )
})

// BUG-787 regression
test('a failed audit append names the artifact, not the host path', async () => {
  // `bsim check` on a directory-swapped `logs/checks.md` printed the kernel errno
  // and the host's absolute path, and every G19/G20 writer rendered the same raw
  // message (BUG-787). The sentence owes the run-relative artifact and the class.
  const runDir = freshRun()
  const log = path.join(runDir, 'logs/checks.md')
  const hostPath = /\/var\/|\/private\/|\/Users\/|EISDIR|ENOENT|\.tmp/

  fs.rmSync(log, { force: true })
  fs.mkdirSync(log)
  try {
    const res = await runCliInProcess(['check', runDir, '--gate', 'structure'])
    assert.equal(res.status, 1, 'a failed gate whose audit sink is broken still reports the gate failure')
    assert.match(res.stderr, /could not append the check audit row/)
    assert.match(res.stderr, /logs\/checks\.md/, 'names the run-relative artifact')
    assert.match(res.stderr, /\bG19\b/, 'keeps the rule id')
    assert.match(res.stderr, /directory/, 'names the failure class')
    assert.doesNotMatch(res.stderr, hostPath, 'no host path, errno, or temp name')
  } finally {
    fs.rmSync(log, { recursive: true, force: true })
    fs.writeFileSync(log, '', 'utf8')
  }

  // The symlink refusal names the artifact too, not the private host path.
  fs.rmSync(log, { force: true })
  fs.symlinkSync('/etc/hosts', log)
  try {
    const res = await runCliInProcess(['check', runDir, '--gate', 'structure'])
    assert.equal(res.status, 1)
    assert.match(res.stderr, /\bG18\b/, 'the symlink rule keeps its id')
    assert.match(res.stderr, /logs\/checks\.md/, 'names the run-relative artifact')
    assert.match(res.stderr, /symlink/, 'names the failure class')
    assert.ok(!res.stderr.includes(runDir), 'no absolute case path (the host path regexes are platform-specific)')
  } finally {
    fs.rmSync(log, { force: true })
    fs.writeFileSync(log, '', 'utf8')
  }

  // The audit append is one of the write surface: the atomic writer renders the
  // same sentence, so a second sink cannot keep the old leak (BUG-787).
  const planFile = path.join(tempDir(), 'plan.json')
  fs.writeFileSync(planFile, `${JSON.stringify({
    schema: 1,
    plan_id: 'RP-1',
    gap_basis_refs: ['B-1'],
    purpose: 'prove the write surface names its artifact',
    urls: [{ url: 'https://example.test/a', purpose: 'fixture' }],
    limits: {},
    output_handling: 'cite only',
    status: 'draft',
  })}\n`, 'utf8')
  const markdown = path.join(runDir, 'research/RESEARCH_PLAN.md')
  fs.mkdirSync(path.dirname(markdown), { recursive: true })
  fs.mkdirSync(markdown, { recursive: true })
  const planRes = await runCliInProcess(['research', 'plan', runDir, '--file', planFile])
  assert.equal(planRes.status, 2, 'a failed derived write fails the command')
  assert.match(planRes.stderr, /research\/RESEARCH_PLAN\.md/, 'names the run-relative artifact')
  // The rule id follows the writer that owns the entry: a single atomic write is
  // G19, and a multi-file commit (the plan's two views) is G20.
  assert.match(planRes.stderr, /\bG(?:19|20)\b/)
  assert.match(planRes.stderr, /not (?:a directory|a regular file)/)
  assert.doesNotMatch(planRes.stderr, hostPath, 'no host path, errno, or temp name')

  // The lock and the rotation are case writes in the same owner: their refusals
  // name the class, never the internal temp path or the host's directory.
  const reviewedRun = (): string => {
    const runDir = freshRun()
    const stateFile = path.join(runDir, 'state.json')
    const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as Record<string, unknown>
    state.phase = 'reviewed'
    state.status = 'draft_by_agent'
    fs.writeFileSync(stateFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8')
    return runDir
  }
  const lockedRun = reviewedRun()
  fs.chmodSync(lockedRun, 0o555)
  try {
    const locked = await runCliInProcess(['rerun', lockedRun, '--reason', 'probe'])
    assert.equal(locked.status, 2)
    assert.match(locked.stderr, /cannot lock the run: permission denied/)
    assert.ok(!locked.stderr.includes(lockedRun), 'no absolute case path')
    assert.doesNotMatch(locked.stderr, /EACCES|EPERM|\.tmp/)
  } finally {
    fs.chmodSync(lockedRun, 0o755)
  }

  const rotationRun = reviewedRun()
  const historyIter = path.join(rotationRun, 'history/iter-0')
  fs.mkdirSync(historyIter, { recursive: true })
  fs.chmodSync(historyIter, 0o555)
  try {
    const rotation = await runCliInProcess(['rerun', rotationRun, '--reason', 'probe'])
    assert.equal(rotation.status, 2)
    assert.match(rotation.stderr, /cannot rotate history\/iter-0: permission denied/)
    assert.ok(!rotation.stderr.includes(rotationRun), 'no absolute case path')
    assert.doesNotMatch(rotation.stderr, /EACCES|EPERM|ENOENT/)
  } finally {
    fs.chmodSync(historyIter, 0o755)
  }
})

test('an unknown command with --help still exits 2', async () => {
  const unknown = await runCliInProcess(['bogus', '--help'])
  assert.equal(unknown.status, 2)
  assert.match(unknown.stderr, /unknown command: bogus/)
  assert.doesNotMatch(unknown.stdout, /Usage:/, 'an unknown command must not print the global help')

  // Known commands print focused subcommand help (not the full global usage list).
  const help = await runCliInProcess(['status', '--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /^bsim status\n\nUsage:\n  bsim status /m)
  assert.doesNotMatch(help.stdout, /bsim doctor/, 'per-command --help must focus on that command')
})
