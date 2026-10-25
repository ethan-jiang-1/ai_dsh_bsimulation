#!/usr/bin/env node
/**
 * Move one backlog card through its pool lifecycle, and archive it when done.
 *
 *   node checks/backlog/move.mjs <card-id> --status <state> [--change <id>]... [--archive]
 *
 * Examples:
 *   pnpm backlog:move 2026-10-25-bridge-repair --status 已完备
 *   pnpm backlog:move 2026-10-25-bridge-repair --status 已结 --change bridge-closeout --archive
 *   pnpm backlog:move 2026-10-24-run-protocol-slim --status 已结 --change state --change gates --change brief --archive
 *
 * The id is the filename stem, so the same command works before and after a
 * move. A change id resolves in `openspec/changes/<id>` or in
 * `openspec/changes/archive/[YYYY-MM-DD-]<id>`; links are updated by id, never
 * by line position, so a multi-change card keeps every landing link.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot } from '../gates/index.mjs';
import { resolveChange } from '../gates/lib.mjs';
import { readCard } from './card.mjs';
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

function changeIds(value) {
  if (!value) return [];
  const raw = Array.isArray(value) ? value : [value];
  return raw
    .flatMap((item) => String(item).split(','))
    .map((item) => item.replaceAll('`', '').trim())
    .filter(Boolean);
}

function resolveChanges(root, value) {
  return changeIds(value).map((id) => {
    const change = resolveChange(root, id);
    if (!change) throw new Error(`change not found: ${id}`);
    return change;
  });
}


function assertChangeAllowed(root, card, changes, archive) {
  if (card.pool === 'bugs') return;
  const map = readCard(root, card.id)?.map;
  if (!map) return;
  if (map.count === 'pending') {
    throw new Error(`cannot ${archive ? 'archive' : 'link'} ${card.id}: Change map is pending`);
  }
  for (const change of changes) {
    const owned = map.changes.some((id) => id === change.id || resolveChange(root, id)?.id === change.id)
      || (map.carriedBy && (map.carriedBy.replaceAll('`', '').trim() === change.id
        || resolveChange(root, map.carriedBy)?.id === change.id));
    if (!owned) throw new Error(`change not in ${card.id}'s Change map: ${change.id}`);
  }
  if (archive) {
    const needed = [...map.changes, ...(map.carriedBy ? [map.carriedBy] : [])];
    for (const id of needed) {
      if (!resolveChange(root, id)) throw new Error(`cannot archive ${card.id}: change not found: ${id}`);
    }
  }
}

function setHeaderStatus(text, status) {
  if (!/状态:/.test(text)) throw new Error('card has no 状态 field');
  return text.replace(/(状态:\s*)[^|\n]+/, `$1${status} `);
}

function isChangeBullet(line) {
  return /^[-*]\s*change:/.test(line.trim());
}

function changeIdOf(line) {
  const match = line.trim().match(/^[-*]\s*change:\s*(?:`([^`]+)`|([^\s(]+))/);
  return (match?.[1] ?? match?.[2] ?? '').trim();
}

function linkFor(change, date) {
  const status = change.archived ? `archived ${change.date ?? date}` : 'proposed';
  return `- change: \`${change.id}\` (${status})`;
}

/**
 * Replace the bullet for each change id, append when absent, and preserve every
 * unrelated line. This is intentionally identity-based: a card can have three
 * changes and closing the third must not overwrite the first.
 */
export function setChangeLink(text, changes, date) {
  const links = changes.map((change) => linkFor(change, date));
  const lines = text.split('\n');
  const start = lines.findIndex((line) => /^##\s+落地关联\s*$/.test(line.trim()));
  if (start < 0) {
    return `${text.replace(/\s+$/, '')}\n\n## 落地关联\n\n${links.join('\n')}\n`;
  }
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) {
      end = i;
      break;
    }
  }
  const body = lines.slice(start + 1, end);
  const used = new Set();
  for (const [index, link] of links.entries()) {
    const change = changes[index];
    const existing = body.findIndex((line, i) => !used.has(i) && changeIdOf(line) === change.id);
    if (existing >= 0) {
      body[existing] = link;
      used.add(existing);
      continue;
    }
    const none = body.findIndex((line, i) => !used.has(i) && /^[-*]\s*change:\s*none\b/i.test(line.trim()));
    if (none >= 0) {
      body[none] = link;
      used.add(none);
      continue;
    }
    let insertAt = -1;
    for (let i = body.length - 1; i >= 0; i -= 1) {
      if (isChangeBullet(body[i])) {
        insertAt = i;
        break;
      }
    }
    if (insertAt < 0) {
      insertAt = body.findIndex((line) => line.trim() !== '');
      if (insertAt < 0) insertAt = body.length;
    } else {
      insertAt += 1;
    }
    body.splice(insertAt, 0, link);
    used.add(insertAt);
  }
  return [...lines.slice(0, start + 1), ...body, ...lines.slice(end)].join('\n');
}

