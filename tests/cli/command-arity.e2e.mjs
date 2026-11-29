import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMANDS, main as cliMain } from '../../packages/bizsim-pack/scripts/bsim/cli.mjs';
import { bsim } from '../helpers/run.mjs';

/**
 * A command acts on the target it was given. A positional it does not take is
 * an error, never a silently dropped path that lets the command fall back to an
 * ambient target (a home, a workspace).
 */
test('every command refuses a positional it does not take', async () => {
  // Exercise every registered command in-process through the real CLI `main()`,
  // plus thin real-subprocess smoke checks for the direct-entry exit-code path.
  for (const [name, command] of Object.entries(COMMANDS)) {
    const max = command.positionalMax ?? 0;
    const extra = Array.from({ length: max + 1 }, (_, index) => `extra-${index}`);
    await assert.rejects(
      () => cliMain([name, ...extra]),
      /unexpected argument|unknown .*subcommand/,
      `${name} accepted ${max + 1} positional arguments`,
    );
  }
  for (const argv of [['doctor', 'extra-0'], ['status', 'extra-0', 'extra-1'], ['research', 'extra-0']]) {
    const result = bsim(argv);
    assert.equal(result.status, 2, `${argv.join(' ')} must exit 2 via direct entry`);
    assert.match(result.stderr, /unexpected argument|unknown .*subcommand/);
  }
});

test('every command declares the arity its usage line shows', () => {
  for (const [name, command] of Object.entries(COMMANDS)) {
    if (command.subcommands) continue;
    const usage = String(command.usage).replace(/`/g, '');
    const afterName = usage.slice(usage.indexOf(`bsim ${name}`) + `bsim ${name}`.length).trim();
    const tokens = afterName.split(/\s+/).filter(Boolean);
    // A `<place>` directly after a `--flag` is that flag's value, not a
    // positional; everything else in angle brackets is one.
    const positional = tokens.filter((token, index) => {
      const clean = token.replace(/[[\]]/g, '');
      if (!clean.startsWith('<')) return false;
      const previous = index === 0 ? '' : tokens[index - 1].replace(/[[\]]/g, '');
      return !previous.startsWith('--');
    });
    assert.equal(command.positionalMax ?? 0, positional.length, `${name} usage declares ${positional.length} positional argument(s)`);
  }
});
