#!/usr/bin/env node
/**
 * Read-only defect escape attribution analyzer over `_backlog/_archive/bugs/`
 * and active `_backlog/bugs/`.
 *
 *   node probes/analyze/escape-rate.mjs [--days <N>] [--now YYYY-MM-DD] [--json]
 *
 * This is a `show` report, not a repository gate: it writes nothing to disk and
 * exits 0 unless CLI arguments are malformed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localDate, repoRoot } from '../../checks/gates/lib.mjs';
import { assignLane } from '../../checks/test/lanes.mjs';
import { parseHeader, permanentRegression, permanentRegressionFiles, section } from '../../tools/backlog/card.mjs';
import { parseFrontmatter } from '../../tools/backlog/frontmatter.mjs';

const DEFAULT_DAYS = 30;
const SEVERITY_ORDER = ['P0', 'P1', 'P2', 'P3', 'unknown'];
const FAMILY_LEDGER_REL = 'probes/analyze/defect-families.json';

function loadFamilyLedger(root) {
  const file = path.join(root, FAMILY_LEDGER_REL);
  if (!fs.existsSync(file)) return { families: {}, bugs: {} };
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  return {
    families: parsed?.families && typeof parsed.families === 'object' ? parsed.families : {},
    bugs: parsed?.bugs && typeof parsed.bugs === 'object' ? parsed.bugs : {},
  };
}

function resolveFamily(raw, bugId, ledger) {
  const value = String(raw ?? '').replaceAll('`', '').trim();
  if (value && !/^<.*>$/.test(value) && !['none', 'unassigned', 'null'].includes(value.toLowerCase())) {
    return value;
  }
  const key = bugId.match(/^(BUG-\d+)/)?.[1];
  if (key && typeof ledger.bugs[key] === 'string' && ledger.bugs[key].trim()) {
    return ledger.bugs[key].trim();
  }
  return 'unmapped';
}

function normalizeSeverity(raw) {
  const value = String(raw ?? '').trim().toUpperCase();
  if (value === 'P0' || value === 'P1' || value === 'P2' || value === 'P3') return value;
  return 'unknown';
}

function normalizeDate(raw) {
  const match = String(raw ?? '').match(/\b(\d{4}-\d{2}-\d{2})\b/);
  return match ? match[1] : null;
}

function dayDiff(fromIso, toIso) {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.floor((b - a) / 86_400_000);
}

const LANE_PRIORITY = ['wholeClient', 'entry', 'mutant', 'e2e', 'checks', 'spec', 'other', 'direct', 'untagged'];

function classifyFileLane(file) {
  const normalized = String(file ?? '').replaceAll('\\', '/').replace(/^\.\//, '');
  if (!normalized) return 'untagged';
  if (/\.vitest\.ts$/i.test(normalized)) return 'wholeClient';
  if (normalized === 'probes/e2e/dom-replay.mjs') return 'entry';
  const assigned = assignLane(normalized);
  if (assigned.lane) return assigned.lane.id;
  if (/^checks\/mutants\//.test(normalized)) return 'mutant';
  return 'other';
}

function classifyLane(regression, files = []) {
  const candidates = [];
  if (regression?.direct) candidates.push('direct');
  else if (regression?.file) candidates.push(classifyFileLane(regression.file));
  for (const file of files) candidates.push(classifyFileLane(file));
  if (candidates.length === 0) return 'untagged';
  let best = 'untagged';
  let bestRank = LANE_PRIORITY.indexOf(best);
  for (const lane of candidates) {
    const rank = LANE_PRIORITY.indexOf(lane);
    if (rank >= 0 && rank < bestRank) {
      best = lane;
      bestRank = rank;
    }
  }
  return best;
}

function regressionPrefix(regression) {
  if (!regression || regression.direct || !regression.file) return null;
  const parts = String(regression.file).replaceAll('\\', '/').replace(/^\.\//, '').split('/');
  if (parts.length >= 3 && parts[0] === 'tests' && parts[1] === 'lib') return parts.slice(0, 3).join('/');
  if (parts.length >= 2) return parts.slice(0, 2).join('/');
  return parts[0] || null;
}

function classifyBarrier(shouldRedText) {
  const text = String(shouldRedText ?? '').trim();
  if (!text) return 'unattributed';
  if (/symlink|escap|contain|realpath|路径|越界|符号链接/i.test(text)) return 'containment-and-fs';
  if (/cordis|inject|client|slot|ui|browser|dom|render|react|cockpit/i.test(text)) return 'client-and-host-ui';
  if (/gate|schema|grammar|parser|document|check:|validator|门禁|契约/i.test(text)) return 'gates-and-contracts';
  if (/cli|bsim|e2e|spawn|argv|exit|command/i.test(text)) return 'cli-and-e2e';
  if (/session|host|workspace|lock|race|async|并发|竞态|宿主/i.test(text)) return 'host-state-and-concurrency';
  return 'test-blindspot-other';
}

function hasNonEmptySection(text, name) {
  const body = section(text, name);
  if (!body) return false;
  return body.split('\n').some((line) => {
    const trimmed = line.trim().replace(/^[-*]\s*/, '');
    return Boolean(trimmed) && !/^<!--/.test(trimmed);
  });
}

