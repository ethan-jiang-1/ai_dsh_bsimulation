import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, requireDir } from '../args.mjs';
import { renderDecisionPack } from '../../../src/lib/pack.mjs';

export const pack = {
  usage: 'bsim pack <runDir> [--out <file>] [--json]',
  run({ positional, flags }) {
    allowFlags(flags, ['out', 'json']);
    const runDir = requireDir(positional[1]);
    const result = renderDecisionPack(runDir);
    if (flags.json) {
      process.stdout.write(`${JSON.stringify({ degraded: result.degraded, errors: result.errors }, null, 2)}\n`);
      return 0;
    }
    if (flags.out) {
      if (typeof flags.out !== 'string') throw new Error('missing --out <file>');
      const file = path.resolve(flags.out);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, result.markdown, 'utf8');
      process.stdout.write(`${file}\n`);
      return 0;
    }
    process.stdout.write(result.markdown);
    return 0;
  },
};
