import { optionalText, requireDir, requireText, validateFlags, type CliCommand } from '../args.ts'
import { archiveCase, purgeCase, restoreCase } from '../../../src/lib/case-archive.ts'

/** CLI command for `bsim archive <runDir> --yes [--json]`. */
export const archive = {
  usage: 'bsim archive <runDir> --yes [--json]',
  destructive: true,
  positionalMax: 1,
  flags: {
    yes: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, archive.flags)
    const runDir = requireDir(positional[1])
    const result = archiveCase(runDir, { yes: flags.yes === true })
    if (flags.json === true) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    else process.stdout.write(`archived ${result.runId} -> ${result.to}\n`)
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim restore <archivedRunDir> [--to <runDir>] [--json]`. */
export const restore = {
  usage: 'bsim restore <archivedRunDir> [--to <runDir>] [--json]',
  destructive: true,
  positionalMax: 1,
  flags: {
    to: { type: 'string' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, restore.flags)
    const runDir = requireDir(positional[1])
    const result = restoreCase(runDir, { to: optionalText(flags, 'to', null) })
    if (flags.json === true) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    else process.stdout.write(`restored ${result.runId} -> ${result.to}\n`)
    return 0
  },
} satisfies CliCommand

/** CLI command for `bsim purge <archivedRunDir> --id <run_id> --yes [--json]`. */
export const purge = {
  usage: 'bsim purge <archivedRunDir> --id <run_id> --yes [--json]',
  destructive: true,
  positionalMax: 1,
  flags: {
    id: { type: 'string', missingMessage: 'missing --id <run_id>' },
    yes: { type: 'boolean' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, purge.flags)
    const runDir = requireDir(positional[1])
    const id = requireText(flags, 'id', purge.flags.id.missingMessage)
    const result = purgeCase(runDir, { id, yes: flags.yes === true })
    if (flags.json === true) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
    else process.stdout.write(`purged ${result.runId} (${result.purged})\n`)
    return 0
  },
} satisfies CliCommand
