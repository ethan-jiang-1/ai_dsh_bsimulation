import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { COMMANDS, main as cliMain } from '../../packages/bizsim-pack/scripts/bsim/cli.mjs'
import { freshRun, runCliInProcess } from '../helpers/run.ts'

/** The cli.mjs entry is untyped; this is the invocation contract the suite drives. */
const cliMainTyped = cliMain as (argv: string[]) => Promise<number>

/** One flag schema row; the registry arrives untyped from `cli.mjs`. */
interface CliFlagSchema {
  type: string
  role?: string
  message?: string
  allowNumber?: boolean
}

/** One command or subcommand this matrix walks. */
interface CliCommandSchema {
  usage?: string
  positionalMax?: number
  subcommands?: Record<string, CliCommandSchema>
  flags?: Record<string, CliFlagSchema>
}

const COMMANDS_VIEW = COMMANDS as Record<string, CliCommandSchema>

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-command-matrix-'))
}

/**
 * A command acts on the target it was given. A positional it does not take is
 * an error, never a silently dropped path that lets the command fall back to an
 * ambient target (a home, a workspace).
 */
test('every command refuses a positional it does not take', async () => {
  for (const [name, command] of Object.entries(COMMANDS_VIEW)) {
    const max = command.positionalMax ?? 0
    const extra = Array.from({ length: max + 1 }, (_, index) => `extra-${index}`)
    await assert.rejects(
      () => cliMainTyped([name, ...extra]),
      /unexpected argument|unknown .*subcommand/,
      `${name} accepted ${max + 1} positional arguments`,
    )
  }
})

