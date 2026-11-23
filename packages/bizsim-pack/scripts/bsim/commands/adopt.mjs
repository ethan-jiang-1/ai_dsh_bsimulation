import fs from 'node:fs';
import path from 'node:path';
import { optionalText, validateFlags } from '../args.mjs';
import { assertWorkspace, runSetDir } from '../workspace.mjs';
import { assertCaseSlug, ensureRunsDir } from '../../../src/lib/case-create.mjs';
import { copyCaseInto } from '../../../src/lib/case-adopt.mjs';
import { packRoot } from '../../../src/lib/paths.mjs';
import { caseFiles } from '../../../src/lib/read.mjs';
import { isDirectoryPath } from '../../../src/lib/workspace.mjs';

function isRun(dir) {
  return caseFiles(dir).exists('state.json');
}

export const adopt = {
  usage: 'bsim adopt <caseDir> --workspace <dir> [--move] [--slug <s>]',
  positionalMax: 1,
  flags: {
    workspace: { type: 'string', role: 'workspace' },
    move: { type: 'boolean' },
    slug: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, adopt.flags);
    if (!positional[1]) throw new Error('missing <caseDir>');
    const source = path.resolve(positional[1]);
    if (!isDirectoryPath(source)) throw new Error(`case not found: ${source}`);
    if (!isRun(source)) throw new Error(`${source} is not a run bundle (no state.json)`);
    const workspaceFlag = optionalText(flags, 'workspace', null);
    if (!workspaceFlag) throw new Error('missing --workspace <dir>');
    const rawHome = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim();
    const workspace = assertWorkspace(path.resolve(workspaceFlag), {
      home: rawHome === '' ? undefined : path.resolve(rawHome),
      packRoot: packRoot(),
    });

    const slug = optionalText(flags, 'slug', null);
    const finalSlug = slug === null ? null : assertCaseSlug(slug);
    const name = finalSlug === null ? path.basename(source) : `case-${finalSlug}`;
    const runs = runSetDir(workspace);
    const target = path.join(runs, name);
    // Reject an occupied target before creating the run set: a refused adopt
    // must not add `.gitignore` (or anything else) to the workspace. A source
    // that is already the target is occupied by the source itself.
    // bizsim-lint-allow no-raw-case-fs: target existence guard before Change 2/3 withCaseMove
    if (fs.existsSync(target)) throw new Error(`target already exists: ${target}`);

    // bizsim-lint-allow no-raw-case-fs: checks whether runs/ pre-existed for rollback cleanup
    const runsExisted = fs.existsSync(runs);
    ensureRunsDir(workspace);
    try {
      copyCaseInto(source, target);
    } catch (error) {
      // A refused adopt must leave the workspace as it found it. The copy keeps
      // its staging under `runs/` and removes it on failure; `runs/` and the
      // `.gitignore` written above are this command's own residue, so remove
      // them only when this call created the run set and nothing landed in it.
      if (!runsExisted) {
        let entries = null;
        try {
          // bizsim-lint-allow no-raw-case-fs: inspects newly created runs/ during adopt rollback
          entries = fs.readdirSync(runs);
        } catch {
          entries = null;
        }
        if (entries && entries.every((entry) => entry === '.gitignore' || entry.startsWith('.adopt-'))) {
          // bizsim-lint-allow no-exists-before-write-toctou: rollback cleanup after verifying only adopt residue exists
          // bizsim-lint-allow no-raw-case-fs: removes empty adopt-created runs/ on failure
          fs.rmSync(runs, { recursive: true, force: true });
        }
      }
      throw error;
    }

    if (flags.move === true) {
      // bizsim-lint-allow no-raw-case-fs: removes adopt --move source after verified copy (Change 2/3 withCaseMove)
      fs.rmSync(source, { recursive: true, force: true });
    }
    process.stdout.write(`${JSON.stringify({ source, target, moved: flags.move === true }, null, 2)}\n`);
    return 0;
  },
};
