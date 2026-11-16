#!/usr/bin/env node
/**
 * Audit `openspec/changes/archive/STATUS.md`, the hand-written reading map of
 * the archive. The map has no generator; this check keeps it tied to the
 * directory and to `docs/decisions.md`.
 *
 * Rules:
 * - every change named in STATUS.md resolves to an archived change;
 * - every superseded/amended row has a proposal banner, and every banner has a row;
 * - the process-only list is exactly the set of archived changes with no spec delta;
 * - every D-id named as a successor resolves in docs/decisions.md;
 * - every relative link in STATUS.md resolves.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot } from '../../checks/gates/lib.mjs';
import { parseDecisionLedger } from '../../checks/gates/ledger-routing.mjs';

const STATUS_REL = 'openspec/changes/archive/STATUS.md';
const ARCHIVE_REL = 'openspec/changes/archive';

function section(text, name) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => new RegExp(`^##\\s+${name}\\b`, 'i').test(line.trim()));
  if (start < 0) return [];
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body;
}

function tableRows(lines) {
  return lines
    .filter((line) => /^\|/.test(line) && !/^\|\s*-+/.test(line))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
    .filter((cells) => cells.length >= 2 && !/^(Era|Change|Status)$/i.test(cells[0]));
}

function firstCode(text) {
  return /`([^`]+)`/.exec(text)?.[1] ?? null;
}

function changeDirs(root) {
  const dir = path.join(root, ARCHIVE_REL);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => fs.statSync(path.join(dir, name)).isDirectory())
    .sort();
}

function specDelta(dir) {
  const specs = path.join(dir, 'specs');
  if (!fs.existsSync(specs)) return false;
  return fs.readdirSync(specs, { recursive: true }).some((file) => String(file).endsWith('spec.md'));
}

function decisionIds(root) {
  const file = path.join(root, 'docs/decisions.md');
  if (!fs.existsSync(file)) return new Set();
  // History reads both tables: a successor may itself have been retired later.
  return new Set(parseDecisionLedger(fs.readFileSync(file, 'utf8')).all.map((row) => row.id));
}

/** Return the STATUS.md consistency errors for `root`; empty means consistent. */
export function statusAuditErrors(root = repoRoot()) {
  const statusFile = path.join(root, STATUS_REL);
  if (!fs.existsSync(statusFile)) return [`missing ${STATUS_REL}`];

  const errors = [];
  const text = fs.readFileSync(statusFile, 'utf8');
  const dirs = changeDirs(root);
  const dirSet = new Set(dirs);

  for (const match of text.matchAll(/`(\d{4}-\d{2}-\d{2}-[^`]+)`/g)) {
    const name = match[1];
    if (!dirSet.has(name)) errors.push(`STATUS.md names a missing change: ${name}`);
  }

  const banners = new Map();
  for (const name of dirs) {
    const proposal = path.join(root, ARCHIVE_REL, name, 'proposal.md');
    if (!fs.existsSync(proposal)) continue;
    const body = fs.readFileSync(proposal, 'utf8');
    const match = /^> \*\*Archive status:\s*([^*]+)\*\*/m.exec(body);
    if (match) banners.set(name, match[1].trim());
  }

  const rows = tableRows(section(text, 'Superseded or amended'))
    .map((cells) => ({ name: firstCode(cells[0]), successor: cells[2] ?? '' }))
    .filter((row) => row.name);
  const rowNames = new Set(rows.map((row) => row.name));

  for (const row of rows) {
    if (!banners.has(row.name)) errors.push(`superseded row has no proposal banner: ${row.name}`);
  }
  for (const name of banners.keys()) {
    if (!rowNames.has(name)) errors.push(`proposal banner has no superseded/amended row: ${name}`);
  }

  const processOnly = section(text, 'Process-only archive')
    .filter((line) => /^-\s+`/.test(line))
    .map(firstCode)
    .filter(Boolean);
  const noSpec = dirs.filter((name) => !specDelta(path.join(root, ARCHIVE_REL, name)));
  for (const name of processOnly) {
    if (!dirSet.has(name)) continue;
    if (!noSpec.includes(name)) errors.push(`process-only change has a spec delta: ${name}`);
  }
  for (const name of noSpec) {
    if (!processOnly.includes(name)) errors.push(`no-spec change is not in the process-only list: ${name}`);
  }

  const decisions = decisionIds(root);
  for (const row of rows) {
    for (const match of row.successor.matchAll(/D\d+/g)) {
      if (!decisions.has(match[0])) errors.push(`superseded row names a missing decision: ${match[0]} (${row.name})`);
    }
  }

  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    let target = match[1].trim();
    if (/^(https?:|mailto:|#)/.test(target)) continue;
    target = target.replace(/[#?].*$/, '');
    if (!target) continue;
    const resolved = path.resolve(path.dirname(statusFile), decodeURIComponent(target));
    if (!fs.existsSync(resolved)) errors.push(`STATUS.md has a broken link: ${match[1]}`);
  }

  return errors;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const errors = statusAuditErrors();
  for (const error of errors) process.stdout.write(`FAIL ${error}\n`);
  process.stdout.write(errors.length ? `status-audit: FAIL (${errors.length})\n` : 'status-audit: PASS\n');
  process.exitCode = errors.length ? 1 : 0;
}
