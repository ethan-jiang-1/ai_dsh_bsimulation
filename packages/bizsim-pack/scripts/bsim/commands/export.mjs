import path from 'node:path';
import { allowFlags, requireDir } from '../args.mjs';
import { exportCase, importCase } from '../../../src/lib/case-export.mjs';

export const exportCaseCommand = {
  usage: 'bsim export <runDir> [--out <file>] [--no-history] [--force] [--json]',
  run({ positional, flags }) {
    allowFlags(flags, ['out', 'no-history', 'force', 'json']);
    const runDir = requireDir(positional[1]);
    const out = flags.out === undefined ? null : String(flags.out);
    const result = exportCase(runDir, {
      out,
      noHistory: flags['no-history'] === true,
      force: flags.force === true,
    });
    if (flags.json === true) {
      process.stdout.write(`${JSON.stringify({ out: result.out, files: result.manifest.files.length, case: result.manifest.case, pack: result.manifest.pack }, null, 2)}\n`);
    } else {
      process.stdout.write(`exported ${result.manifest.files.length} file(s) to ${result.out}\n`);
    }
    return 0;
  },
};

export const importCaseCommand = {
  usage: 'bsim import <archive.tar> <newRunDir> [--json]',
  run({ positional, flags }) {
    allowFlags(flags, ['json']);
    if (!positional[1] || !positional[2]) throw new Error('usage: bsim import <archive.tar> <newRunDir>');
    const result = importCase(path.resolve(positional[1]), path.resolve(positional[2]));
    if (flags.json === true) {
      process.stdout.write(`${JSON.stringify({ target: result.target, case: result.manifest.case, pack: result.manifest.pack }, null, 2)}\n`);
    } else {
      process.stdout.write(`imported ${result.manifest.case.run_id} to ${result.target}\n`);
    }
    return 0;
  },
};
