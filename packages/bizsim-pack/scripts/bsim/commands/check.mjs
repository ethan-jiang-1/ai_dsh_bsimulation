import { allowFlags, requireDir } from '../args.mjs';
import { GATES, runGate } from '../../../src/lib/check.mjs';

export const check = {
  usage: `bsim check <runDir> --gate <${GATES.join('|')}>`,
  run({ positional, flags }) {
    allowFlags(flags, ['gate']);
    const runDir = requireDir(positional[1]);
    const gate = flags.gate;
    if (typeof gate !== 'string' || gate === '') {
      throw new Error(`missing --gate; one of ${GATES.join(', ')}`);
    }
    const result = runGate(runDir, gate);
    if (result.ok) {
      process.stdout.write(result.note ? `PASS ${gate} (${result.note})\n` : `PASS ${gate}\n`);
      return 0;
    }
    process.stdout.write(`FAIL ${gate}\n`);
    for (const error of result.errors) process.stdout.write(`  - ${error}\n`);
    return 1;
  },
};
