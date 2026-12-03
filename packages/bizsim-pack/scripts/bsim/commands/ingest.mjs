import path from 'node:path';
import { requireText, validateFlags } from '../args.mjs';
import { ingestToInbox } from '../../../src/lib/ingest.mjs';

export const ingest = {
  usage: 'bsim ingest <source> --workspace <dir> [--json]',
  positionalMax: 1,
  flags: {
    workspace: { type: 'string', role: 'workspace', missingMessage: 'missing --workspace <project dir>' },
    json: { type: 'boolean' },
  },
  run({ positional, flags }) {
    validateFlags(flags, ingest.flags);
    const sourcePath = positional[1];
    if (typeof sourcePath !== 'string' || sourcePath.trim() === '') {
      throw new Error('missing <source> file or directory path');
    }
    const workspaceInput = requireText(flags, 'workspace', ingest.flags.workspace.missingMessage);
    const home = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim();
    let result;
    try {
      result = ingestToInbox({
        workspace: path.resolve(workspaceInput),
        sourcePath,
        home: home === '' ? undefined : path.resolve(home),
      });
    } catch (error) {
      const code = typeof error?.code === 'string' ? error.code : null;
      if (code) {
        throw Object.assign(new Error(`[${code}] ${error.message}`), { code });
      }
      throw error;
    }
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      return 0;
    }
    const { converted, scannedPdf, skipped } = result.summary;
    process.stdout.write(
      `staged ${result.inboxRel} (converted=${converted}, scanned_pdf=${scannedPdf}, skipped=${skipped}; manifest=${result.manifestRel})\n`,
    );
    return 0;
  },
};