function parseBugRecord(filePath, archived, ledger = { families: {}, bugs: {} }) {
  const text = fs.readFileSync(filePath, 'utf8');
  const parsed = parseFrontmatter(text);
  const legacy = parsed ? null : parseHeader(text);
  const status = String(parsed?.data?.status ?? legacy?.status ?? 'unknown').trim() || 'unknown';
  const severity = normalizeSeverity(parsed?.data?.severity ?? legacy?.severity);
  const legacyDiscovered = legacy ? text.match(/发现:\s*([^|\n]+)/)?.[1] : null;
  const opened = normalizeDate(parsed?.data?.opened ?? legacy?.created ?? legacyDiscovered);
  const fix = String(parsed?.data?.fix ?? legacy?.fix ?? 'none').replaceAll('`', '').trim() || 'none';
  const shouldRed = section(text, '本该红的检查');
  const hasShouldRed = hasNonEmptySection(text, '本该红的检查');
  const regression = permanentRegression(text);
  const regressionFiles = permanentRegressionFiles(text);
  const lane = classifyLane(regression, regressionFiles);
  const mentionsMutant = /\bM\d+\b|checks\/mutants|backlog:prove-red/i.test(text);
  const id = path.basename(filePath, '.md');
  const family = resolveFamily(parsed?.data?.family, id, ledger);
  return {
    id,
    archived,
    status,
    severity,
    opened,
    fix,
    family,
    hasShouldRed,
    barrier: classifyBarrier(shouldRed),
    hasPermanentRegression: Boolean(regression && !regression.direct && regression.file),
    lane,
    regressionFile: regression && !regression.direct ? regression.file : null,
    regressionPrefix: regressionPrefix(regression),
    mentionsMutant,
  };
}

function summarizeFamilies(records, familyDefs = {}) {
  const buckets = new Map();
  let mapped = 0;
  let unmapped = 0;
  for (const r of records) {
    if (r.family === 'unmapped') {
      unmapped += 1;
      continue;
    }
    mapped += 1;
    const def = familyDefs[r.family] ?? {};
    const entry = buckets.get(r.family) ?? {
      family: r.family,
      label: def.label ?? r.family,
      count: 0,
      openCount: 0,
      owner: def.owner ?? '-',
      asset: def.asset ?? (r.regressionFile || '-'),
      status: def.status ?? 'live',
    };
    entry.count += 1;
    if (r.status !== '已修' && r.status !== '不修') entry.openCount += 1;
    buckets.set(r.family, entry);
  }
  const byFamily = [...buckets.values()].sort((a, b) => b.count - a.count || a.family.localeCompare(b.family));
  return { mapped, unmapped, byFamily };
}

function pct(part, total) {
  if (!total) return 0;
  return Number(((part / total) * 100).toFixed(1));
}

