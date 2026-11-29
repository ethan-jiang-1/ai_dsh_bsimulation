import fs from 'node:fs';
import path from 'node:path';

/**
 * Coverage guard v3: the per-file ledger counts **uncovered lines**, not a
 * percentage.
 *
 * Measured on identical runs: line-coverage sets differed by 2 lines and branch
 * sets by 223 entries, while the total branch number moved ~0.15pp. Percentage
 * floors per file therefore flake (a 1–12pp swing was already observed once and
 * is why the ratchet was removed); a line-count ledger does not. Each product
 * file records the maximum number of uncovered lines it may have, plus a small
 * allowance for the observed 2-line jitter. A test that stops covering more than
 * the allowance is a new gap and fails, naming the lines.
 *
 * Total branch coverage stays as the branch pressure (host and client).
 *
 * Shape:
 * {
 *   format: 3,
 *   branchFloor: 85.5,
 *   clientBranchFloor: 66,
 *   lineAllowance: 2,
 *   clientLineAllowance: 5,
 *   files: { "<path>": { maxUncovered: N, ignore?: { lines: [N], reason, remove } } },
 *   client: { files: { "<path>": { maxUncovered: N } } },
 *   exempt: { "<path>": { reason, remove } }
 * }
 */
const PRODUCT_PREFIX = 'packages/bizsim-pack/';
export const LINE_ALLOWANCE = 2;
export const CLIENT_LINE_ALLOWANCE = 5;

function percent(hit, total) {
  if (!Number.isFinite(hit) || !Number.isFinite(total) || total <= 0) return 100;
  return Number(((hit / total) * 100).toFixed(2));
}

export function parseLcov(text, { prefix = PRODUCT_PREFIX } = {}) {
  const records = [];
  let current = null;
  for (const raw of String(text).split('\n')) {
    const line = raw.trim();
    if (line.startsWith('SF:')) {
      current = { file: line.slice(3).trim(), lf: 0, lh: 0, brf: 0, brh: 0, fnf: 0, fnh: 0, uncoveredLines: [] };
      continue;
    }
    if (!current) continue;
    if (line.startsWith('LF:')) current.lf = Number(line.slice(3)) || 0;
    else if (line.startsWith('LH:')) current.lh = Number(line.slice(3)) || 0;
    else if (line.startsWith('BRF:')) current.brf = Number(line.slice(4)) || 0;
    else if (line.startsWith('BRH:')) current.brh = Number(line.slice(4)) || 0;
    else if (line.startsWith('FNF:')) current.fnf = Number(line.slice(4)) || 0;
    else if (line.startsWith('FNH:')) current.fnh = Number(line.slice(4)) || 0;
    else if (line.startsWith('DA:')) {
      const [lineNo, count] = line.slice(3).split(',');
      if (count === '0') current.uncoveredLines.push(Number(lineNo));
    } else if (line === 'end_of_record') {
      if (current.file.startsWith(prefix)) records.push(current);
      current = null;
    }
  }
  return records;
}

function scopeEntries(baseline, scope) {
  if (!baseline || baseline.format !== 3) return null;
  return scope === 'client' ? baseline.client?.files ?? {} : baseline.files ?? {};
}

function totalBranch(records) {
  const totals = records.reduce((sum, record) => ({ hit: sum.hit + record.brh, total: sum.total + record.brf }), { hit: 0, total: 0 });
  return totals.total > 0 ? Number(((totals.hit / totals.total) * 100).toFixed(2)) : 100;
}

function lineLabel(lines) {
  const head = lines.slice(0, 8).join(', ');
  return lines.length > 8 ? `${head}, … (${lines.length} total)` : head;
}

/**
 * A reviewed dead-line list: a line V8 attributes to the if-body in some runs
 * and not others (the same file reported DA:157,319 once and DA:157,0 the next)
 * would otherwise flip the count at the ledger boundary. An ignored line still
 * needs a reason and a removal condition, and any other uncovered line still
 * counts against `maxUncovered`, so this is not a budget.
 */
function ignoreConfig(file, entry, errors) {
  const ignore = entry?.ignore;
  if (!ignore) return new Set();
  const lines = Array.isArray(ignore.lines) ? ignore.lines : [];
  if (lines.length === 0) {
    errors.push(`${file}: ignore needs a non-empty lines array`);
    return new Set();
  }
  if (lines.some((line) => !Number.isInteger(line) || line <= 0)) {
    errors.push(`${file}: ignore lines must be positive integers`);
  }
  if (new Set(lines).size !== lines.length) errors.push(`${file}: ignore lines must be unique`);
  if (!String(ignore.reason ?? '').trim()) errors.push(`${file}: ignore needs a reason`);
  if (!String(ignore.remove ?? '').trim()) errors.push(`${file}: ignore needs a removal condition`);
  return new Set(lines.filter((line) => Number.isInteger(line) && line > 0));
}

