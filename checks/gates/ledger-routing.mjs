import fs from 'node:fs';
import path from 'node:path';
import { exists, repoRoot } from './lib.mjs';

/**
 * One parser for `docs/reference/decisions.md`, shared by the gate, the change gate, the
 * STATUS audit, and the archive index. The ledger is a routing table, not a
 * rationale store: two three-column tables, one row per `D-*`, one anchor and
 * one resolvable home per row. Keeping the parse here means a table split
 * cannot be read two ways.
 */
export const ACTIVE_HEADING = 'Active decisions';
export const RETIRED_HEADING = 'Superseded / Void';
export const MAX_CELL = 160;
export const MAX_BYTES = 20_480;
export const TARGET_BYTES = 15_360;
const MAX_PROSE = 12;
const ANCHOR = /^<a id="d(\d+)"><\/a>D(\d+)$/;
const HEADERS = {
  active: ['ID', 'One-line decision', 'Home'],
  retired: ['ID', 'Retired decision', 'Superseded by / Home'],
};

/** Split a GFM row on unescaped pipes; `\|` stays inside one cell. */
export function splitLedgerRow(line) {
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, '');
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

function linkTargets(cell) {
  return [...String(cell).matchAll(/\[[^\]]*\]\(([^)]+)\)/g)].map((match) => match[1].trim());
}

/** Parse both decision tables. Pure: no filesystem access. */
export function parseDecisionLedger(text) {
  const lines = String(text ?? '').split('\n');
  const sections = { active: [], retired: [] };
  let current = null;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const heading = /^##\s+(.+?)\s*$/.exec(line);
    if (heading) {
      const name = heading[1].trim();
      current = name === ACTIVE_HEADING ? 'active' : name === RETIRED_HEADING ? 'retired' : null;
      continue;
    }
    if (!current || !line.trim().startsWith('|')) continue;
    const cells = splitLedgerRow(line);
    const match = ANCHOR.exec(cells[0] ?? '');
    if (!match || match[1] !== match[2]) continue;
    sections[current].push({
      id: `D${match[2]}`,
      num: Number(match[2]),
      anchor: match[1],
      section: current,
      cells,
      decision: cells[1] ?? '',
      home: cells[2] ?? '',
      line: index + 1,
      text: line,
    });
  }
  const all = [...sections.active, ...sections.retired].sort((a, b) => a.num - b.num);
  return {
    active: sections.active,
    retired: sections.retired,
    all,
    byId: new Map(all.map((row) => [row.id, row])),
  };
}

function sectionLines(lines, name) {
  const start = lines.findIndex((line) => new RegExp(`^##\\s+${name.replace(/[/]/g, '\\/')}\\s*$`).test(line.trim()));
  if (start < 0) return null;
  const body = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^##\s+/.test(lines[index])) break;
    body.push(lines[index]);
  }
  return body;
}

function tableCells(line) {
  return splitLedgerRow(line);
}

