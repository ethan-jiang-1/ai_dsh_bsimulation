import { requireDir } from '../args.mjs';
import { GATES, runGate } from '../../../src/lib/check.mjs';

export const check = {
  usage: `bsim check <runDir> --gate <${GATES.join('|')}>`,
  run({ positional, flags }) {
    const runDir = requireDir(positional[1]);
    const gate = flags.gate ?? 'structure';
    const result = runGate(runDir, gate);
    if (result.ok) {
      process.stdout.write(`PASS ${gate}\n`);
      return 0;
    }
    process.stdout.write(`FAIL ${gate}\n`);
    for (const error of result.errors) process.stdout.write(`  - ${error}\n`);
    return 1;
  },
};
