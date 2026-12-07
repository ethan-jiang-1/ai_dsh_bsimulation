import path from 'node:path'
import { packRoot } from '../../src/lib/paths.mjs'
import { assertPositionalLimit, parseCommand } from './args.mjs'
import { brief } from './commands/brief.mjs'
import { calc } from './commands/calc.mjs'
import { check } from './commands/check.mjs'
import { advance, init, publish, status } from './commands/lifecycle.mjs'
import { decide, block, feedback, session, trace } from './commands/ledger.mjs'
import { research } from './commands/research.mjs'
import { digest, index, list } from './commands/runs.mjs'
import { clean } from './commands/clean.mjs'
import { uninstall } from './commands/uninstall.mjs'
import { doctor } from './commands/doctor.mjs'
import { setup } from './commands/setup.mjs'
import { rerun } from './commands/rerun.mjs'
import { acceptPack } from './commands/compat.mjs'
import { exportCaseCommand, importCaseCommand } from './commands/export.mjs'
import { archive, purge, restore } from './commands/archive.mjs'
import { migrateCase } from './commands/migrate.mjs'
import { adopt } from './commands/adopt.mjs'
import { start } from './commands/start.mjs'
import { pack } from './commands/pack.mjs'
import { ingest } from './commands/ingest.mjs'

/**
 * Declaration for one CLI flag schema entry read by `parseCommand`.
 */
export interface CliFlagSpec {
  readonly type: string
  readonly role?: string
  readonly missingMessage?: string
  readonly message?: string
  readonly allowNumber?: boolean
}

/**
 * Declaration for one `bsim` CLI command or nested subcommand.
 */
export interface CliCommand {
  readonly usage: string
  readonly destructive?: boolean
  readonly positionalMax?: number
  readonly flags?: Readonly<Record<string, CliFlagSpec>>
  readonly subcommands?: Readonly<Record<string, CliCommand>>
  readonly run?: (args: {
    positional: string[]
    flags: Record<string, string | boolean | undefined>
  }) => number | Promise<number>
}

export const COMMANDS: Readonly<Record<string, CliCommand>> = {
  init,
  ingest,
  setup,
  doctor,
  clean,
  uninstall,
  status,
  digest,
  list,
  index,
  calc,
  check,
  brief,
  pack,
  advance,
  decide,
  block,
  rerun,
  research,
  session,
  feedback,
  trace,
  publish,
  'accept-pack': acceptPack,
  'migrate-case': migrateCase,
  export: exportCaseCommand,
  import: importCaseCommand,
  archive,
  restore,
  purge,
  adopt,
  start,
}

const HELP = `bsim — BizSim run CLI

Usage:
${Object.values(COMMANDS).map(command => `  ${command.usage}`).join('\n')}

The CLI is the only writer of state.json; failing checks append to logs/checks.md under the run lock.
`

function ownCommand(table: Readonly<Record<string, CliCommand>>, key: string | undefined): CliCommand | undefined {
  if (!key || !Object.hasOwn(table, key)) return undefined
  return table[key]
}

function isHelpRequest(raw: readonly string[]): boolean {
  if (raw.length === 0 || raw[0] === 'help' || raw[0] === '--help') return true
  const command = ownCommand(COMMANDS, raw[0])
  let startIndex = 1
  let schema = command?.flags
  if (command?.subcommands) {
    if (raw[1] === '--help' || raw[1] === 'help') return true
    const subCommand = ownCommand(command.subcommands, raw[1])
    if (!subCommand) return false
    schema = subCommand.flags
    startIndex = 2
  }
  for (let i = startIndex; i < raw.length; i += 1) {
    const arg = raw[i]
    if (!arg) continue
    if (arg === '--help') return true
    const key = arg.slice(2)
    if (!arg.startsWith('--') || !schema || !Object.hasOwn(schema, key)) continue
    const spec = schema[key]
    if (spec && spec.type !== 'boolean' && spec.type !== 'removed' && raw[i + 1] !== undefined) {
      i += 1
    }
  }
  return false
}

async function invokeParsedCommand(
  label: string,
  head: string,
  rawArgs: readonly string[],
  target: CliCommand,
): Promise<number> {
  const { positional, flags } = parseCommand(rawArgs, target.flags)
  assertPositionalLimit(label, [head, ...positional], target.positionalMax ?? 0)
  if (!target.run) throw new Error(`missing handler for ${label}`)
  const code = await target.run({ positional: [head, ...positional], flags })
  return typeof code === 'number' ? code : 0
}

/**
 * Execute one `bsim` CLI invocation and return its process exit code.
 * @param raw - Command-line arguments excluding `node` and the entrypoint path.
 * @returns Exit code (`0` on success, non-zero on failure).
 */
export async function main(raw: readonly string[] = process.argv.slice(2)): Promise<number> {
  if (raw[0] === '--which') {
    // Report the stable pack CLI wrapper regardless of whether lib/bsim-cli.js or cli-main.ts ran.
    process.stdout.write(`bsim: branch=DIRECT cli=${path.join(packRoot(), 'scripts/bsim/cli.mjs')}\n`)
    return 0
  }
  if (isHelpRequest(raw)) {
    process.stdout.write(HELP)
    return 0
  }
  const name = raw[0] ?? ''
  const command = ownCommand(COMMANDS, name)
  if (!command) throw new Error(`unknown command: ${name}`)
  if (command.subcommands) {
    const sub = raw[1]
    const subCommand = ownCommand(command.subcommands, sub)
    if (!sub || !subCommand) {
      throw new Error(`unknown ${name} subcommand: ${sub ?? '(none)'}; expected ${Object.keys(command.subcommands).join('|')}`)
    }
    return invokeParsedCommand(`${name} ${sub}`, sub, raw.slice(2), subCommand)
  }
  return invokeParsedCommand(name, name, raw.slice(1), command)
}
