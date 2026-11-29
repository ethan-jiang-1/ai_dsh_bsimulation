import fs from 'node:fs';
import path from 'node:path';
import { exists } from './lib.mjs';

/**
 * The hand-written maps this gate owns. Each README is the one address for its
 * directory: every direct child must be named, and every directory it names
 * must exist. `files` is off where the children are only directories because a
 * file named in prose may live somewhere else (`surface.e2e.mjs` under tests/).
 */
export const MAPS = [
  { file: 'checks/README.md', dir: 'checks', dirs: true, files: true },
  { file: 'probes/analyze/README.md', dir: 'probes/analyze', dirs: false, files: true },
  { file: 'probes/eval/README.md', dir: 'probes/eval', dirs: false, files: true },
  { file: 'probes/e2e/README.md', dir: 'probes/e2e', dirs: false, files: true },
  { file: 'probes/cdp/README.md', dir: 'probes/cdp', dirs: false, files: true },
  { file: 'probes/session/README.md', dir: 'probes/session', dirs: false, files: true },
  { file: 'tests/README.md', dir: 'tests', dirs: true, files: false },
  { file: 'tests/checks/README.md', dir: 'tests/checks', dirs: true, files: true },
  { file: 'tests/contracts/README.md', dir: 'tests/contracts', dirs: false, files: true },
  { file: 'tests/lib/README.md', dir: 'tests/lib', dirs: true, files: false },
  { file: 'tests/helpers/README.md', dir: 'tests/helpers', dirs: true, files: true },
  { file: 'tools/README.md', dir: 'tools', dirs: true, files: true },
  { file: 'tools/dev/README.md', dir: 'tools/dev', dirs: true, files: true },
  { file: 'snapshots/README.md', dir: 'snapshots', dirs: true, files: false },
  { file: 'snapshots/session/README.md', dir: 'snapshots/session', dirs: true, files: true },
  { file: 'packages/bizsim-pack/scripts/bsim/README.md', dir: 'packages/bizsim-pack/scripts/bsim', dirs: true, files: true },
  { file: 'packages/bizsim-pack/src/client/README.md', dir: 'packages/bizsim-pack/src/client', dirs: true, files: true },
  { file: 'probes/README.md', dir: 'probes', dirs: true, files: false },
];

/** Backticks plus Markdown labels/targets: a map may point with either. */
export function mapTokens(text) {
  const tokens = [];
  for (const match of String(text).matchAll(/`([^`\n]+)`/g)) tokens.push(match[1].trim());
  for (const match of String(text).matchAll(/\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    if (match[1].trim()) tokens.push(match[1].trim());
    tokens.push(match[2].split('#')[0].trim());
  }
  return tokens.filter(Boolean);
}

/** Direct children, README and dot entries excluded. Directories carry a slash. */
export function mapChildren(root, map) {
  const dir = path.join(root, map.dir);
  if (!exists(dir)) return null;
  const children = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'README.md' || entry.name.startsWith('.')) continue;
    if (entry.isDirectory() && map.dirs) children.push(`${entry.name}/`);
    else if (entry.isFile() && map.files) children.push(entry.name);
  }
  return children.sort();
}

function named(tokens, child) {
  if (child.endsWith('/')) return tokens.some((token) => token === child || token.startsWith(child));
  return tokens.includes(child) || tokens.includes(`./${child}`);
}

function dirsUnder(root, rel, depth = 3) {
  const base = path.join(root, rel);
  if (!exists(base)) return [];
  const out = [];
  const walk = (current, prefix, level) => {
    if (level > depth) return;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const next = `${prefix}${entry.name}/`;
      out.push(next);
      walk(path.join(current, entry.name), next, level + 1);
    }
  };
  walk(base, '', 1);
  return out;
}

function staleDirs(root, map, tokens) {
  const errors = [];
  const nested = dirsUnder(root, map.dir);
  for (const token of tokens) {
    if (!token.endsWith('/') || token.includes('*') || token.includes('{') || token.includes('<')) continue;
    if (token.startsWith('runtime/') || token.startsWith('runs/') || token.startsWith('../')) continue;
    const candidates = [
      path.join(root, map.dir, token),
      path.join(root, token),
      path.join(root, 'packages/bizsim-pack', token),
    ];
    if (candidates.some((candidate) => exists(candidate))) continue;
    // A map may name a nested group by its short name (`run/`, `gates/`), so a
    // suffix match inside the mapped tree is a real directory, not a ghost.
    if (nested.some((dir) => dir === token || dir.endsWith(token))) continue;
    errors.push(`${map.file}: ${token} does not resolve`);
  }
  return errors;
}

/**
 * Pure coverage check: a map is a promise that its directory is fully named.
 * The caller supplies the map list so the negative tests need no real tree.
 */
export function mapProblems(root, { maps = MAPS, gateNames = [] } = {}) {
  const errors = [];
  if (maps.length === 0) return ['doc-maps: no maps declared'];
  for (const map of maps) {
    const file = path.join(root, map.file);
    if (!exists(file)) {
      errors.push(`${map.file}: map is missing`);
      continue;
    }
    const text = fs.readFileSync(file, 'utf8');
    const tokens = mapTokens(text);
    const children = mapChildren(root, map);
    if (children === null) {
      errors.push(`${map.file}: maps missing directory ${map.dir}`);
      continue;
    }
    if (children.length === 0) {
      errors.push(`${map.file}: ${map.dir} has no children; an empty map proves nothing`);
      continue;
    }
    for (const child of children) {
      if (!named(tokens, child)) errors.push(`${map.file}: does not name ${child}`);
    }
    errors.push(...staleDirs(root, map, tokens));
  }
  const checks = path.join(root, 'checks/README.md');
  if (gateNames.length > 0 && exists(checks)) {
    const text = fs.readFileSync(checks, 'utf8');
    for (const name of gateNames) {
      const escaped = name.replaceAll('-', '\\-');
      if (!new RegExp(`(^|[^a-z0-9-])${escaped}([^a-z0-9-]|$)`, 'i').test(text)) {
        errors.push(`checks/README.md: does not name gate ${name}`);
      }
    }
  }
  return errors;
}

export function checkDocMaps(root, options = {}) {
  const errors = mapProblems(root, options);
  return { ok: errors.length === 0, errors };
}
