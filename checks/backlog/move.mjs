#!/usr/bin/env node
/**
 * Move one backlog card through its pool lifecycle, and archive it when done.
 *
 *   node checks/backlog/move.mjs <card-id> --status <state> [--change <change-id>] [--archive]
 *
 * Examples:
 *   pnpm backlog:move 2026-10-22-client-cockpit --status 已完备
 *   pnpm backlog:move 2026-10-22-client-cockpit --status 已结 --change client-cockpit --archive
 *   pnpm backlog:move 2026-10-22-run-manual-and-readme-drift --status 已修 --archive
 *
 * The id is the filename stem, so the same command works before and after a
 * move. Status must be in the pool's enum; archiving requires a terminal status
 * and a resolvable change when the card names one.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot } from '../gates/index.mjs';
import { auditBacklog } from '../audit/backlog.mjs';

const POOLS = ['issues', 'bugs', 'research'];
const STATES = {
  issues: ['推敲中', '已完备', '需要人', '已结'],
  bugs: ['调查中', '修就绪', '已落修', '已修'],
  research: [],
};
const TERMINAL = { issues: '已结', bugs: '已修', research: null };

function poolDir(root, pool, archived) {
  return path.join(root, '_backlog', archived ? path.join('_archive', pool) : pool);
}

/** Locate a card by stem in the live pools and the typed archive. */
export function findCard(root, id) {
  for (const archived of [false, true]) {
    for (const pool of POOLS) {
      const file = path.join(poolDir(root, pool, archived), `${id}.md`);
      if (fs.existsSync(file)) return { id, pool, archived, file };
    }
  }
  return null;
}

function changeExists(root, id) {
  const dir = path.join(root, 'openspec/changes');
  return fs.existsSync(path.join(dir, id)) || fs.existsSync(path.join(dir, 'archive', id));
}

function setHeaderStatus(text, status) {
  if (!/状态:/.test(text)) throw new Error('card has no 状态 field');
  return text.replace(/(状态:\s*)[^|\n]+/, `$1${status} `);
}

function setChangeLink(text, change, date) {
  const line = `- change: \`${change}\` (archived ${date})`;
  if (/^##\s+落地关联/m.test(text)) {
    if (/^[-*]\s*change:/m.test(text)) return text.replace(/^([-*]\s*change:\s*).*$/m, line);
    return text.replace(/(^##\s+落地关联\s*$)/m, `$1\n\n${line}`);
  }
  return `${text.replace(/\s+$/, '')}\n\n## 落地关联\n\n${line}\n`;
}

/**
 * Apply one transition. Returns { file, pool, archived, status } or throws with
 * an actionable message.
 */
export function moveCard(root, { id, status, change = null, archive = false, date = new Date().toISOString().slice(0, 10) }) {
  const card = findCard(root, id);
  if (!card) throw new Error(`card not found: ${id}`);

  if (card.pool !== 'research') {
    if (!status) throw new Error(`missing --status; one of ${STATES[card.pool].join('|')}`);
    if (!STATES[card.pool].includes(status)) {
      throw new Error(`${card.pool} status "${status}" is not one of ${STATES[card.pool].join('|')}`);
    }
  } else if (status) {
    throw new Error('research cards have no status');
  }

  // Validate the archive precondition before the first write: a rejected
  // archive must not leave the card half-transitioned.
  if (archive && !card.archived) {
    const terminal = TERMINAL[card.pool];
    if (terminal && status !== terminal) {
      throw new Error(`cannot archive a ${card.pool} card in "${status}"; reach ${terminal} first`);
    }
  }

  let text = fs.readFileSync(card.file, 'utf8');
  if (card.pool !== 'research') text = setHeaderStatus(text, status);
  if (change) {
    if (!changeExists(root, change)) throw new Error(`change not found: ${change}`);
    if (card.pool === 'bugs') text = text.replace(/(> 修复:\s*)[^\n]+/, `$1${change}`);
    else text = setChangeLink(text, change, date);
  }
  fs.writeFileSync(card.file, text, 'utf8');

  let file = card.file;
  let archived = card.archived;
  if (archive) {
    if (card.archived) return { file, pool: card.pool, archived, status: status ?? null };
    const dir = poolDir(root, card.pool, true);
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, `${id}.md`);
    fs.renameSync(card.file, target);
    file = target;
    archived = true;
  }
  return { file, pool: card.pool, archived, status: status ?? null };
}

function main() {
  const [id, ...rest] = process.argv.slice(2);
  const flag = (name) => {
    const index = rest.indexOf(name);
    return index >= 0 ? rest[index + 1] ?? null : null;
  };
  if (!id || id.startsWith('-')) {
    console.error('usage: node checks/backlog/move.mjs <card-id> --status <state> [--change <id>] [--archive]');
    process.exit(2);
  }
  try {
    const result = moveCard(repoRoot(), {
      id,
      status: flag('--status'),
      change: flag('--change'),
      archive: rest.includes('--archive'),
    });
    process.stdout.write(`${path.relative(repoRoot(), result.file)}  pool=${result.pool}${result.archived ? ' archived' : ''}${result.status ? ` status=${result.status}` : ''}\n`);
    const { triggers } = auditBacklog(repoRoot());
    if (result.archived && triggers.length > 0) {
      process.stdout.write(`active triggers to re-read before closing: ${triggers.map((trigger) => trigger.id).join(', ')}\n`);
    }
  } catch (error) {
    process.stderr.write(`backlog:move: ${error.message}\n`);
    process.exitCode = 2;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
