#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { parse } from './args.mjs';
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

const COMMANDS = { init, setup, doctor, clean, uninstall, status, digest, list, index, calc, check, brief, pack, advance, decide, block, rerun, research, session, feedback, trace, publish, 'accept-pack': acceptPack, 'migrate-case': migrateCase, export: exportCaseCommand, import: importCaseCommand, archive, restore, purge, adopt, start };

const HELP = `bsim — BizSim run CLI

Usage:
${Object.values(COMMANDS).map((command) => `  ${command.usage}`).join('\n')}

The CLI is the only writer of state.json. Checkers are read-only.
`;

async function main() {
  const raw = process.argv.slice(2);
  if (raw[0] === '--which') {
    // Called without a run-local resolver: name this file and stop.
    process.stdout.write(`bsim: branch=DIRECT cli=${fileURLToPath(import.meta.url)}\n`);
    return 0;
  }
  const { positional, flags } = parse(raw);
  const name = positional[0];
  if (!name || name === 'help' || flags.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const command = COMMANDS[name];
  if (!command) throw new Error(`unknown command: ${name}`);
  return await command.run({ positional, flags });
}

main().then((code) => {
  process.exitCode = code;
}).catch((error) => {
  process.stderr.write(`bsim: ${error.message}\n`);
  process.exitCode = 2;
});
