import fs from 'node:fs';
import path from 'node:path';
import { exists, walk } from './lib.mjs';

// GitHub-style heading slug; enough for relative docs links, not a full parser.
function slug(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');
}

function headingsOf(file) {
  const headings = new Set();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = /^#{1,6}\s+(.+?)\s*$/.exec(line);
    if (match) headings.add(slug(match[1]));
  }
  return headings;
}

export function checkDocsLinks(root) {
  const errors = [];
  const roots = ['README.md', 'CHARTER.md', 'AGENTS.md', 'CONTEXT-MAP.md', 'docs', 'checks', 'tests', 'probes', '_backlog/README.md', '_backlog/triggers.md', '_backlog/methods', '_backlog/research', '_backlog/issues', '_backlog/bugs', 'openspec', 'packages/bizsim-pack/README.md', 'packages/bizsim-pack/scaffold'];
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
      const [rawTarget, fragment] = match[1].split('#');
      if (/^(https?:|mailto:)/.test(rawTarget) || rawTarget.includes('{{')) continue;
      if (fragment && /^L\d+/.test(fragment)) continue;
      const target = rawTarget || path.basename(file);
      const resolved = path.resolve(path.dirname(file), target);
      if (!exists(resolved)) {
        errors.push(`${path.relative(root, file)} -> missing ${rawTarget}`);
        continue;
      }
      if (fragment && resolved.endsWith('.md') && !headingsOf(resolved).has(fragment)) {
        errors.push(`${path.relative(root, file)} -> ${rawTarget || path.basename(file)}#${fragment}: no heading anchor`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}