function summarizeRecords(records, familyDefs = {}) {
  const total = records.length;
  const archived = records.filter((r) => r.archived).length;
  const live = total - archived;
  const bySeverity = Object.fromEntries(SEVERITY_ORDER.map((k) => [k, 0]));
  const byStatus = {};
  const byLane = { spec: 0, e2e: 0, checks: 0, entry: 0, wholeClient: 0, mutant: 0, direct: 0, other: 0, untagged: 0 };
  const byBarrier = {};
  const prefixCounts = {};

  let withShouldRed = 0;
  let withPermanentRegression = 0;
  let withMutantMention = 0;

  for (const r of records) {
    bySeverity[r.severity] = (bySeverity[r.severity] ?? 0) + 1;
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    byLane[r.lane] = (byLane[r.lane] ?? 0) + 1;
    byBarrier[r.barrier] = (byBarrier[r.barrier] ?? 0) + 1;
    if (r.hasShouldRed) withShouldRed += 1;
    if (r.hasPermanentRegression) withPermanentRegression += 1;
    if (r.mentionsMutant) withMutantMention += 1;
    if (r.regressionPrefix) {
      prefixCounts[r.regressionPrefix] = (prefixCounts[r.regressionPrefix] ?? 0) + 1;
    }
  }

  const p0p1 = (bySeverity.P0 ?? 0) + (bySeverity.P1 ?? 0);
  const topPrefixes = Object.entries(prefixCounts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([prefix, count]) => ({ prefix, count, sharePct: pct(count, total) }));

  const unattributedHigh = records
    .filter((r) => (r.severity === 'P0' || r.severity === 'P1') && r.status === '已修' && (!r.hasShouldRed || !r.hasPermanentRegression))
    .map((r) => ({ id: r.id, severity: r.severity, hasShouldRed: r.hasShouldRed, hasPermanentRegression: r.hasPermanentRegression }));

  return {
    total,
    archived,
    live,
    p0p1,
    p0p1SharePct: pct(p0p1, total),
    bySeverity,
    byStatus,
    attribution: {
      withShouldRed,
      shouldRedPct: pct(withShouldRed, total),
      withPermanentRegression,
      permanentRegressionPct: pct(withPermanentRegression, total),
      withMutantOrProveRed: withMutantMention,
      mutantOrProveRedPct: pct(withMutantMention, total),
    },
    lanes: byLane,
    barriers: byBarrier,
    families: summarizeFamilies(records, familyDefs),
    topPrefixes,
    unattributedHigh,
  };
}

/**
 * Scan `_backlog/_archive/bugs/` and `_backlog/bugs/` read-only and compute
 * severity, escaped-barrier, defect-family, and regression-lane distributions.
 */
export function analyzeBugEscapes(root = repoRoot(), { days = DEFAULT_DAYS, now = localDate() } = {}) {
  const ledger = loadFamilyLedger(root);
  const records = [];
  for (const [rel, archived] of [['_backlog/_archive/bugs', true], ['_backlog/bugs', false]]) {
    const dir = path.join(root, rel);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).sort()) {
      if (!name.endsWith('.md') || name === 'README.md') continue;
      records.push(parseBugRecord(path.join(dir, name), archived, ledger));
    }
  }

  const recentRecords = records.filter((r) => {
    if (!r.opened) return false;
    const diff = dayDiff(r.opened, now);
    return diff !== null && diff >= 0 && diff <= days;
  });

  return {
    schema: 'bizsim-escape-rate/1',
    now,
    windowDays: days,
    all: summarizeRecords(records, ledger.families),
    recent: summarizeRecords(recentRecords, ledger.families),
  };
}

