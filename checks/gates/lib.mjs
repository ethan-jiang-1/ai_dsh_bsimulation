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

/**
 * The local calendar date as `YYYY-MM-DD`.
 *
 * `toISOString()` is UTC: a card created or archived at 04:25 in Shanghai was
 * dated to the previous UTC day. The backlog ledger is a human work ledger, so
 * it follows the local day; pass `now` to make the rule testable.
 */
export function localDate(now = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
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

/**
 * Discover every `spec.md` under `specsDir` recursively — supporting both flat
 * `<capability>/spec.md` and nested `<domain>/<capability>/spec.md` paths —
 * sorted deterministically by POSIX capability path.
 */
export function discoverSpecFiles(specsDir) {
  if (!exists(specsDir)) return [];
  const entries = [];
  for (const raw of fs.readdirSync(specsDir, { recursive: true })) {
    const rel = String(raw);
    if (path.basename(rel) !== 'spec.md') continue;
    const capability = rel.split(path.sep).slice(0, -1).join('/');
    if (!capability) continue;
    entries.push({ capability, file: path.join(specsDir, rel) });
  }
  return entries.sort((a, b) => a.capability.localeCompare(b.capability));
}

/**
 * Strip JavaScript comments while keeping string, template, and regex literals
 * intact. A plain `/* ... *\/` regex also matches a glob inside a fixture string
 * (checks/probe/*.mjs) and then eats every following test title or case until the
 * next `*\/`, which hid real titles from the spec-trace check and undercounted the
 * suite census (BUG-104). One pass with lexical state is enough: `//` and `/*` are
 * comments only outside a literal. A quote inside a regex literal (`/[\'"]/`) must
 * not open a string either, so a `/` in expression position starts a regex;
 * division after a value does not. A block comment becomes one space so
 * `a/* x *\/b` does not join into `ab`.
 */
export function stripSourceComments(text) {
  const src = String(text ?? '');
  const REGEX_PRECEDERS = new Set('(,=:[!&|?{};+-*%~^<>'.split(''));
  const REGEX_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'case', 'do', 'else', 'yield', 'await']);
  let out = '';
  let i = 0;
  let significant = '';
  let word = '';
  const keep = (value) => { out += value; i += value.length; };
  while (i < src.length) {
    const ch = src[i];
    const next = src[i + 1];
    if (ch === '/' && next === '/') {
      while (i < src.length && src[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
      i += 2;
      out += ' ';
      continue;
    }
    if (ch === '/' && (significant === '' || REGEX_PRECEDERS.has(significant) || REGEX_KEYWORDS.has(word))) {
      keep('/');
      let inClass = false;
      while (i < src.length) {
        const c = src[i];
        if (c === '\\') { keep(src.slice(i, i + 2)); continue; }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) { keep('/'); break; }
        else if (c === '\n') break;
        keep(c);
      }
      significant = '/';
      word = '';
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      keep(ch);
      const quote = ch;
      while (i < src.length) {
        const c = src[i];
        if (c === '\\') { keep(src.slice(i, i + 2)); continue; }
        keep(c);
        if (c === quote) break;
      }
      significant = quote;
      word = '';
      continue;
    }
    keep(ch);
    if (!/\s/.test(ch)) {
      if (/\w/.test(ch)) word += ch;
      else { significant = ch; word = ''; }
    }
  }
  return out;
}

/**
 * The regular files a glob matches. `fs.globSync` also returns directories, so
 * counting its length let a directory stand in for the file a row or a document
 * promised: `surface`'s exception rows and `docs-links`' inline globs both passed
 * on a match that was not a file. A glob that matches no file observed nothing to
 * resolve, which is a failure, not a pass (CHARTER §3).
 */
export function globFiles(pattern) {
  let matches = [];
  try {
    matches = fs.globSync(pattern);
  } catch {
    return [];
  }
  return matches.filter((file) => {
    try {
      return fs.statSync(file).isFile();
    } catch {
      return false;
    }
  });
}

/**
 * Keep every failed verify report and the most recent successful ones. A failure
 * is durable evidence; a success is a checkpoint, not history that must grow
 * forever. `latest.json` is never pruned.
 */
export function pruneReports(dir, { keepSuccess = 10 } = {}) {
  if (!exists(dir)) return [];
  const files = fs.readdirSync(dir).filter((name) => name.endsWith('.json') && name !== 'latest.json');
  const keep = new Set();
  const successes = [];
  for (const file of files) {
    let report;
    try {
      report = readJson(path.join(dir, file));
    } catch {
      keep.add(file);
      continue;
    }
    if (report?.ok === true) successes.push({ file, mtime: fs.statSync(path.join(dir, file)).mtimeMs });
    else keep.add(file);
  }
  successes.sort((a, b) => b.mtime - a.mtime).slice(0, keepSuccess).forEach((entry) => keep.add(entry.file));
  const removed = [];
  for (const file of files) {
    if (keep.has(file)) continue;
    fs.rmSync(path.join(dir, file), { force: true });
    removed.push(file);
  }
  return removed;
}

/** Split a GFM table row on unescaped pipes; `\|` stays inside one cell. */
export function splitLedgerRow(line) {
  const body = String(line ?? '').trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let current = '';
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (char === '\\' && body[index + 1] === '|') {
      current += '|';
      index += 1;
      continue;
    }
    if (char === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}
