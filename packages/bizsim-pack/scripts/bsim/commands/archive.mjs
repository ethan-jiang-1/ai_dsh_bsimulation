import { allowFlags, requireDir } from '../args.mjs';
import { archiveCase, purgeCase, restoreCase } from '../../../src/lib/case-archive.mjs';

export const archive = {
  usage: 'bsim archive <runDir> --yes [--json]',
  run({ positional, flags }) {
    allowFlags(flags, ['yes', 'json']);
    const runDir = requireDir(positional[1]);
    const result = archiveCase(runDir, { yes: flags.yes === true });
    if (flags.json === true) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    else process.stdout.write(`archived ${result.runId} -> ${result.to}\n`);
    return 0;
  },
};

export const restore = {
  usage: 'bsim restore <archivedRunDir> [--to <runDir>] [--json]',
  run({ positional, flags }) {
    allowFlags(flags, ['to', 'json']);
    const runDir = requireDir(positional[1]);
    const result = restoreCase(runDir, { to: flags.to === undefined ? null : String(flags.to) });
    if (flags.json === true) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    else process.stdout.write(`restored ${result.runId} -> ${result.to}\n`);
    return 0;
  },
};

export const purge = {
  usage: 'bsim purge <archivedRunDir> --id <run_id> --yes [--json]',
  run({ positional, flags }) {
    allowFlags(flags, ['id', 'yes', 'json']);
    const runDir = requireDir(positional[1]);
    if (typeof flags.id !== 'string' || flags.id.trim() === '') throw new Error('missing --id <run_id>');
    const result = purgeCase(runDir, { id: flags.id, yes: flags.yes === true });
    if (flags.json === true) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    else process.stdout.write(`purged ${result.runId} (${result.purged})\n`);
    return 0;
  },
};
