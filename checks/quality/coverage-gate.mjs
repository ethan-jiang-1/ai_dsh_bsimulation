import fs from 'node:fs';
import path from 'node:path';

/**
 * Coverage guard: one known-file list, a new-file floor, and a total branch
 * floor. Per-file metrics were removed: identical runs moved some files by
 * 1–12pp, so a per-file comparison was advisory noise, not a gate.
 */

const PRODUCT_PREFIX = 'packages/bizsim-pack/';
const DEFAULT_FLOOR = { lines: 90, branches: 85, functions: 90 };

function percent(hit, total) {
  if (!Number.isFinite(hit) || !Number.isFinite(total) || total <= 0) return 100;
  return Number(((hit / total) * 100).toFixed(2));
}

function metrics(record) {
  return {
    lines: percent(record.lh, record.lf),
    branches: percent(record.brh, record.brf),
    functions: percent(record.fnh, record.fnf),
  };
}

export function parseLcov(text, { prefix = PRODUCT_PREFIX } = {}) {
  const records = [];
  let current = null;
  for (const raw of String(text).split('\n')) {
    const line = raw.trim();
    if (line.startsWith('SF:')) {
      current = { file: line.slice(3).trim(), lf: 0, lh: 0, brf: 0, brh: 0, fnf: 0, fnh: 0 };
      continue;
    }
    if (!current) continue;
    if (line.startsWith('LF:')) current.lf = Number(line.slice(3)) || 0;
    else if (line.startsWith('LH:')) current.lh = Number(line.slice(3)) || 0;
    else if (line.startsWith('BRF:')) current.brf = Number(line.slice(4)) || 0;
    else if (line.startsWith('BRH:')) current.brh = Number(line.slice(4)) || 0;
    else if (line.startsWith('FNF:')) current.fnf = Number(line.slice(4)) || 0;
    else if (line.startsWith('FNH:')) current.fnh = Number(line.slice(4)) || 0;
    else if (line === 'end_of_record') {
      if (current.file.startsWith(prefix)) records.push(current);
      current = null;
    }
  }
  return records;
}

export function coverageProblems(records, baseline, { newFileFloor = null, productFiles = [] } = {}) {
  const errors = [];
  const floor = newFileFloor ?? baseline?.newFileFloor ?? DEFAULT_FLOOR;
  const known = new Set(Array.isArray(baseline?.files) ? baseline.files : []);
  const byFile = new Map(records.map((record) => [record.file, metrics(record)]));

  for (const file of productFiles) {
    if (!byFile.has(file)) {
      byFile.set(file, { lines: 0, branches: 0, functions: 0 });
    }
  }

  for (const [file, current] of byFile) {
    if (known.has(file)) continue; // existing debt: the total floor is the guard
    for (const key of ['lines', 'branches', 'functions']) {
      if (Number.isFinite(floor[key]) && current[key] < floor[key]) {
        errors.push(`${file}: new file ${key} coverage ${current[key]}% is below ${floor[key]}%`);
      }
    }
  }

  for (const file of known) {
    if (!productFiles.includes(file)) errors.push(`${file}: baseline entry is not a product file`);
    else if (!records.some((record) => record.file === file)) {
      errors.push(`${file}: baseline file has no coverage record`);
    }
  }

  // Node truncates a decimal --test-coverage-branches (85.5 runs as 85), so the
  // precise total branch ratchet lives here.
  if (Number.isFinite(baseline?.branchFloor)) {
    const totals = records.reduce((sum, record) => ({ hit: sum.hit + record.brh, total: sum.total + record.brf }), { hit: 0, total: 0 });
    if (totals.total > 0) {
      const pct = Number(((totals.hit / totals.total) * 100).toFixed(2));
      if (pct < baseline.branchFloor) {
        errors.push(`total branch coverage ${pct}% is below floor ${baseline.branchFloor}%`);
      }
    }
  }
  return errors.sort();
}

export function baselineFrom(files, previous = {}) {
  return {
    branchFloor: Number.isFinite(previous.branchFloor) ? previous.branchFloor : 85.5,
    newFileFloor: previous.newFileFloor ?? DEFAULT_FLOOR,
    files: [...new Set(files)].sort(),
  };
}

export function readBaseline(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function checkCoverage({ lcovFile, baselineFile = null, productFiles = [] } = {}) {
  if (!fs.existsSync(lcovFile)) return { ok: false, errors: [`coverage: missing lcov report: ${lcovFile}`] };
  const records = parseLcov(fs.readFileSync(lcovFile, 'utf8'));
  if (records.length === 0) return { ok: false, errors: ['coverage: no product files in the lcov report'] };
  if (!baselineFile || !fs.existsSync(baselineFile)) {
    return { ok: false, errors: [`coverage: missing baseline: ${baselineFile ?? '(none)'}`] };
  }
  const baseline = readBaseline(baselineFile);
  const errors = coverageProblems(records, baseline, { productFiles });
  return { ok: errors.length === 0, errors, files: records.length };
}
