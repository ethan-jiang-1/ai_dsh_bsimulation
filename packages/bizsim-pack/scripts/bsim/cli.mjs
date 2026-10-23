#!/usr/bin/env node
import { parse } from './args.mjs';
import { brief } from './commands/brief.mjs';
import { calc } from './commands/calc.mjs';
import { check } from './commands/check.mjs';
import { advance, init, publish, status } from './commands/lifecycle.mjs';
import { decide, block, feedback, session, trace } from './commands/ledger.mjs';
import { research } from './commands/research.mjs';
import { digest, index, list } from './commands/runs.mjs';
import { rerun } from './commands/rerun.mjs';

const COMMANDS = { init, status, digest, list, index, calc, check, brief, advance, decide, block, rerun, research, session, feedback, trace, publish };

const HELP = `bsim — BizSim run CLI

Usage:
${Object.values(COMMANDS).map((command) => `  ${command.usage}`).join('\n')}

The CLI is the only writer of state.json. Checkers are read-only.
`;

function main() {
  const { positional, flags } = parse(process.argv.slice(2));
  const name = positional[0];
  if (!name || name === 'help' || flags.help) {
    process.stdout.write(HELP);
    return 0;
  }
  const command = COMMANDS[name];
  if (!command) throw new Error(`unknown command: ${name}`);
  return command.run({ positional, flags });
}

try {
  process.exitCode = main();
} catch (error) {
  process.stderr.write(`bsim: ${error.message}\n`);
  process.exitCode = 2;
}
