import fs from 'node:fs';
import path from 'node:path';
import { exists, walk } from './lib.mjs';

export function checkDocsLinks(root) {
  const errors = [];
  const roots = ['README.md', 'CHARTER.md', 'AGENTS.md', 'CONTEXT-MAP.md', 'docs', 'checks', 'tests', 'probes', '_backlog/README.md', '_backlog/triggers.md', '_backlog/methods', '_backlog/research', '_backlog/issues', '_backlog/bugs', 'openspec', 'packages/bizsim-pack/README.md', 'packages/bizsim-pack/workspace'];
  const files = [];
  for (const rel of roots) {
    const p = path.join(root, rel);
    if (!exists(p)) continue;
    if (fs.statSync(p).isDirectory()) walk(p, files);
    else files.push(p);
  }
  for (const file of files) {
    if (!file.endsWith('.md')) continue;
    const text = fs.readFileSync(file, 'utf8');
    const re = /\]\(([^)]+)\)/g;
    let match;
    while ((match = re.exec(text))) {
      const target = match[1].split('#')[0];
      if (!target || /^(https?:|mailto:)/.test(target) || target.includes('{{')) continue;
      const resolved = path.resolve(path.dirname(file), target);
      if (!exists(resolved)) errors.push(`${path.relative(root, file)} -> missing ${target}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