export function coverageProblems(records, baseline, { productFiles = [], scope = 'files' } = {}) {
  const errors = [];
  if (!baseline || baseline.format !== 3) {
    return ['coverage baseline is not format 3; run `pnpm coverage:gate --update`'];
  }
  const entries = scopeEntries(baseline, scope);
  if (entries === null) return [`coverage baseline has no ${scope === 'client' ? 'client' : ''} entries`];
  const exempt = baseline.exempt ?? {};
  const allowance = scope === 'client' ? baseline.clientLineAllowance ?? CLIENT_LINE_ALLOWANCE : baseline.lineAllowance ?? LINE_ALLOWANCE;
  const byFile = new Map(records.map((record) => [record.file, record]));

  for (const file of productFiles) {
    if (exempt[file]) continue;
    const record = byFile.get(file);
    if (!record) {
      errors.push(`${file}: no coverage record`);
      continue;
    }
    const target = entries[file];
    if (!target) {
      const uncovered = record.uncoveredLines;
      if (uncovered.length > 0) {
        errors.push(`${file}: new file has ${uncovered.length} uncovered line(s) (${lineLabel(uncovered)}); run \`pnpm coverage:gate --update\` and review the ledger`);
      }
      continue;
    }
    if (!Number.isInteger(target.maxUncovered) || target.maxUncovered < 0) {
      errors.push(`${file}: ledger needs a non-negative maxUncovered`);
      continue;
    }
    const ignored = ignoreConfig(file, target, errors);
    const uncovered = record.uncoveredLines.filter((line) => !ignored.has(line));
    if (uncovered.length > target.maxUncovered) {
      errors.push(`${file}: ${uncovered.length} uncovered line(s) exceed the ledger's ${target.maxUncovered} (${lineLabel(uncovered)})`);
    }
  }

  for (const file of Object.keys(entries)) {
    if (!productFiles.includes(file)) errors.push(`${file}: baseline entry is not a product file`);
  }
  for (const [file, entry] of Object.entries(exempt)) {
    if (!productFiles.includes(file)) errors.push(`${file}: exemption is not a product file`);
    if (!String(entry?.reason ?? '').trim()) errors.push(`${file}: exemption needs a reason`);
    if (!String(entry?.remove ?? '').trim()) errors.push(`${file}: exemption needs a removal condition`);
    if (entries[file]) errors.push(`${file}: cannot be exempt and measured at once`);
  }

  const scoped = productFiles.length > 0
    ? records.filter((record) => productFiles.includes(record.file))
    : records;
  const branchFloor = scope === 'client' ? baseline.clientBranchFloor : baseline.branchFloor;
  if (Number.isFinite(branchFloor)) {
    const total = totalBranch(scoped);
    if (total < branchFloor) errors.push(`total branch coverage ${total}% is below floor ${branchFloor}%`);
  }
  return errors.sort();
}

/**
 * Build the ledger from the current lcov. `maxUncovered` only ratchets down:
 * maxUncovered = min(previous, observed + allowance).
 */
export function baselineFrom(records, previous = {}, { scope = 'files', allowance = null, productFiles = null } = {}) {
  const prior = scope === 'client' ? previous.client?.files ?? {} : previous.files ?? {};
  const allow = allowance ?? (scope === 'client' ? previous.clientLineAllowance ?? CLIENT_LINE_ALLOWANCE : previous.lineAllowance ?? LINE_ALLOWANCE);
  const scoped = Array.isArray(productFiles) && productFiles.length > 0
    ? records.filter((record) => productFiles.includes(record.file))
    : records;
  const files = {};
  for (const record of scoped) {
    const old = prior[record.file] ?? {};
    const observed = record.uncoveredLines.length;
    files[record.file] = {
      maxUncovered: Math.min(old.maxUncovered ?? Infinity, observed + allow),
      ...(old.ignore ? { ignore: old.ignore } : {}),
    };
  }
  return {
    format: 3,
    branchFloor: previous.branchFloor ?? 85.5,
    clientBranchFloor: previous.clientBranchFloor ?? 66,
    lineAllowance: previous.lineAllowance ?? LINE_ALLOWANCE,
    clientLineAllowance: previous.clientLineAllowance ?? CLIENT_LINE_ALLOWANCE,
    files: scope === 'client' ? previous.files ?? {} : files,
    client: scope === 'client' ? { files } : previous.client ?? { files: {} },
    exempt: previous.exempt ?? {},
  };
}

export function readBaseline(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function checkCoverage({ lcovFile, baselineFile = null, productFiles = [], scope = 'files' } = {}) {
  if (!fs.existsSync(lcovFile)) return { ok: false, errors: [`coverage: missing lcov report: ${lcovFile}`] };
  const records = parseLcov(fs.readFileSync(lcovFile, 'utf8'));
  if (records.length === 0) return { ok: false, errors: ['coverage: no product files in the lcov report'] };
  if (!baselineFile || !fs.existsSync(baselineFile)) {
    return { ok: false, errors: [`coverage: missing baseline: ${baselineFile ?? '(none)'}`] };
  }
  const baseline = readBaseline(baselineFile);
  const errors = coverageProblems(records, baseline, { productFiles, scope });
  const scopedCount = productFiles.length > 0
    ? records.filter((record) => productFiles.includes(record.file)).length
    : records.length;
  return { ok: errors.length === 0, errors, files: scopedCount };
}
