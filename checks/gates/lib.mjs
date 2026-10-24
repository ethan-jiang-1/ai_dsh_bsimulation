import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function repoRoot() {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
}

export function exists(p) {
  return fs.existsSync(p);
}

export function has(text, needle) {
  return String(text).includes(needle);
}

/**
 * Resolve a change id to its directory, whether it is active or archived.
 * OpenSpec dates an archive as `YYYY-MM-DD-<id>`; the stem must stay usable
 * for `backlog:move` after `openspec archive` renames the directory.
 */
export function resolveChange(root, id) {
  const clean = String(id ?? '').replaceAll('`', '').trim();
  if (!clean) return null;
  const changes = path.join(root, 'openspec/changes');
  const active = path.join(changes, clean);
  if (exists(active) && fs.statSync(active).isDirectory()) {
    return { id: clean, name: clean, path: active, archived: false, date: null };
  }
  const archive = path.join(changes, 'archive');
  if (!exists(archive)) return null;
  for (const name of fs.readdirSync(archive).sort()) {
    if (name !== clean && !name.endsWith(`-${clean}`)) continue;
    const dir = path.join(archive, name);
    if (!fs.statSync(dir).isDirectory()) continue;
    const date = /^(\d{4}-\d{2}-\d{2})-/.exec(name)?.[1] ?? null;
    return { id: clean, name, path: dir, archived: true, date };
  }
  return null;
}

export function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

export function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export function walk(dir, out = []) {
  if (!exists(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'runs' || entry.name === 'runtime') continue;
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
