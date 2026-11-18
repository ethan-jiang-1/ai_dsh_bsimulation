import fs from 'node:fs';
import path from 'node:path';

/**
 * Retired vocabulary. A live carrier may not reintroduce these words; the
 * retirement register in `docs/CONTEXT.md` carries the `term-policy` marker and
 * is the one line allowed to spell them out.
 *
 * The list lives here, not only in prose, so a later rewrite fails the gate
 * instead of quietly drifting back. Keep every entry lowercase; the matcher is
 * case-insensitive for the English phrases.
 */
export const RETIRED_TERMS = [
  'plugin product',
  'plugin-as-product',
  '插件产品',
  '产品型插件',
  'product profile',
  '产品 profile',
  'workspace-as-product',
  'six data layers',
  'data plane',
  'data-plane',
  'p2 project content',
  'p4 configuration',
  'h-plane',
  'l2 topology',
  '产品形态',
  '入口 profile',
  '五个家',
  '四个空间',
  '内容家',
];

/** Terms this repo coined; each must stay registered in docs/CONTEXT.md. */
export const REGISTERED_TERMS = [
  '发行版',
  '发行方',
  '六轴',
  '存储通道',
  '资产 owner',
  '数据卡',
  '发布物',
  '部署',
  '独立部署',
  '推演包',
  '推演集',
];

/** Markdown files that speak to a reader; archive and backlog are history. */
const LIVE_DIRS = ['docs', 'openspec/specs', 'openspec/policies'];
const LIVE_FILES = [
  'README.md',
  'AGENTS.md',
  'CHARTER.md',
  'CONTEXT-MAP.md',
  'CLAUDE.md',
  'packages/bizsim-pack/README.md',
  'packages/bizsim-pack/CHANGELOG.md',
];
const PACK_FILE = 'packages/bizsim-pack/package.json';
const LEDGER = 'docs/CONTEXT.md';
/** Historical decision log: entries are immutable records, not live prose. */
const FROZEN = new Set(['docs/decisions.md']);
const TERM_POLICY = 'term-policy';

/** Collect `.md` under one repository-relative directory, as POSIX paths. */
function walkMarkdown(root, rel, out) {
  for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
    const child = path.posix.join(rel, entry.name);
    if (entry.isDirectory()) walkMarkdown(root, child, out);
    else if (entry.name.endsWith('.md')) out.push(child);
  }
}

/**
 * The Markdown the pack ships. It is derived from `package.json#files`, not
 * listed here: the preset skills are the instructions a shipped agent reads, and
 * the hand list that named README/CHANGELOG/scaffold left `presets/**` out, so a
 * retired term there was invisible (BUG-105). A new shipped tree is scanned
 * because it ships. A malformed manifest is the `pack` gate's finding; this walk
 * degrades to the contract set instead of throwing.
 */
/** The files `files` ships, in order (`!` removes, later entries re-include). */
function shippedPackFiles(base, entries) {
  const shipped = new Set();
  const files = walkPack(base);
  for (const entry of entries) {
    const pattern = String(entry).replace(/^\.\//, '');
    const exclude = pattern.startsWith('!');
    const bare = exclude ? pattern.slice(1) : pattern;
    const matchers = [globToRegExp(bare)];
    try {
      if (fs.statSync(path.join(base, bare)).isDirectory()) matchers.push(globToRegExp(`${bare}/**`));
    } catch {
      // a file entry: the exact matcher is enough
    }
    for (const file of files) {
      if (!matchers.some((matcher) => matcher.test(file))) continue;
      if (exclude) shipped.delete(file);
      else shipped.add(file);
    }
  }
  return shipped;
}

function packagedMarkdown(root) {
  const out = [];
  let entries = [];
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, PACK_FILE), 'utf8'));
    if (Array.isArray(manifest.files)) entries = manifest.files;
  } catch {
    return out;
  }
  const base = path.join(root, 'packages/bizsim-pack');
  // A walk, not a glob: `pnpm pack` ships dot-named files and directories, and the
  // ordered entries decide what actually ships (`!` removes, a later entry re-includes).
  for (const rel of shippedPackFiles(base, entries)) {
    if (!rel.endsWith('.md')) continue;
    out.push(path.posix.join('packages/bizsim-pack', rel));
  }
  return out;
}

function markdownFiles(root) {
  const files = [];
  for (const rel of LIVE_FILES) {
    if (fs.existsSync(path.join(root, rel))) files.push(rel);
  }
  for (const dir of LIVE_DIRS) {
    if (fs.existsSync(path.join(root, dir))) walkMarkdown(root, dir, files);
  }
  files.push(...packagedMarkdown(root));
  const dist = path.join(root, '_dist');
  if (fs.existsSync(dist)) {
    for (const entry of fs.readdirSync(dist)) {
      if (entry.endsWith('.md')) files.push(path.posix.join('_dist', entry));
    }
  }
  // The pack CHANGELOG arrives from both the contract set and `files`.
  return [...new Set(files)];
}

export function retiredHits(text) {
  const hits = [];
  text.split('\n').forEach((line, index) => {
    if (line.includes(TERM_POLICY)) return;
    const lower = line.toLowerCase();
    for (const term of RETIRED_TERMS) {
      if (lower.includes(term)) hits.push({ term, line: index + 1, text: line.trim() });
    }
  });
  return hits;
}

/** A manifest glob as a RegExp over posix relative paths (`**` crosses directories). */
function globToRegExp(glob) {
  let out = '^';
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i];
    if (char === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          out += '(?:.*/)?';
          i += 2;
        } else {
          out += '.*';
          i += 1;
        }
      } else {
        out += '[^/]*';
      }
    } else if (char === '?') {
      out += '[^/]';
    } else {
      out += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`${out}$`);
}

/** Regular files under `root` as posix relative paths; no node_modules, no symlinks. */
function walkPack(root) {
  const files = [];
  const visit = (rel) => {
    let entries = [];
    try {
      entries = fs.readdirSync(rel === '' ? root : path.join(root, rel), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const child = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) visit(child);
      else if (entry.isFile()) files.push(child);
    }
  };
  visit('');
  return files;
}

export function checkTerms(root) {
  const errors = [];
  let ledger;
  try {
    ledger = fs.readFileSync(path.join(root, LEDGER), 'utf8');
  } catch {
    errors.push(`${LEDGER}: missing; the terminology ledger must exist`);
  }
  if (ledger !== undefined) {
    for (const term of REGISTERED_TERMS) {
      if (!ledger.includes(term)) errors.push(`${LEDGER}: registered term ${JSON.stringify(term)} is missing from the ledger`);
    }
  }
  for (const rel of markdownFiles(root)) {
    if (FROZEN.has(rel)) continue;
    let text;
    try {
      text = fs.readFileSync(path.join(root, rel), 'utf8');
    } catch {
      errors.push(`${rel}: unreadable`);
      continue;
    }
    for (const hit of retiredHits(text)) {
      errors.push(`${rel}:${hit.line}: retired term ${JSON.stringify(hit.term)} — ${hit.text}`);
    }
  }
  return { ok: errors.length === 0, errors };
}
