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
  'packages/bizsim-pack/scaffold/AGENTS.md',
];
const LEDGER = 'docs/CONTEXT.md';
/** Historical decision log: entries are immutable records, not live prose. */
const FROZEN = new Set(['docs/decisions.md']);
const TERM_POLICY = 'term-policy';

function markdownFiles(root) {
  const files = [];
  for (const rel of LIVE_FILES) {
    if (fs.existsSync(path.join(root, rel))) files.push(rel);
  }
  for (const dir of LIVE_DIRS) {
    const absolute = path.join(root, dir);
    if (!fs.existsSync(absolute)) continue;
    const walk = (rel) => {
      for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
        const child = path.join(rel, entry.name);
        if (entry.isDirectory()) walk(child);
        else if (entry.name.endsWith('.md')) files.push(child);
      }
    };
    walk(dir);
  }
  const dist = path.join(root, '_dist');
  if (fs.existsSync(dist)) {
    for (const entry of fs.readdirSync(dist)) {
      if (entry.endsWith('.md')) files.push(path.join('_dist', entry));
    }
  }
  return files;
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