function formatWindow(label, summary, { showFamilies = false } = {}) {
  const lines = [
    `## ${label}`,
    `- total: ${summary.total} (archived: ${summary.archived}, live: ${summary.live}) | P0/P1: ${summary.p0p1} (${summary.p0p1SharePct}%)`,
    `- severity: P0=${summary.bySeverity.P0} P1=${summary.bySeverity.P1} P2=${summary.bySeverity.P2} P3=${summary.bySeverity.P3} unknown=${summary.bySeverity.unknown}`,
    `- attribution: 本该红的检查=${summary.attribution.withShouldRed}/${summary.total} (${summary.attribution.shouldRedPct}%) | 永久回归=${summary.attribution.withPermanentRegression}/${summary.total} (${summary.attribution.permanentRegressionPct}%) | prove-red/mutant=${summary.attribution.withMutantOrProveRed}/${summary.total} (${summary.attribution.mutantOrProveRedPct}%)`,
    `- regression lanes: spec=${summary.lanes.spec} e2e=${summary.lanes.e2e} checks=${summary.lanes.checks} wholeClient=${summary.lanes.wholeClient} entry=${summary.lanes.entry} mutant=${summary.lanes.mutant} direct=${summary.lanes.direct} other=${summary.lanes.other} untagged=${summary.lanes.untagged}`,
  ];
  const barriers = Object.entries(summary.barriers)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
  if (barriers) lines.push(`- escaped barriers: ${barriers}`);
  if (showFamilies && summary.families) {
    lines.push(`- defect families: mapped=${summary.families.mapped} unmapped=${summary.families.unmapped}`);
    for (const f of summary.families.byFamily) {
      lines.push(`  - ${f.family}: count=${f.count} open=${f.openCount} status=${f.status} owner=${f.owner} asset=${f.asset}`);
    }
  }
  if (summary.topPrefixes.length > 0) {
    lines.push(`- top target suites: ${summary.topPrefixes.map((p) => `${p.prefix}:${p.count}`).join(', ')}`);
  }
  lines.push(`- fixed P0/P1 missing attribution: ${summary.unattributedHigh.length}`);
  return lines;
}

/** Format human-readable defect escape attribution report. */
export function formatEscapeReport(report, { showFamilies = false } = {}) {
  const lines = [
    `# Defect Escape Attribution Ledger (as of ${report.now})`,
    '',
    ...formatWindow('All History', report.all, { showFamilies }),
    '',
    ...formatWindow(`Recent ${report.windowDays} Days`, report.recent, { showFamilies }),
  ];
  return `${lines.join('\n')}\n`;
}

function parseCliArgs(argv) {
  const normalized = argv[0] === '--' ? argv.slice(1) : argv;
  const out = { json: false, help: false, families: false, days: DEFAULT_DAYS, now: localDate() };
  for (let i = 0; i < normalized.length; i += 1) {
    const arg = normalized[i];
    if (arg === '--json') out.json = true;
    else if (arg === '--families') out.families = true;
    else if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg === '--days') {
      const val = Number(normalized[i + 1]);
      if (!Number.isInteger(val) || val < 1) throw new Error('--days must be a positive integer');
      out.days = val;
      i += 1;
    } else if (arg === '--now') {
      const val = String(normalized[i + 1] ?? '');
      const parsedMs = /^\d{4}-\d{2}-\d{2}$/.test(val) ? Date.parse(`${val}T00:00:00Z`) : NaN;
      if (!Number.isFinite(parsedMs) || new Date(parsedMs).toISOString().slice(0, 10) !== val) {
        throw new Error('--now must be a valid YYYY-MM-DD calendar date');
      }
      out.now = val;
      i += 1;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return out;
}

export function runCli(argv = process.argv.slice(2), io = { stdout: process.stdout, stderr: process.stderr }) {
  let opts;
  try {
    opts = parseCliArgs(argv);
  } catch (error) {
    io.stderr.write(`escape-rate: ${error.message}\n`);
    return 2;
  }
  if (opts.help) {
    io.stdout.write('usage: node probes/analyze/escape-rate.mjs [--days <N>] [--now YYYY-MM-DD] [--families] [--json]\n');
    return 0;
  }
  const report = analyzeBugEscapes(repoRoot(), { days: opts.days, now: opts.now });
  io.stdout.write(opts.json ? `${JSON.stringify(report, null, 2)}\n` : formatEscapeReport(report, { showFamilies: opts.families }));
  return 0;
}

process.stdout?.on?.('error', (error) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exitCode = runCli();
