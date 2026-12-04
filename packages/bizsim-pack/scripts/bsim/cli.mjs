#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertPositionalLimit, parseCommand } from './args.mjs';
import { brief } from './commands/brief.mjs';
import { calc } from './commands/calc.mjs';
import { check } from './commands/check.mjs';
import { advance, init, publish, status } from './commands/lifecycle.mjs';
import { decide, block, feedback, session, trace } from './commands/ledger.mjs';
import { research } from './commands/research.mjs';
import { digest, index, list } from './commands/runs.mjs';
import { clean } from './commands/clean.mjs';
import { uninstall } from './commands/uninstall.mjs';
import { doctor } from './commands/doctor.mjs';
import { setup } from './commands/setup.mjs';
import { rerun } from './commands/rerun.mjs';
import { acceptPack } from './commands/compat.mjs';
import { exportCaseCommand, importCaseCommand } from './commands/export.mjs';
import { archive, purge, restore } from './commands/archive.mjs';
import { migrateCase } from './commands/migrate.mjs';
import { adopt } from './commands/adopt.mjs';
import { start } from './commands/start.mjs';
import { pack } from './commands/pack.mjs';
import { ingest } from './commands/ingest.mjs';

export const COMMANDS = { init, ingest, setup, doctor, clean, uninstall, status, digest, list, index, calc, check, brief, pack, advance, decide, block, rerun, research, session, feedback, trace, publish, 'accept-pack': acceptPack, 'migrate-case': migrateCase, export: exportCaseCommand, import: importCaseCommand, archive, restore, purge, adopt, start };

const HELP = `bsim — BizSim run CLI

Usage:
${Object.values(COMMANDS).map((command) => `  ${command.usage}`).join('\n')}

The CLI is the only writer of state.json; failing checks append to logs/checks.md under the run lock.
`;

function isHelpRequest(raw) {
  if (raw.length === 0 || raw[0] === 'help' || raw[0] === '--help') return true;
  const command = Object.hasOwn(COMMANDS, raw[0]) ? COMMANDS[raw[0]] : undefined;
  let start = 1;
  let schema = command?.flags;
  if (command?.subcommands) {
    if (raw[1] === '--help' || raw[1] === 'help') return true;
    const subCommand = raw[1] && Object.hasOwn(command.subcommands, raw[1]) ? command.subcommands[raw[1]] : undefined;
    if (!subCommand) return false;
    schema = subCommand.flags;
    start = 2;
  }
  for (let i = start; i < raw.length; i += 1) {
    const arg = raw[i];
    if (arg === '--help') return true;
    if (!arg.startsWith('--') || !schema || !Object.hasOwn(schema, arg.slice(2))) continue;
    const spec = schema[arg.slice(2)];
    if (spec.type !== 'boolean' && spec.type !== 'removed' && raw[i + 1] !== undefined) {
      i += 1;
    }
  }
  return false;
}

export async function main(raw = process.argv.slice(2)) {
  if (raw[0] === '--which') {
    // Called without a run-local resolver: name this file and stop.
    process.stdout.write(`bsim: branch=DIRECT cli=${fileURLToPath(import.meta.url)}\n`);
    return 0;
  }
  if (isHelpRequest(raw)) {
    process.stdout.write(HELP);
    return 0;
  }
  const name = raw[0];
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!command) throw new Error(`unknown command: ${name}`);
  if (command.subcommands) {
    const sub = raw[1];
    if (!sub || !Object.hasOwn(command.subcommands, sub)) {
      throw new Error(`unknown ${name} subcommand: ${sub ?? '(none)'}; expected ${Object.keys(command.subcommands).join('|')}`);
    }
    const subCommand = command.subcommands[sub];
    const { positional, flags } = parseCommand(raw.slice(2), subCommand.flags);
    assertPositionalLimit(`${name} ${sub}`, [sub, ...positional], subCommand.positionalMax ?? 0);
    return await subCommand.run({ positional: [sub, ...positional], flags });
  }
  const { positional, flags } = parseCommand(raw.slice(1), command.flags);
  assertPositionalLimit(name, [name, ...positional], command.positionalMax ?? 0);
  return await command.run({ positional: [name, ...positional], flags });
}

function isDirectEntry() {
  if (!process.argv[1]) return false;
  const self = fileURLToPath(import.meta.url);
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(self);
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(self);
  }
}

if (isDirectEntry()) {
  main().then((code) => {
    process.exitCode = code;
  }).catch((error) => {
    process.stderr.write(`bsim: ${error.message}\n`);
    process.exitCode = 2;
  });
}
