import fs from 'node:fs'
import path from 'node:path'
import { optionalText, validateFlags, type CliCommand } from '../args.ts'
import { hasBlockRow, removeRows } from '../profile-patch.ts'
import { errorCodeOf } from '../../../src/lib/value.ts'
import {
  DEFAULT_PROFILE,
  isGlobalHome,
  profileDir,
  readProfilePatch,
  removeSetup,
  resolveHome,
  setupPath,
  writeProfilePatch,
} from '../env.ts'

/** The exact blocks 0.3.x `bsim setup` wrote for a dedicated profile. */
function legacyRows(home: string): Map<string, string> {
  return new Map([
    ['workspace-controller', `- id: workspace-controller
  name: '@deepseek-ai/dsh-api-workspace-controller'
  config:
    documentsDirectory: ${JSON.stringify(path.join(home, 'workspace-documents'))}`],
    ['agent-preset-registry', `- id: agent-preset-registry
  name: '@deepseek-ai/dsh-agent-preset-registry'
  config:
    default: lead`],
    ['locale', `- id: locale
  name: '@deepseek-ai/dsh-client-locale'
  config:
    preference: zh`],
    ['ui-trajectory', `- id: ui-trajectory
  disabled: true`],
  ])
}

function list(values: readonly string[]): string {
  return values.length > 0 ? values.join(', ') : '(none)'
}

/** CLI command for `bsim uninstall --home <dir> [--profile <name>] [--legacy-rows] [--allow-global] [--json]`. */
export const uninstall = {
  usage: 'bsim uninstall --home <dir> [--profile <name>] [--legacy-rows] [--allow-global] [--json]',
  destructive: true,
  positionalMax: 0,
  flags: {
    home: { type: 'string' },
    profile: { type: 'string' },
    'legacy-rows': { type: 'boolean' },
    'allow-global': { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ flags }) {
    validateFlags(flags, uninstall.flags)
    // The target home is explicit: a fallback to the ambient home would delete a
    // record the caller never named.
    if (typeof flags.home !== 'string' || flags.home.trim() === '') {
      throw new Error('missing --home <dir>; the target home must be explicit')
    }
    const home = resolveHome(flags)
    if (isGlobalHome(home) && flags['allow-global'] !== true) {
      throw new Error('refusing to change the global DSH home; pass --allow-global only if this home is the intended target')
    }
    const profile = optionalText(flags, 'profile', DEFAULT_PROFILE)
    profileDir(home, profile)
    if (fs.existsSync(home) && !fs.statSync(home).isDirectory()) {
      throw new Error(`home ${home} is not a directory`)
    }

    const legacy = flags['legacy-rows'] === true
    let rowsRemoved: string[] = []
    let rowsKept: string[] = []
    let patch: string | null = null
    let pendingPatch: { readonly file: string; readonly text: string } | null = null
    if (legacy) {
      const current = readProfilePatch(home, profile)
      patch = current.file
      const canonical = legacyRows(home)
      if (current.text.trim() !== '') {
        const outcome = removeRows(current.text, (id, block) => canonical.get(id) === block)
        rowsRemoved = outcome.removed
        rowsKept = [...canonical.keys()].filter(id => !outcome.removed.includes(id) && hasBlockRow(outcome.text, id))
        if (rowsRemoved.length > 0) pendingPatch = { file: current.file, text: outcome.text }
      }
    }

    // The setup record is the failure-prone half (a corrupt registry, or a
    // read-only bizsim directory). Remove it before touching the user-owned
    // profile patch, so a refusal leaves the patch byte-identical (BUG-906).
    let setupBefore: Buffer | null = null
    try {
      setupBefore = fs.readFileSync(setupPath(home))
    } catch (error) {
      if (errorCodeOf(error) !== 'ENOENT') throw error
    }
    const setupRecord = removeSetup(home, profile).removed.length > 0 ? 'removed' : 'absent'
    if (pendingPatch !== null) {
      try {
        writeProfilePatch(pendingPatch.file, pendingPatch.text)
      } catch (error) {
        // The record is already gone: put it back so a failed patch write is
        // not a partial uninstall either.
        if (setupBefore !== null) {
          fs.mkdirSync(path.dirname(setupPath(home)), { recursive: true, mode: 0o700 })
          fs.writeFileSync(setupPath(home), setupBefore, { mode: 0o600 })
        }
        throw error
      }
    }
    const pluginRemoveCommand = `dsh plugin --profile ${profile} remove dsh-bizsim-pack`
    const payload = {
      home,
      profile,
      legacyRows: legacy,
      ...(legacy ? { patch, rowsRemoved, rowsKept } : {}),
      setupRecord,
      pluginRemoveCommand,
    }

    if (flags.json === true) {
      process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`)
      return 0
    }
    process.stdout.write([
      `uninstall: ${home}`,
      `profile: ${profile}`,
      ...(legacy
        ? [
          `legacy rows removed: ${list(rowsRemoved)}`,
          `legacy rows kept (edited or user-owned): ${list(rowsKept)}`,
        ]
        : ['profile patch: untouched (pass --legacy-rows to remove the four 0.3.x rows)']),
      `setup record: ${setupRecord}`,
      '',
      pluginRemoveCommand,
      'runs, sessions, workspace files, and the profile patch were not touched.',
      '',
    ].join('\n'))
    return 0
  },
} satisfies CliCommand
