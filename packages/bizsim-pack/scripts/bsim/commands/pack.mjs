import fs from 'node:fs';
import path from 'node:path';
import { optionalText, requireDir, validateFlags } from '../args.mjs';
import { renderDecisionPack } from '../../../src/lib/pack.mjs';
import { assertOutputOutsideCase } from '../../../src/lib/paths.mjs';

export const pack = {
  usage: 'bsim pack <runDir> [--out <file>] [--json]',
  positionalMax: 1,
  flags: {
    out: { type: 'string', role: 'outFile', missingMessage: 'missing --out <file>' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, pack.flags);
    const runDir = requireDir(positional[1]);
    const result = renderDecisionPack(runDir);
    if (flags.json) {
      process.stdout.write(`${JSON.stringify({ degraded: result.degraded, errors: result.errors }, null, 2)}\n`);
      return 0;
    }
    const out = optionalText(flags, 'out', null);
    if (out) {
      // The case is input, not output: a target inside it would overwrite state.
      const file = assertOutputOutsideCase(runDir, out, { label: 'pack target' });
      let stat = null;
      try {
        // bizsim-lint-allow no-raw-case-fs: external output file lstat before Change 2/3 withExternalCaseOutput
        stat = fs.lstatSync(file);
      } catch {
        stat = null;
      }
      if (stat?.isSymbolicLink()) throw new Error(`pack target is a symlink: ${file}`);
      // bizsim-lint-allow no-raw-case-fs: external output parent dir before Change 2/3 withExternalCaseOutput
      fs.mkdirSync(path.dirname(file), { recursive: true });
      // bizsim-lint-allow no-raw-case-fs: external output file write before Change 2/3 withExternalCaseOutput
      fs.writeFileSync(file, result.markdown, 'utf8');
      process.stdout.write(`${file}\n`);
      return 0;
    }
    process.stdout.write(result.markdown);
    return 0;
  },
};