/**
 * Write the change link for a card without changing its status. Used by the
 * archive wrapper after `openspec archive` has dated the directory.
 */
export function linkCard(root, { id, change, date = new Date().toISOString().slice(0, 10) }) {
  const card = findCard(root, id);
  if (!card) throw new Error(`card not found: ${id}`);
  const changes = resolveChanges(root, change);
  if (changes.length === 0) throw new Error('missing --change');
  assertChangeAllowed(root, card, changes, false);
  let text = fs.readFileSync(card.file, 'utf8');
  text = applyChangeRecord(text, card, changes, date);
  fs.writeFileSync(card.file, text, 'utf8');
  return { file: card.file, pool: card.pool, changes: changes.map((item) => item.id) };
}

function applyChangeRecord(text, card, changes, date) {
  if (card.pool === 'bugs') {
    return text.replace(/(> 修复:\s*)[^\n]+/, `$1${changes.map((item) => item.id).join(', ')}`);
  }
  return setChangeLink(text, changes, date);
}

/**
 * Apply one transition. Returns { file, pool, archived, status, changes } or
 * throws with an actionable message.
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

  // Validate every precondition before the first write: a rejected close must
  // not rewrite the card or half-move it into the archive.
  let target = null;
  if (archive && !card.archived) {
    const terminal = TERMINAL[card.pool];
    if (terminal && status !== terminal) {
      throw new Error(`cannot archive a ${card.pool} card in "${status}"; reach ${terminal} first`);
    }
    target = path.join(poolDir(root, card.pool, true), `${id}.md`);
    if (fs.existsSync(target)) {
      throw new Error(`archive target already exists: ${path.relative(root, target)}`);
    }
  }
  const changes = resolveChanges(root, change);
  assertChangeAllowed(root, card, changes, archive);

  let text = fs.readFileSync(card.file, 'utf8');
  if (card.pool !== 'research') text = setHeaderStatus(text, status);
  if (changes.length > 0) text = applyChangeRecord(text, card, changes, date);
  fs.writeFileSync(card.file, text, 'utf8');

  let file = card.file;
  let archived = card.archived;
  if (archive && !card.archived) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.renameSync(card.file, target);
    file = target;
    archived = true;
  }
  return {
    file,
    pool: card.pool,
    archived,
    status: status ?? null,
    changes: changes.map((item) => item.id),
  };
}

function main() {
  const [id, ...rest] = process.argv.slice(2);
  const flag = (name) => {
    const index = rest.indexOf(name);
    return index >= 0 ? rest[index + 1] ?? null : null;
  };
  const flagValues = (name) => {
    const values = [];
    for (let i = 0; i < rest.length; i += 1) {
      if (rest[i] !== name) continue;
      const value = rest[i + 1];
      if (!value || value.startsWith('--')) throw new Error(`missing value for ${name}`);
      values.push(value);
    }
    return values;
  };
  if (!id || id.startsWith('-')) {
    console.error('usage: node checks/backlog/move.mjs <card-id> --status <state> [--change <id>]... [--archive]');
    process.exit(2);
  }
  try {
    const result = moveCard(repoRoot(), {
      id,
      status: flag('--status'),
      change: flagValues('--change'),
      archive: rest.includes('--archive'),
    });
    const links = result.changes.length > 0 ? ` changes=${result.changes.join(',')}` : '';
    process.stdout.write(`${path.relative(repoRoot(), result.file)}  pool=${result.pool}${result.archived ? ' archived' : ''}${result.status ? ` status=${result.status}` : ''}${links}\n`);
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
