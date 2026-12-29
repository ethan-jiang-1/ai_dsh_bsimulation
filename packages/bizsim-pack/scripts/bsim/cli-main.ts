import path from 'node:path'
import { packRoot } from '../../src/lib/paths.ts'
import { asText } from '../../src/lib/value.ts'
import { readJson } from './env.ts'
import { assertNoLegacyCasesEnv } from './workspace.ts'
import { assertPositionalLimit, parseCommand, type CliCommand, type CliFlagSpec } from './args.ts'
import { basis } from './commands/basis.ts'
import { brief } from './commands/brief.ts'
import { calc } from './commands/calc.ts'
import { check } from './commands/check.ts'
import { diff } from './commands/diff.ts'
import { advance, init, publish, status } from './commands/lifecycle.ts'
import { decide, block, feedback, journal, session, trace } from './commands/ledger.ts'
import { research } from './commands/research.ts'
import { digest, index, list } from './commands/runs.ts'
import { clean } from './commands/clean.ts'
import { uninstall } from './commands/uninstall.ts'
import { doctor } from './commands/doctor.ts'
import { setup } from './commands/setup.ts'
import { rerun } from './commands/rerun.ts'
import { acceptPack } from './commands/compat.ts'
import { exportCaseCommand, importCaseCommand } from './commands/export.ts'
import { archive, purge, restore } from './commands/archive.ts'
import { migrateCase } from './commands/migrate.ts'
import { adopt } from './commands/adopt.ts'
import { start } from './commands/start.ts'
import { pack } from './commands/pack.ts'
import { panel } from './commands/panel.ts'
import { ingest } from './commands/ingest.ts'
import { method, methods } from './commands/method.ts'
import { scaffold } from './commands/scaffold.ts'

export type { CliCommand, CliFlagSpec }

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
  method,
  methods,
  basis,
  check,
  diff,
  brief,
  pack,
  panel,
  scaffold,
  advance,
  decide,
  block,
  rerun,
  research,
  session,
  feedback,
  journal,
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

  bsim --version | -v                   print the pack version this CLI ships
  bsim --which                          print the pack root and dispatch branch

The CLI is the only writer of state.json; failing checks append to logs/checks.md under the run lock.
`

function ownCommand(table: Readonly<Record<string, CliCommand>>, key: string | undefined): CliCommand | undefined {
  if (!key || !Object.hasOwn(table, key)) return undefined
  return table[key]
}

function commandHelpText(name: string, command: CliCommand): string {
  const lines = [`bsim ${name}`, '', 'Usage:', `  ${command.usage}`]
  if (command.subcommands) {
    lines.push('', 'Subcommands:')
    for (const sub of Object.values(command.subcommands)) {
      lines.push(`  ${sub.usage}`)
    }
  }
  return `${lines.join('\n')}\n`
}

function resolveHelpText(raw: readonly string[]): string | null {
  if (raw.length === 0 || raw[0] === 'help' || raw[0] === '--help' || raw[0] === '-h') return HELP
  const command = ownCommand(COMMANDS, raw[0])
  if (!command) return null
  const name = raw[0] ?? ''
  let startIndex = 1
  let schema = command.flags
  if (command.subcommands) {
    if (raw[1] === '--help' || raw[1] === '-h' || raw[1] === 'help') return commandHelpText(name, command)
    const subCommand = ownCommand(command.subcommands, raw[1])
    if (!subCommand) return null
    schema = subCommand.flags
    startIndex = 2
  }
  for (let i = startIndex; i < raw.length; i += 1) {
    const arg = raw[i]
    if (!arg) continue
    if (arg === '--') return null
    if (arg === '--help' || arg === '-h') return commandHelpText(name, command)
    if (!arg.startsWith('--')) continue
    const rawFlag = arg.slice(2)
    const eqIdx = rawFlag.indexOf('=')
    const key = eqIdx >= 0 ? rawFlag.slice(0, eqIdx) : rawFlag
    if (!schema || !Object.hasOwn(schema, key)) return null
    const spec = schema[key]
    if (eqIdx >= 0) continue
    const next = raw[i + 1]
    const nextRawKey = next !== undefined && next.startsWith('--') ? next.slice(2) : ''
    const nextEq = nextRawKey.indexOf('=')
    const nextKey = nextEq >= 0 ? nextRawKey.slice(0, nextEq) : nextRawKey
    const knownNext = next !== undefined && next.startsWith('--') && Object.hasOwn(schema, nextKey)
    const takesValue = next !== undefined && (!next.startsWith('--') || (spec?.allowFlagLike === true && !knownNext))
    if (spec && spec.type !== 'boolean' && spec.type !== 'removed') {
      if (takesValue) {
        i += 1
      } else if (next !== undefined && next !== '--help' && next !== '-h') {
        return null
      }
    }
  }
  return null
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
  if (raw[0] === '--version' || raw[0] === '-v') {
    // A bug report must be able to name the build it ran, and `doctor` already
    // reports the installed identity; this is the same fact without a profile.
    const manifest = readJson(path.join(packRoot(), 'package.json'))
    process.stdout.write(`bsim ${asText(manifest.version, 'unknown')} (${asText(manifest.name, 'dsh-bizsim-pack')})\n`)
    return 0
  }
  const helpText = resolveHelpText(raw)
  if (helpText !== null) {
    process.stdout.write(helpText)
    return 0
  }
  const name = raw[0] ?? ''
  const command = ownCommand(COMMANDS, name)
  if (!command) throw new Error(`unknown command: ${name}`)
  // Single CLI dispatch guard: every command except `doctor` (which reports
  // `BSIM_CASES` as a structured diagnostic row) refuses the removed env var.
  if (name !== 'doctor') assertNoLegacyCasesEnv()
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