test('every command declares the arity its usage line shows', () => {
  for (const [name, command] of Object.entries(COMMANDS_VIEW)) {
    if (command.subcommands) continue
    const usage = String(command.usage).replace(/`/g, '')
    const afterName = usage.slice(usage.indexOf(`bsim ${name}`) + `bsim ${name}`.length).trim()
    const tokens = afterName.split(/\s+/).filter(Boolean)
    // A `<place>` directly after a `--flag` is that flag's value, not a
    // positional; everything else in angle brackets is one.
    const positional = tokens.filter((token, index) => {
      const clean = token.replace(/[[\]]/g, '')
      if (!clean.startsWith('<')) return false
      const previous = index === 0 ? '' : (tokens[index - 1] ?? '').replace(/[[\]]/g, '')
      return !previous.startsWith('--')
    })
    assert.equal(command.positionalMax ?? 0, positional.length, `${name} usage declares ${positional.length} positional argument(s)`)
  }
})

test('every registered command declares and enforces its flag schema', async () => {
  const cli = await import('../../packages/bizsim-pack/scripts/bsim/cli.mjs')
  const args = await import('../../packages/bizsim-pack/scripts/bsim/args.ts')
  assert.equal(typeof cli.COMMANDS, 'object', 'cli.mjs must export COMMANDS')
  assert.equal(typeof args.parseCommand, 'function', 'args.mjs must export parseCommand')
  assert.equal((args as typeof args & { BOOLEAN_FLAGS?: unknown }).BOOLEAN_FLAGS, undefined, 'global BOOLEAN_FLAGS must be retired')

  const entries: { argvPrefix: string[]; label: string; command: CliCommandSchema }[] = []
  const cliCommands = cli.COMMANDS as Record<string, CliCommandSchema>
  for (const [name, command] of Object.entries(cliCommands)) {
    if (command.subcommands) {
      for (const [sub, subCommand] of Object.entries(command.subcommands)) {
        entries.push({ argvPrefix: [name, sub], label: `${name} ${sub}`, command: subCommand })
      }
    } else {
      entries.push({ argvPrefix: [name], label: name, command })
    }
  }
  assert.ok(entries.length >= 34, `expected at least 34 commands/subcommands, got ${entries.length}`)

  let checkedBooleans = 0
  let checkedStrings = 0
  let checkedRemoved = 0
  let checkedWorkspaceRoles = 0
  let checkedOutFileRoles = 0
  const runDir = freshRun()
  for (const { argvPrefix, label, command } of entries) {
    assert.ok(command.flags && typeof command.flags === 'object' && !Array.isArray(command.flags), `${label}: missing flags schema`)
    const usageFlags = new Set([...(command.usage ?? '').matchAll(/--([a-z][a-z0-9-]*)/g)].map(m => m[1] ?? ''))
    for (const [flag, spec] of Object.entries(command.flags)) {
      assert.ok(['boolean', 'string', 'removed'].includes(spec.type), `${label} --${flag}: invalid flag type ${spec.type}`)
      if (spec.type !== 'removed') {
        assert.ok(usageFlags.has(flag), `${label}: schema flag --${flag} missing from usage`)
      }
      if (spec.type === 'boolean') {
        checkedBooleans += 1
        const parsed = args.parseCommand([`--${flag}`, '__sentinel_pos__'], command.flags)
        assert.equal(parsed.flags[flag], true, `${label} --${flag}: boolean flag must parse true`)
        assert.deepEqual(parsed.positional, ['__sentinel_pos__'], `${label} --${flag}: boolean flag consumed positional`)
        assert.throws(() => args.validateFlags({ [flag]: 'yes' }, command.flags), /takes no value/)
      } else if (spec.type === 'string') {
        checkedStrings += 1
        assert.throws(() => args.parseCommand([`--${flag}`], command.flags), /missing --|must be a TCP port/i, `${label} --${flag}: parseCommand must reject valueless string flag`)
        assert.throws(() => args.parseCommand([`--${flag}`, '   '], command.flags), /missing --|must be a TCP port/i, `${label} --${flag}: parseCommand must reject blank string flag`)
        assert.throws(() => args.validateFlags({ [flag]: '   ' }, command.flags), /missing --|must be a TCP port/i)
        if (!spec.allowNumber) {
          assert.throws(() => args.validateFlags({ [flag]: 42 }, command.flags), /missing --|must be a TCP port/i)
        }
        const valueless = await runCliInProcess([...argvPrefix, `--${flag}`], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' })
        assert.equal(valueless.status, 2, `${label} --${flag} without value must exit 2 (got ${valueless.status}: ${valueless.stderr})`)
        assert.match(valueless.stderr, /missing --|must be a TCP port/i, `${label} --${flag} stderr: ${valueless.stderr}`)
        if (spec.role === 'workspace') {
          checkedWorkspaceRoles += 1
          const badWs = await runCliInProcess([...argvPrefix, `--${flag}`, runDir], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' })
          assert.notEqual(badWs.status, 0, `${label} --${flag} <runDir> must refuse a run bundle as workspace`)
          assert.equal(fs.existsSync(path.join(runDir, 'runs')), false, `${label}: refused workspace must not create nested runs/`)
        }
        if (spec.role === 'outFile') {
          checkedOutFileRoles += 1
          const linkDir = tempDir()
          const outside = path.join(linkDir, 'outside.txt')
          const link = path.join(linkDir, 'link.out')
          fs.writeFileSync(outside, 'untouched\n', 'utf8')
          fs.symlinkSync(outside, link)
          const sym = await runCliInProcess([...argvPrefix, runDir, `--${flag}`, link], { DSH_HOME: '' })
          assert.equal(sym.status, 2, `${label} --${flag} symlink must exit 2 (got ${sym.status}: ${sym.stderr})`)
          assert.match(sym.stderr, /symlink/i, `${label} --${flag} symlink stderr: ${sym.stderr}`)
          assert.equal(fs.readFileSync(outside, 'utf8'), 'untouched\n', `${label} --${flag} must not write through symlink`)
        }
      } else if (spec.type === 'removed') {
        checkedRemoved += 1
        const removed = await runCliInProcess([...argvPrefix, `--${flag}`], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' })
        assert.equal(removed.status, 2, `${label} --${flag} removed flag must exit 2`)
        assert.ok(removed.stderr.includes(spec.message ?? ''), `${label} --${flag} stderr missing migration message: ${removed.stderr}`)
      }
    }
    for (const flag of usageFlags) {
      assert.ok(Object.hasOwn(command.flags, flag), `${label}: usage flag --${flag} missing from schema`)
    }
    const unknown = await runCliInProcess([...argvPrefix, '--no-such-flag-xyz'], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' })
    assert.equal(unknown.status, 2, `${label}: unknown flag must exit 2`)
    assert.match(unknown.stderr, /unknown flag/i, `${label}: unknown flag stderr: ${unknown.stderr}`)
  }
  assert.ok(checkedBooleans >= 18, `expected >=18 boolean flags checked, got ${checkedBooleans}`)
  assert.ok(checkedStrings >= 40, `expected >=40 string flags checked, got ${checkedStrings}`)
  assert.ok(checkedRemoved >= 6, `expected >=6 removed flags checked, got ${checkedRemoved}`)
  assert.ok(checkedWorkspaceRoles >= 7, `expected >=7 workspace role flags checked, got ${checkedWorkspaceRoles}`)
  assert.ok(checkedOutFileRoles >= 2, `expected >=2 outFile role flags checked, got ${checkedOutFileRoles}`)

  // Prototype-key commands must be rejected as unknown commands, never crash on Object.prototype.
  for (const proto of ['toString', 'constructor']) {
    const res = await runCliInProcess([proto], { DSH_HOME: '' })
    assert.equal(res.status, 2)
    assert.match(res.stderr, /unknown command/i)
  }

  const startPort = await runCliInProcess(['start', '--port', '--dry-run'], { DSH_HOME: '', DSH_BIN: '', BSIM_WORKSPACE: '' })
  assert.equal(startPort.status, 2)
  assert.match(startPort.stderr, /missing --port|must be a TCP port/i)
  const blankVal = await runCliInProcess(['trace', runDir, '--tail', '   '], { DSH_HOME: '' })
  assert.equal(blankVal.status, 2)
  assert.match(blankVal.stderr, /missing --tail/i)
})

test('destructive commands declare destructive:true and never fall back to ambient DSH_HOME or BSIM_WORKSPACE', async () => {
  const cli = await import('../../packages/bizsim-pack/scripts/bsim/cli.mjs')
  const cliCommands = cli.COMMANDS as Record<string, CliCommandSchema>
  for (const name of ['clean', 'uninstall', 'archive', 'restore', 'purge']) {
    assert.equal((cliCommands[name] as { destructive?: boolean } | undefined)?.destructive, true, `${name} must declare destructive: true`)
  }

  const ambientHome = tempDir()
  fs.mkdirSync(path.join(ambientHome, 'bizsim'), { recursive: true })
  const setupFile = path.join(ambientHome, 'bizsim/setup.json')
  fs.writeFileSync(setupFile, '{"schema":2,"profiles":{"bizsim":{}}}\n')
  const ambientWs = tempDir()
  const runDir = freshRun()
  const env = { DSH_HOME: ambientHome, BSIM_HOME: ambientHome, BSIM_WORKSPACE: ambientWs }

  for (const argv of [['clean', '--yes'], ['uninstall'], ['archive', '--yes'], ['restore'], ['purge', '--id', 'case-run', '--yes']]) {
    const res = await runCliInProcess(argv, env)
    assert.equal(res.status, 2, `${argv.join(' ')} without target must exit 2`)
  }
  assert.equal(fs.readFileSync(setupFile, 'utf8'), '{"schema":2,"profiles":{"bizsim":{}}}\n')
  assert.ok(fs.existsSync(path.join(runDir, 'state.json')))
})

test('compiled lib/bsim-cli.js exports the same COMMANDS registry as cli-main.ts', async () => {
  const built = await import('../../packages/bizsim-pack/lib/bsim-cli.js')
  assert.deepEqual(Object.keys(built.COMMANDS as Record<string, unknown>).sort(), Object.keys(COMMANDS as Record<string, unknown>).sort())
  assert.equal(typeof built.main, 'function')

  const helpRes = await runCliInProcess(['--help'])
  assert.equal(helpRes.status, 0)
  assert.match(helpRes.stdout, /bsim — BizSim run CLI/)

  const whichRes = await runCliInProcess(['--which'])
  assert.equal(whichRes.status, 0)
  assert.match(whichRes.stdout, /^bsim: branch=DIRECT cli=.*cli\.mjs\n$/)

  // A bug report must be able to name the build it ran without a profile.
  const versionRes = await runCliInProcess(['--version'])
  assert.equal(versionRes.status, 0)
  assert.match(versionRes.stdout, /^bsim \d+\.\d+\.\d+ \(dsh-bizsim-pack\)\n$/)
})

test('every CLI command except doctor refuses BSIM_CASES at the single dispatch entry', async () => {
  const names = Object.keys(COMMANDS as Record<string, unknown>).sort()
  assert.ok(names.length >= 20, 'auto-enumerate COMMANDS rather than hardcoding a subset')
  for (const name of names) {
    if (name === 'doctor') continue
    const res = await runCliInProcess([name], { BSIM_CASES: '/tmp/legacy-bsim-cases' })
    assert.notEqual(res.status, 0, `${name} must fail closed when BSIM_CASES is set`)
    assert.match(res.stderr, /BSIM_CASES was removed in 0\.3\.0/, `${name} must report the single-entry BSIM_CASES refusal`)
  }
  // Exempt metadata/help commands and blank BSIM_CASES still succeed cleanly.
  for (const exempt of [['--help'], ['--version'], ['-v'], ['--which'], ['status', '--help']]) {
    const res = await runCliInProcess(exempt, { BSIM_CASES: '/tmp/legacy-bsim-cases' })
    assert.equal(res.status, 0, `${exempt.join(' ')} must remain exempt from BSIM_CASES refusal`)
  }
  const blank = await runCliInProcess(['--version'], { BSIM_CASES: '   ' })
  assert.equal(blank.status, 0)
})
