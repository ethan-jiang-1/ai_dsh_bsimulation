import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, optionalText } from '../args.mjs';
import { assertWorkspace } from '../workspace.mjs';
import { assertCaseSlug, ensureRunsDir } from '../../../src/lib/case-create.mjs';
import { copyCaseInto } from '../../../src/lib/case-adopt.mjs';

function isRun(dir) {
  return fs.existsSync(path.join(dir, 'state.json'));
}

export const adopt = {
  usage: 'bsim adopt <caseDir> --workspace <dir> [--move] [--slug <s>]',
  run({ positional, flags }) {
    allowFlags(flags, ['workspace', 'move', 'slug']);
    const source = path.resolve(positional[1] ?? '');
    if (!fs.existsSync(source) || !fs.statSync(source).isDirectory()) throw new Error(`case not found: ${source}`);
    if (!isRun(source)) throw new Error(`${source} is not a run bundle (no state.json)`);
    const workspaceFlag = optionalText(flags, 'workspace', null);
    if (!workspaceFlag) throw new Error('missing --workspace <dir>');
    const rawHome = (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim();
    const workspace = assertWorkspace(path.resolve(workspaceFlag), { home: rawHome === '' ? undefined : path.resolve(rawHome) });

    const slug = optionalText(flags, 'slug', null);
    const finalSlug = slug === null ? null : assertCaseSlug(slug);
    const name = finalSlug === null ? path.basename(source) : `case-${finalSlug}`;
    const runs = path.join(workspace, 'runs');
    const target = path.join(runs, name);
    // Reject an occupied or self-target before creating the run set: a refused
    // adopt must not add `.gitignore` (or anything else) to the workspace.
    if (fs.existsSync(target)) throw new Error(`target already exists: ${target}`);
    if (target === source) throw new Error('source and target are the same directory');

    ensureRunsDir(workspace);
    copyCaseInto(source, target);

    if (flags.move === true) {
      fs.rmSync(source, { recursive: true, force: true });
    }
    process.stdout.write(`${JSON.stringify({ source, target, moved: flags.move === true }, null, 2)}\n`);
    return 0;
  },
};
