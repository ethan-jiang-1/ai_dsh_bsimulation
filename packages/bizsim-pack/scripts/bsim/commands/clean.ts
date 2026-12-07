import fs from 'node:fs'
import { optionalText, validateFlags, type CliCommand } from '../args.ts'
import {
  isGlobalHome,
  profileDir,
  removeSetup,
  resolveHome,
  setupPath,
} from '../env.ts'

/** CLI command for `bsim clean --home <dir> [--profile <name>] --yes [--allow-global] [--json]`. */
export const clean = {
  usage: 'bsim clean --home <dir> [--profile <name>] --yes [--allow-global] [--json]',
  destructive: true,
  positionalMax: 0,
  flags: {
    home: { type: 'string' },
    profile: { type: 'string' },
    yes: { type: 'boolean' },
    'allow-global': { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ flags }) {
    validateFlags(flags, clean.flags)
    if (flags.yes !== true) {
      throw new Error('refusing to delete deployment metadata without --yes; rerun: bsim clean --home <dir> --yes')
    }
    // The target home is explicit: a fallback to the ambient home would delete a
    // record the caller never named.
    if (typeof flags.home !== 'string' || flags.home.trim() === '') {
      throw new Error('missing --home <dir>; the target home must be explicit')
    }
    const home = resolveHome(flags)
    if (isGlobalHome(home) && flags['allow-global'] !== true) {
      throw new Error('refusing to clean the global DSH home; pass --allow-global only if this home is the intended target')
    }
    const profile = optionalText(flags, 'profile', undefined)
    if (profile !== undefined) profileDir(home, profile)
    if (!fs.existsSync(home) || !fs.statSync(home).isDirectory()) {
      throw new Error(`home ${home} is not a directory`)
    }
    const file = setupPath(home)
    const result = removeSetup(home, profile)
    if (result.removed.length === 0) {
      const detail = profile
        ? `no setup record for profile ${profile} at ${file}`
        : `no setup record at ${file}`
      if (flags.json === true) {
        process.stdout.write(`${JSON.stringify({ home, profile: profile ?? null, removed: [], file, detail }, null, 2)}\n`)
      } else {
        process.stdout.write(`${detail}\n`)
      }
      return 0
    }
    const detail = profile ? `profile ${profile}` : 'all profiles'
    if (flags.json === true) {
      process.stdout.write(`${JSON.stringify({ home, profile: profile ?? null, removed: result.removed, file, detail }, null, 2)}\n`)
    } else {
      process.stdout.write(`removed deployment metadata (${detail}): ${file}\n`)
      process.stdout.write('cases, sessions, profiles, and workspace documents were not touched.\n')
    }
    return 0
  },
} satisfies CliCommand
