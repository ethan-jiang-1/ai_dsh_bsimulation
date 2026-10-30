#!/usr/bin/env node
/**
 * Close one change through the repository gate, the OpenSpec archive, the
 * generated archive index, and (optionally) the owning backlog card.
 *
 *   node checks/openspec/archive-change.mjs <change-id> [--skip-specs] \
 *     [--issue <card-id>] [--close]
 *
 * `--issue` only links the card; `--close` archives the card after the last
 * named change exists. When the archived change is superseded, process-only, or
 * load-bearing, update `openspec/changes/archive/STATUS.md`; the closeout prints
 * a reminder when the map drifts and `pnpm openspec:check` audits it. The raw `openspec archive` command remains available as
 * the escape hatch, but it does not run `pnpm openspec:check`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { repoRoot } from '../gates/lib.mjs';
import { checkOpenSpec, resolveCli } from '../gates/openspec.mjs';
import { renderArchiveIndex } from './archive-index.mjs';
import { statusAuditErrors } from './status-audit.mjs';
import { findCard, linkCard, moveCard } from '../backlog/move.mjs';
import { resolveChange } from '../gates/lib.mjs';

function namedChanges(card) {
  const text = fs.readFileSync(card.file, 'utf8');
  const value = text.match(/^[-*]\s*changes:\s*(.*)$/m)?.[1] ?? '';
  const tokens = value.match(/`[^`]+`/g);
  return (tokens ?? value.split(','))
    .map((token) => token.replaceAll('`', '').trim())
    .filter((token) => token && !/^none(?:\s*:|$)/i.test(token) && token.toLowerCase() !== 'n/a');
}

function defaultArchive(root, id, { skipSpecs = false } = {}) {
  const args = ['archive', id, '--yes'];
  if (skipSpecs) args.push('--skip-specs');
  execFileSync(resolveCli(root), args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
}

function defaultIndex(root) {
  fs.writeFileSync(path.join(root, 'openspec/changes/archive/INDEX.md'), renderArchiveIndex(root), 'utf8');
}

/** The active change's own closeout must be complete before the rename. */
function assertNoOpenTasks(root, id) {
  const file = path.join(root, 'openspec/changes', id, 'tasks.md');
  if (!fs.existsSync(file)) throw new Error(`cannot archive ${id}: missing tasks.md`);
  const open = fs.readFileSync(file, 'utf8').split('\n').filter((line) => /^\s*-\s*\[ \]/.test(line));
  if (open.length > 0) throw new Error(`cannot archive ${id}: ${open.length} open task box(es)`);
}

export function closeout(root, {
  id,
  skipSpecs = false,
  issue = null,
  close = false,
  date = new Date().toISOString().slice(0, 10),
  gateFn = checkOpenSpec,
  archiveFn = defaultArchive,
  indexFn = defaultIndex,
} = {}) {
  if (!id) throw new Error('missing change id');
  if (close && !issue) throw new Error('--close needs --issue <card-id>');
  const card = issue ? findCard(root, issue) : null;
  if (issue && !card) throw new Error(`card not found: ${issue}`);

  // Refuse a destructive archive when the requested close can never complete.
  if (close) {
    const missing = namedChanges(card).filter((change) => !resolveChange(root, change));
    if (missing.length > 0) throw new Error(`cannot close ${issue}: change not found: ${missing.join(', ')}`);
  }

  const gate = gateFn(root);
  if (!gate.ok) throw new Error(`repository gate failed: ${(gate.errors ?? []).join('; ')}`);

  assertNoOpenTasks(root, id);
  archiveFn(root, id, { skipSpecs });
  indexFn(root);

  const statusFile = path.join(root, 'openspec/changes/archive/STATUS.md');
  if (fs.existsSync(statusFile)) {
    const gaps = statusAuditErrors(root);
    if (gaps.length > 0) {
      process.stderr.write(`archive status: update openspec/changes/archive/STATUS.md — ${gaps.join('; ')}\n`);
    }
  }

  if (issue) {
    if (close) {
      const status = card.pool === 'bugs' ? '已修' : '已结';
      moveCard(root, { id: issue, status, change: id, archive: true, date });
    } else {
      linkCard(root, { id: issue, change: id, date });
    }
  }
  return { id, issue, closed: Boolean(close) };
}

function main() {
  const [id, ...rest] = process.argv.slice(2);
  const flag = (name) => {
    const index = rest.indexOf(name);
    return index >= 0 ? rest[index + 1] ?? null : null;
  };
  if (!id || id.startsWith('-')) {
    console.error('usage: node checks/openspec/archive-change.mjs <change-id> [--skip-specs] [--issue <card-id>] [--close]');
    process.exit(2);
  }
  try {
    const result = closeout(repoRoot(), {
      id,
      skipSpecs: rest.includes('--skip-specs'),
      issue: flag('--issue'),
      close: rest.includes('--close'),
    });
    process.stdout.write(`archived ${result.id}${result.issue ? `; card ${result.issue} ${result.closed ? 'closed' : 'linked'}` : ''}\n`);
  } catch (error) {
    process.stderr.write(`openspec:archive: ${error.message}\n`);
    process.exitCode = 2;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
