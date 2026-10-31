import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, optionalText } from '../args.mjs';
import { assertWorkspace } from '../workspace.mjs';

const EXCLUDED = new Set(['.bsim.lock', 'node_modules', '.git', 'manifest.json']);
const SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;

function isRun(dir) {
  return fs.existsSync(path.join(dir, 'state.json'));
}

function countTree(dir) {
  let files = 0;
  let bytes = 0;
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        files += 1;
        bytes += fs.statSync(full).size;
      }
    }
  };
  walk(dir);
  return { files, bytes };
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
    const runs = path.join(workspace, 'runs');
    const slug = optionalText(flags, 'slug', null);
    if (slug !== null && !SLUG.test(slug)) throw new Error('slug must match [a-z0-9][a-z0-9-]{0,40}');
    const name = slug === null ? path.basename(source) : `case-${slug}`;
    const target = path.join(runs, name);
    if (fs.existsSync(target)) throw new Error(`target already exists: ${target}`);
    if (target === source) throw new Error('source and target are the same directory');

    fs.mkdirSync(runs, { recursive: true });
    const before = countTree(source);
    fs.cpSync(source, target, {
      recursive: true,
      filter: (src) => !EXCLUDED.has(path.basename(src)),
    });
    const after = countTree(target);
    if (after.files !== before.files || after.bytes !== before.bytes) {
      fs.rmSync(target, { recursive: true, force: true });
      throw new Error(`copy verification failed (${before.files}/${before.bytes} -> ${after.files}/${after.bytes}); nothing adopted`);
    }
    const auditDir = path.join(target, 'logs');
    fs.mkdirSync(auditDir, { recursive: true });
    fs.writeFileSync(path.join(auditDir, 'migration.json'), `${JSON.stringify({
      schema: 1,
      migrated_from: source,
      adopted_at: new Date().toISOString(),
    }, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });

    if (flags.move === true) {
      fs.rmSync(source, { recursive: true, force: true });
    }
    process.stdout.write(`${JSON.stringify({ source, target, moved: flags.move === true }, null, 2)}\n`);
    return 0;
  },
};
