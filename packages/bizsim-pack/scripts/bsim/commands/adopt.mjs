import fs from 'node:fs';
import path from 'node:path';
import { optionalText, validateFlags } from '../args.mjs';
import { assertWorkspace } from '../workspace.mjs';
import { assertCaseSlug, ensureRunsDir } from '../../../src/lib/case-create.mjs';
import { copyCaseInto } from '../../../src/lib/case-adopt.mjs';
import { packRoot } from '../../../src/lib/paths.mjs';

function isRun(dir) {
  return fs.existsSync(path.join(dir, 'state.json'));
}

export const adopt = {
  usage: 'bsim adopt <caseDir> --workspace <dir> [--move] [--slug <s>]',
  flags: {
    workspace: { type: 'string', role: 'workspace' },
    move: { type: 'boolean' },
    slug: { type: 'string' },
  },
  run({ positional, flags }) {
    validateFlags(flags, adopt.flags);
    if (!positional[1]) throw new Error('missing <caseDir>');
    const source = path.resolve(positional[1]);
    if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) throw new Error(`case not found: ${source}`);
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
    const runs = path.join(workspace, 'runs');
    const target = path.join(runs, name);
    // Reject an occupied target before creating the run set: a refused adopt
    // must not add `.gitignore` (or anything else) to the workspace. A source
    // that is already the target is occupied by the source itself.
    if (fs.existsSync(target)) throw new Error(`target already exists: ${target}`);

    const runsDir = path.join(workspace, 'runs');
    const runsExisted = fs.existsSync(runsDir);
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
          entries = fs.readdirSync(runsDir);
        } catch {
          entries = null;
        }
        if (entries && entries.every((name) => name === '.gitignore' || name.startsWith('.adopt-'))) {
          fs.rmSync(runsDir, { recursive: true, force: true });
        }
      }
      throw error;
    }

    if (flags.move === true) {
      fs.rmSync(source, { recursive: true, force: true });
    }
    process.stdout.write(`${JSON.stringify({ source, target, moved: flags.move === true }, null, 2)}\n`);
    return 0;
  },
};