function isSeparator(cells) {
  return cells.length === 3 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function isRealHome(cell, dir) {
  for (const target of linkTargets(cell)) {
    const raw = target.split('#')[0];
    if (!raw || /^(https?:|mailto:)/.test(raw)) continue;
    if (exists(path.resolve(dir, raw))) return true;
  }
  return false;
}

/**
 * Mechanical checks for the routing ledger. Returns `{ok, errors, warnings}` like
 * every other gate. `root` is injectable so the negative suite can build a tiny tree.
 */
export function checkLedgerRouting(root = repoRoot()) {
  const file = path.join(root, 'docs/reference/decisions.md');
  if (!exists(file)) return { ok: false, errors: ['docs/reference/decisions.md is missing'] };
  const text = fs.readFileSync(file, 'utf8');
  const dir = path.dirname(file);
  const errors = [];
  const lines = text.split('\n');

  const warnings = [];
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes > MAX_BYTES) errors.push(`docs/reference/decisions.md is ${bytes} bytes; the routing cap is ${MAX_BYTES}`);
  else if (bytes > TARGET_BYTES) warnings.push(`docs/reference/decisions.md is ${bytes} bytes; above the 15,360 target, under the ${MAX_BYTES} hard cap`);

  if (!/^(?:\s*>?\s*)Read when:/m.test(lines.slice(0, 8).join('\n'))) {
    errors.push('docs/reference/decisions.md lost its leading `> Read when:` line');
  }

  const headings = lines
    .map((line) => /^##\s+(.+?)\s*$/.exec(line))
    .filter(Boolean)
    .map((match) => match[1].trim());
  const count = (name) => headings.filter((heading) => heading === name).length;
  for (const [label, name] of [['Active decisions', ACTIVE_HEADING], ['Superseded / Void', RETIRED_HEADING]]) {
    if (count(name) !== 1) errors.push(`docs/reference/decisions.md must contain exactly one '## ${label}' heading (found ${count(name)})`);
  }
  if (count('See also') !== 1) errors.push(`docs/reference/decisions.md must contain exactly one '## See also' heading (found ${count('See also')})`);
  else if (headings[headings.length - 1] !== 'See also') errors.push('docs/reference/decisions.md must end with the single `## See also` section');

  const ledger = parseDecisionLedger(text);
  if (ledger.all.length === 0) errors.push('docs/reference/decisions.md has no anchored decision rows (expected `<a id="dN"></a>DN`)');

  // Exactly two decision tables: a third table under another heading would be a
  // second, unchecked route. Count the ID headers and every anchored D row.
  const idHeaders = lines.filter((line) => /^\|\s*ID\s*\|/.test(line.trim()));
  if (idHeaders.length !== 2) errors.push(`docs/reference/decisions.md must have exactly 2 decision table headers; found ${idHeaders.length}`);
  const anchoredRows = lines.filter((line) => /^\|\s*<a id="d\d+"><\/a>D\d+\s*\|/.test(line.trim()));
  if (anchoredRows.length !== ledger.all.length) {
    errors.push(`docs/reference/decisions.md has ${anchoredRows.length - ledger.all.length} decision row(s) outside the two routing tables`);
  }
  // A decision row anywhere must carry the route anchor; an unanchored `| Dn |`
  // row is a second, unreadable table even when its header is not `| ID |`.
  for (const [index, line] of lines.entries()) {
    if (/^\|\s*D\d+\s*\|/.test(line.trim())) {
      errors.push(`line ${index + 1}: decision row without <a id="dN"></a>DN anchor`);
    }
  }
  const seeAlsoIndex = lines.findIndex((line) => /^##\s+See also\s*$/.test(line.trim()));
  if (seeAlsoIndex >= 0 && lines.slice(seeAlsoIndex + 1).some((line) => line.trim().startsWith('|'))) {
    errors.push('docs/reference/decisions.md has table rows after `## See also`');
  }

  for (const [section, name] of [['active', ACTIVE_HEADING], ['retired', RETIRED_HEADING]]) {
    const body = sectionLines(lines, name);
    if (body === null) continue;
    const table = body.filter((line) => line.trim().startsWith('|'));
    if (table.length === 0) {
      errors.push(`'## ${name}' has no table`);
      continue;
    }
    const header = tableCells(table[0]);
    if (JSON.stringify(header) !== JSON.stringify(HEADERS[section])) {
      errors.push(`'## ${name}' header must be | ${HEADERS[section].join(' | ')} |`);
    }
    if (table.length < 2 || !isSeparator(tableCells(table[1]))) {
      errors.push(`'## ${name}' must have a three-column separator row`);
    }
    let started = false;
    let interrupted = false;
    const tableStart = body.findIndex((line) => line.trim().startsWith('|'));
    for (const line of body) {
      const rowLine = line.trim().startsWith('|');
      if (rowLine) {
        if (!started) started = true;
        else if (interrupted) {
          errors.push(`'## ${name}' has a second table row block after a non-table line`);
          interrupted = false;
        }
      } else if (started) {
        // A blank line also ends a GFM table; the next row renders as prose.
        interrupted = true;
      }
    }
    for (let offset = tableStart + 2; offset < body.length; offset += 1) {
      const line = body[offset];
      if (!line.trim().startsWith('|')) continue;
      const cells = tableCells(line);
      const match = ANCHOR.exec(cells[0] ?? '');
      if (!match || match[1] !== match[2]) {
        errors.push(`'## ${name}' has a row whose first cell is not <a id="dN"></a>DN: ${line.trim().slice(0, 60)}`);
      }
    }
    for (const row of ledger[section]) {
      const cells = row.cells;
      if (cells.length !== 3) {
        errors.push(`${row.id} has ${cells.length} cells; the routing table must have 3`);
        continue;
      }
      const anchor = ANCHOR.exec(cells[0] ?? '');
      if (!anchor) errors.push(`${row.id} first cell must be <a id="d${row.num}"></a>D${row.num}`);
      else if (Number(anchor[1]) !== row.num || Number(anchor[2]) !== row.num) {
        errors.push(`${row.id} anchor and D id disagree`);
      }
      const summary = cells[1] ?? '';
      if (!summary.trim()) errors.push(`${row.id} has an empty summary`);
      if ([...summary].length > MAX_CELL) errors.push(`${row.id} summary is ${[...summary].length} characters; the cap is ${MAX_CELL}`);
      if (!isRealHome(cells[2] ?? '', dir)) errors.push(`${row.id} has no resolvable relative link in its home cell`);
      if (section === 'active' && /superseded by|is void|void:|~~/i.test(row.text)) {
        errors.push(`${row.id} is in Active but carries a retirement marker (superseded by / is void / void: / ~~)`);
      }
      if (section === 'retired') {
        const anchors = [...(cells[2] ?? '').matchAll(/\]\(#(d\d+)\)/gi)].map((match) => match[1].toUpperCase());
        if (anchors.length === 0 && !/\bvoid:/i.test(cells[2] ?? '')) {
          errors.push(`${row.id} is retired but names no #dM successor and no void:`);
        }
        for (const id of anchors) {
          if (!ledger.byId.has(id)) errors.push(`${row.id} names missing successor ${id}`);
        }
      }
    }
  }

  const seen = new Map();
  for (const row of ledger.all) {
    if (seen.has(row.id)) errors.push(`duplicate decision id ${row.id}`);
    seen.set(row.id, row);
  }
  const numbers = [...seen.keys()].map((id) => Number(id.slice(1))).sort((a, b) => a - b);
  if (numbers.length > 0) {
    const max = numbers[numbers.length - 1];
    const expected = Array.from({ length: max }, (_, index) => index + 1);
    if (numbers[0] !== 1) errors.push(`decision ids start at D${numbers[0]}; they must start at D1`);
    const missing = expected.filter((number) => !numbers.includes(number));
    if (missing.length > 0) errors.push(`decision ids are not contiguous; missing ${missing.map((number) => `D${number}`).join(', ')}`);
  }
  for (const [section, rows] of [['Active', ledger.active], ['Superseded / Void', ledger.retired]]) {
    const nums = rows.map((row) => row.num);
    if (nums.some((number, index) => index > 0 && number <= nums[index - 1])) {
      errors.push(`${section} rows are not in ascending D order`);
    }
  }

  let prose = 0;
  for (const [index, line] of lines.entries()) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('|') || /^#{1,6}\s+/.test(trimmed) || trimmed.startsWith('<!--')) continue;
    prose += 1;
    if (/^-\s+\*\*D\d+\*\*/.test(trimmed)) errors.push(`line ${index + 1}: tail decision patch ${trimmed.match(/\*\*(D\d+)\*\*/)?.[1] ?? ''} is not allowed; move the row into a table`);
  }
  if (prose > MAX_PROSE) errors.push(`docs/reference/decisions.md has ${prose} prose lines outside tables; the budget is ${MAX_PROSE}`);

  return { ok: errors.length === 0, errors, warnings };
}
