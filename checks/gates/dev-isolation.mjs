import fs from 'node:fs';
import path from 'node:path';
import { exists, has, readJson, walk } from './lib.mjs';

export function checkDevIsolation(root) {
  const errors = [];
  const envFile = path.join(root, 'tools/dev/env.sh');
  if (!exists(envFile)) {
    errors.push('missing tools/dev/env.sh');
  } else {
    const env = fs.readFileSync(envFile, 'utf8');
    if (!env.includes('DSH_HOME') || !env.includes('runtime/harness-home')) {
      errors.push('tools/dev/env.sh does not force DSH_HOME to runtime/harness-home');
    }
  }
  const guide = path.join(root, 'docs/engineering/dev-environment.md');
  if (!exists(guide)) errors.push('missing docs/engineering/dev-environment.md');
  const agents = path.join(root, 'AGENTS.md');
  if (!exists(agents) || !has(fs.readFileSync(agents, 'utf8'), 'Isolated dev home')) {
    errors.push('AGENTS.md missing Isolated dev home rule');
  }
  const readme = path.join(root, 'tools/dev/README.md');
  if (!exists(readme) || !has(fs.readFileSync(readme, 'utf8'), 'Isolation contract')) {
    errors.push('tools/dev/README.md missing Isolation contract');
  }
  const pkg = readJson(path.join(root, 'package.json'));
  const dshScript = pkg.scripts?.dsh ?? '';
  if (!dshScript.includes('vendor/dsh')) errors.push('package.json dsh script does not use vendor/dsh');
  const codeFiles = [];
  for (const dir of ['tools', 'probes', 'checks']) {
    const found = walk(path.join(root, dir)).filter((file) => /\.(sh|mjs|js|ts)$/.test(file));
    // An empty root is not a clean root: the forbidden-literal scan observed
    // nothing, so it cannot report that nothing broke the rule.
    if (found.length === 0) {
      errors.push(`${dir}/: no code files found (a missing or empty scan root must fail, not pass)`);
    }
    codeFiles.push(...found);
  }
  // Build the forbidden literals by concatenation so this gate does not match itself.
  const globalHome = ['~', '.dsh'].join('/');
  const homeHome = ['$HOME', '.dsh'].join('/');
  const globalPort = ['--port', '3080'].join(' ');
  for (const file of codeFiles) {
    const lines = fs.readFileSync(file, 'utf8').split('\n')
      .filter((line) => !line.trim().startsWith('#'));
    for (const line of lines) {
      if (line.includes(globalHome) || line.includes(homeHome)) {
        errors.push(`${path.relative(root, file)} references the global home`);
        break;
      }
      if (line.includes(globalPort)) {
        errors.push(`${path.relative(root, file)} binds the global GUI port 3080`);
        break;
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
