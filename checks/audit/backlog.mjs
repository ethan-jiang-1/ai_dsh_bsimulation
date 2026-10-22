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

function head(text) {
  return text.split('\n').slice(0, 6).join('\n');
}

function pick(text, pattern) {
  return text.match(pattern)?.[1]?.trim() ?? null;
}

function changeExists(root, id) {
  return fs.existsSync(path.join(root, 'openspec/changes', id))
    || fs.existsSync(path.join(root, 'openspec/changes/archive', id));
}

function namedChanges(value) {
  if (!value) return [];
  const backticked = value.match(/`([^`]+)`/g);
  const tokens = backticked
    ? backticked.map((token) => token.slice(1, -1))
    : String(value).split(',').map((token) => token.trim().replaceAll('`', ''));
  return tokens.filter((token) => token && !/^none$/i.test(token));
}

export function auditBacklog(root = repoRoot()) {
  const cards = [];
  for (const pool of ['issues', 'bugs']) {
    const dir = path.join(root, '_backlog', pool);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.md') || name === 'README.md') continue;
      const text = fs.readFileSync(path.join(dir, name), 'utf8');
      const top = head(text);
      const changes = pick(text, /^[-*]\s*changes:\s*([^\n]+)/m);
      cards.push({
        pool,
        id: name.replace(/\.md$/, ''),
        status: pick(top, /状态:\s*([^|\n]+)/),
        graduation: pick(top, /毕业门:\s*([^|\n]+)/),
        severity: pick(top, /严重级别:\s*([^|\n]+)/),
        fix: pick(top, /修复:\s*([^|\n]+)/),
        changeCount: pick(text, /change_count:\s*([^|\n]+)/),
        changes,
        planned: namedChanges(changes).filter((id) => !changeExists(root, id)),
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

  const programsDir = path.join(root, '_backlog/research/programs');
  const research = fs.existsSync(programsDir)
    ? fs.readdirSync(programsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => {
        const candidatesDir = path.join(programsDir, entry.name, 'candidates');
        const candidates = fs.existsSync(candidatesDir)
          ? fs.readdirSync(candidatesDir).filter((name) => name.endsWith('.md')).map((name) => name.replace(/\.md$/, ''))
          : [];
        return { program: entry.name, candidates };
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
    const state = card.pool === 'bugs' ? `${card.severity ?? '?'} ${card.status ?? '?'}` : `${card.status ?? '?'} · 毕业门 ${card.graduation ?? '?'}`;
    const change = card.pool === 'bugs'
      ? card.fix ?? '?'
      : card.planned.length > 0
        ? `planned: ${card.planned.join(', ')} (no change dir yet)`
        : `${card.changeCount ?? '?'} change(s): ${card.changes ?? '?'}`;
    process.stdout.write(`  ${card.pool.padEnd(6)} ${card.id.padEnd(46)} ${state.padEnd(26)} ${change}\n`);
  }

  process.stdout.write('\nActive triggers\n');
  if (report.triggers.length === 0) process.stdout.write('  (none)\n');
  for (const trigger of report.triggers) {
    process.stdout.write(`  ${trigger.id}  ${trigger.deferred}\n      when: ${trigger.trigger}\n      then: ${trigger.reopen}\n`);
  }

  process.stdout.write('\nActive changes\n');
  process.stdout.write(report.changes.length === 0 ? '  (none)\n' : `  ${report.changes.join('\n  ')}\n`);

  process.stdout.write('\nResearch programs\n');
  if (report.research.length === 0) process.stdout.write('  (none)\n');
  for (const program of report.research) {
    process.stdout.write(`  ${program.program}  candidates: ${program.candidates.length}\n`);
    if (program.candidates.length > 0) {
      for (const candidate of program.candidates) process.stdout.write(`    - ${candidate}\n`);
    }
  }
}

process.stdout.on('error', (error) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
