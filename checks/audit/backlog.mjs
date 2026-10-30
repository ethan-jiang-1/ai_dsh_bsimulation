#!/usr/bin/env node
/**
 * Read-only intake report: what is live in `_backlog`, what a trigger would
 * re-open, and which OpenSpec changes are in flight.
 *
 *   node checks/audit/backlog.mjs [--json]
 *
 * This is a report, not a gate: `pnpm openspec:check` owns the shape rules.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot } from '../gates/index.mjs';
import { resolveChange } from '../gates/lib.mjs';
import { readCard } from '../backlog/card.mjs';

export function auditBacklog(root = repoRoot()) {
  const cards = [];
  for (const pool of ['issues', 'bugs']) {
    const dir = path.join(root, '_backlog', pool);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.md') || name === 'README.md') continue;
      const id = name.replace(/\.md$/, '');
      const data = readCard(root, id);
      if (!data) continue;
      const { header, map } = data;
      const planned = map
        ? [...map.changes, ...(map.carriedBy ? [map.carriedBy] : [])].filter((change) => !resolveChange(root, change))
        : [];
      cards.push({
        pool,
        id,
        status: header.status,
        severity: header.severity,
        fix: header.fix,
        changeCount: map?.count ?? null,
        changes: map ? map.changes.join(', ') : null,
        carriedBy: map?.carriedBy ?? null,
        pending: map?.count === 'pending',
        whyThisMany: map?.whyThisMany ?? null,
        planned,
      });
    }
  }

  const triggers = [];
  const triggerFile = path.join(root, '_backlog/triggers.md');
  if (fs.existsSync(triggerFile)) {
    for (const line of fs.readFileSync(triggerFile, 'utf8').split('\n')) {
      if (!line.trim().startsWith('|')) continue;
      const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
      if (cells.length < 5 || cells[0] === 'id' || /^[-:]+$/.test(cells[0])) continue;
      if (!/active/i.test(cells[4])) continue;
      triggers.push({ id: cells[0], deferred: cells[1], trigger: cells[2], reopen: cells[3] });
    }
  }

  const changesDir = path.join(root, 'openspec/changes');
  const changes = fs.existsSync(changesDir)
    ? fs.readdirSync(changesDir).filter((name) => name !== 'archive' && !name.startsWith('.') && fs.statSync(path.join(changesDir, name)).isDirectory())
    : [];

  // Research is one directory per thread (`_backlog/research/<slug>/README.md` is
  // the title page); candidate drafts live in the thread's `candidates/`. Report a
  // thread even when it has none, so a live thread never reads as absent.
  const researchDir = path.join(root, '_backlog/research');
  const research = fs.existsSync(researchDir)
    ? fs.readdirSync(researchDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => {
        const candidatesDir = path.join(researchDir, entry.name, 'candidates');
        const candidates = fs.existsSync(candidatesDir)
          ? fs.readdirSync(candidatesDir).filter((name) => name.endsWith('.md')).map((name) => name.replace(/\.md$/, ''))
          : [];
        return { thread: entry.name, candidates };
      })
    : [];

  return { cards, triggers, changes, research };
}

function main() {
  const report = auditBacklog();
  if (process.argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return;
  }

  process.stdout.write('Live cards\n');
  if (report.cards.length === 0) process.stdout.write('  (none)\n');
  for (const card of report.cards) {
    const state = card.pool === 'bugs' ? `${card.severity ?? '?'} ${card.status ?? '?'}` : `${card.status ?? '?'}`;
    let change;
    if (card.pool === 'bugs') change = card.fix ?? '?';
    else if (card.pending) change = `pending: ${card.whyThisMany ?? 'no reason'}`;
    else if (card.carriedBy) {
      const carrierPlanned = card.planned.includes(card.carriedBy);
      change = `carried by ${card.carriedBy}${carrierPlanned ? ' (planned)' : ''}`;
    } else if (card.changeCount === '0') change = '0 changes (direct/decision)';
    else if (card.planned.length > 0 && card.changeCount === null) change = 'no Change map';
    else {
      change = `${card.changeCount ?? '?'} change(s): ${card.changes || 'none'}`;
      if (card.planned.length > 0) change += ` · planned: ${card.planned.join(', ')}`;
    }
    const warn = /^\d+$/.test(card.changeCount ?? '') && Number(card.changeCount) > 3 ? ' [warn: >3 changes]' : '';
    process.stdout.write(`  ${card.pool.padEnd(6)} ${card.id.padEnd(46)} ${state.padEnd(26)} ${change}${warn}\n`);
  }

  process.stdout.write('\nActive triggers\n');
  if (report.triggers.length === 0) process.stdout.write('  (none)\n');
  for (const trigger of report.triggers) {
    process.stdout.write(`  ${trigger.id}  ${trigger.deferred}\n      when: ${trigger.trigger}\n      then: ${trigger.reopen}\n`);
  }

  process.stdout.write('\nActive changes\n');
  process.stdout.write(report.changes.length === 0 ? '  (none)\n' : `  ${report.changes.join('\n  ')}\n`);

  process.stdout.write('\nResearch threads\n');
  if (report.research.length === 0) process.stdout.write('  (none)\n');
  for (const thread of report.research) {
    process.stdout.write(`  ${thread.thread}  candidates: ${thread.candidates.length}\n`);
    if (thread.candidates.length > 0) {
      for (const candidate of thread.candidates) process.stdout.write(`    - ${candidate}\n`);
    }
  }
}

process.stdout.on('error', (error) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
