#!/usr/bin/env node
/**
 * Read-only model surface and KV-Cache hygiene analyzer (`show` surface).
 *
 * Audits `snapshots/surface/assembled.json`, live root `AGENTS.md`, shipped
 * BizSim presets/skills/scaffold prompts, >4KB hotspots, KV-Cache prefix
 * invalidation risks, and pinned DSH `spill-policy` / `tool-result-pruner` configs.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '../..');
const req = createRequire(path.join(REPO_ROOT, 'package.json'));

const DEFAULT_THRESHOLD_BYTES = 4096;

/**
 * Audited byte ceilings for non-skill surface carriers that legitimately hold
 * multi-section reference tables or pinned DSH replay prompts above 4KB.
 * Resident SKILL.md files and PHASES.md are never allowlisted above 4KB.
 */
export const SURFACE_HOTSPOT_CEILINGS = {
  'AGENTS.md': 7200,
  'packages/bizsim-pack/presets/lead/preset.patch.yml': 6200,
  'packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md': 8000,
  'packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md': 11200,
  'packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md': 5200,
};

const USAGE = `Usage: pnpm probe:surface-audit -- [options]

Options:
  --root <dir>             Repository root to inspect (default: workspace root)
  --threshold-bytes <n>    Hotspot threshold in bytes (default: 4096)
  --json                   Emit structured JSON instead of text summary
  --help                   Show this help
`;

const PREFIX_RISK_RULES = [
  {
    kind: 'volatile-runtime-expression',
    pattern: /\b(?:Date\.now\s*\(|new\s+Date\s*\(|Math\.random\s*\(|randomUUID\s*\()/,
    hint: 'Move runtime timestamps/randomness out of static prefix into dynamic turn/runtime context.',
  },
  {
    kind: 'static-iso-timestamp',
    pattern: /\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/,
    hint: 'Avoid baking literal timestamps inside static instructions so KV-Cache prefix hashes stay stable.',
  },
  {
    kind: 'volatile-prefix-variable',
    pattern: /\{\{(?:now|timestamp|random|uuid|session_id|turn_id)\}\}/i,
    hint: 'Dynamic per-turn variables inside system prefix bust prefix caches across turns.',
  },
];

function walkFiles(dir, rootDir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(abs, rootDir, acc);
    else if (entry.isFile() && /\.(?:md|yml|yaml|json)$/i.test(entry.name)) {
      const text = fs.readFileSync(abs, 'utf8');
      acc.push({
        relPath: path.relative(rootDir, abs).replaceAll('\\', '/'),
        absPath: abs,
        bytes: Buffer.byteLength(text, 'utf8'),
        lines: text.split('\n').length,
        text,
      });
    }
  }
  return acc;
}

async function readDshCompactionPrimitives(rootDir) {
  const basePatch = path.join(rootDir, 'vendor/dsh/packages/bundle/base/cordis.patch.yml');
  const includeMod = path.join(rootDir, 'vendor/dsh/vendor/include/lib/index.js');
  if (!fs.existsSync(basePatch) || !fs.existsSync(includeMod)) {
    return { available: false, spillPolicy: null, toolResultPruner: null };
  }
  try {
    const yaml = req(req.resolve('js-yaml', { paths: [REPO_ROOT, path.join(REPO_ROOT, 'vendor/dsh')] }));
    const { entryListSchema } = await import(pathToFileURL(includeMod).href);
    const parsed = yaml.load(fs.readFileSync(basePatch, 'utf8'), { schema: entryListSchema });
    const rows = [];
    const collect = (list) => {
      for (const item of Array.isArray(list) ? list : []) {
        if (!item || typeof item !== 'object') continue;
        if (item.id) rows.push(item);
        if (Array.isArray(item.insert)) collect(item.insert);
        if (Array.isArray(item.config)) collect(item.config);
      }
    };
    collect(parsed);
    const spill = rows.find((r) => r.id === 'spill-policy');
    const pruner = rows.find((r) => r.id === 'tool-result-pruner');
    return {
      available: Boolean(spill || pruner),
      spillPolicy: spill?.config ? { id: spill.id, maxInlineTokens: spill.config.maxInlineTokens ?? null } : null,
      toolResultPruner: pruner?.config
        ? {
            id: pruner.id,
            thresholdChars: pruner.config.thresholdChars ?? null,
            headChars: pruner.config.headChars ?? null,
            tailChars: pruner.config.tailChars ?? null,
          }
        : null,
    };
  } catch {
    return { available: false, spillPolicy: null, toolResultPruner: null };
  }
}

/**
 * Audit model-visible surface files, snapshot weights, hotspots (>4KB),
 * KV-Cache prefix risks, and DSH spill/compaction primitives cleanly without writes.
 */
export async function auditModelSurface(rootDir = REPO_ROOT, options = {}) {
  const thresholdBytes = options.thresholdBytes ?? DEFAULT_THRESHOLD_BYTES;
  if (!Number.isInteger(thresholdBytes) || thresholdBytes < 1) {
    throw new RangeError(`thresholdBytes must be a positive integer (got ${thresholdBytes})`);
  }

  const resolvedRoot = path.resolve(rootDir);
  const assembledPath = path.join(resolvedRoot, 'snapshots/surface/assembled.json');
  let assembled = null;
  if (fs.existsSync(assembledPath)) {
    assembled = JSON.parse(fs.readFileSync(assembledPath, 'utf8'));
  }

  const rootAgentsPath = path.join(resolvedRoot, 'AGENTS.md');
  const rootAgents = fs.existsSync(rootAgentsPath)
    ? (() => {
        const text = fs.readFileSync(rootAgentsPath, 'utf8');
        return {
          relPath: 'AGENTS.md',
          bytes: Buffer.byteLength(text, 'utf8'),
          lines: text.split('\n').length,
          nonEmptyLines: text.split('\n').filter((l) => l.trim() !== '').length,
          text,
        };
      })()
    : null;

  const surfaceFiles = [
    ...(rootAgents ? [rootAgents] : []),
    ...walkFiles(path.join(resolvedRoot, 'packages/bizsim-pack/presets'), resolvedRoot),
    ...walkFiles(path.join(resolvedRoot, 'packages/bizsim-pack/scaffold'), resolvedRoot),
  ];

  const hotspots = surfaceFiles
    .filter((f) => f.bytes > thresholdBytes)
    .map(({ relPath, bytes, lines }) => ({
      relPath,
      bytes,
      lines,
      ceilingBytes: SURFACE_HOTSPOT_CEILINGS[relPath] ?? null,
    }))
    .sort((a, b) => b.bytes - a.bytes || a.relPath.localeCompare(b.relPath));

  const budgetViolations = [];
  for (const spot of hotspots) {
    if (spot.ceilingBytes === null) {
      budgetViolations.push({
        relPath: spot.relPath,
        bytes: spot.bytes,
        ceilingBytes: thresholdBytes,
        reason: 'unbudgeted surface file exceeds thresholdBytes',
      });
    } else if (spot.bytes > spot.ceilingBytes) {
      budgetViolations.push({
        relPath: spot.relPath,
        bytes: spot.bytes,
        ceilingBytes: spot.ceilingBytes,
        reason: 'surface file exceeds audited ceilingBytes',
      });
    }
  }

  const kvCacheRisks = [];
  for (const file of surfaceFiles) {
    for (const rule of PREFIX_RISK_RULES) {
      if (rule.pattern.test(file.text)) {
        kvCacheRisks.push({
          relPath: file.relPath,
          kind: rule.kind,
          hint: rule.hint,
        });
      }
    }
  }
  if (rootAgents && rootAgents.lines > 100) {
    kvCacheRisks.push({
      relPath: 'AGENTS.md',
      kind: 'root-agents-line-budget',
      hint: `Root AGENTS.md has ${rootAgents.lines} lines (>100); slim to <=100 lines and offload detail to docs/.`,
    });
  }

  const presetsSummary = [];
  if (assembled?.presets && typeof assembled.presets === 'object') {
    for (const [name, entry] of Object.entries(assembled.presets).sort(([a], [b]) => a.localeCompare(b))) {
      presetsSummary.push({
        id: name,
        patchBytes: typeof entry?.patch === 'string' ? Buffer.byteLength(entry.patch, 'utf8') : 0,
        skillCount: Array.isArray(entry?.skills) ? entry.skills.length : 0,
      });
    }
  }

  const dshPrimitives = await readDshCompactionPrimitives(resolvedRoot);
  const totalLiveSurfaceBytes = surfaceFiles.reduce((sum, f) => sum + f.bytes, 0);

  return {
    schema: 1,
    root: resolvedRoot,
    thresholdBytes,
    assembledSnapshot: assembled
      ? {
          present: true,
          bytes: Buffer.byteLength(fs.readFileSync(assembledPath), 'utf8'),
          hostVersion: assembled.host?.version ?? null,
          packVersion: assembled.pack?.version ?? null,
          presets: presetsSummary,
        }
      : { present: false, bytes: 0, hostVersion: null, packVersion: null, presets: [] },
    rootAgents: rootAgents
      ? { bytes: rootAgents.bytes, lines: rootAgents.lines, nonEmptyLines: rootAgents.nonEmptyLines }
      : null,
    fileCount: surfaceFiles.length,
    totalLiveSurfaceBytes,
    hotspots,
    budgetViolations,
    kvCacheRisks,
    dshPrimitives,
    summary: {
      status: kvCacheRisks.length === 0 && budgetViolations.length === 0 ? 'clean' : 'warn',
      hotspotCount: hotspots.length,
      budgetViolationCount: budgetViolations.length,
      kvCacheRiskCount: kvCacheRisks.length,
    },
  };
}

/** Render a concise human-readable surface & KV-Cache audit report. */
export function formatSurfaceAuditText(report) {
  const lines = [];
  lines.push(`surface-audit: status=${report.summary.status}, files=${report.fileCount}, totalBytes=${report.totalLiveSurfaceBytes}, threshold=${report.thresholdBytes}B`);
  if (report.rootAgents) {
    lines.push(`  root AGENTS.md: ${report.rootAgents.lines} lines (${report.rootAgents.nonEmptyLines} non-empty), ${report.rootAgents.bytes} bytes`);
  }
  if (report.assembledSnapshot.present) {
    const presetLine = report.assembledSnapshot.presets.map((p) => `${p.id}=${p.patchBytes}B/${p.skillCount}sk`).join(', ');
    lines.push(`  assembled.json: ${report.assembledSnapshot.bytes}B (${presetLine})`);
  }
  lines.push(`  hotspots (> ${report.thresholdBytes}B): ${report.hotspots.length} (violations: ${report.budgetViolations.length})`);
  for (const spot of report.hotspots) {
    const cap = spot.ceilingBytes ? ` [cap=${spot.ceilingBytes}B]` : ' [UNBUDGETED]';
    lines.push(`    - ${spot.relPath}: ${spot.bytes}B (${spot.lines}L)${cap}`);
  }
  for (const violation of report.budgetViolations) {
    lines.push(`    ! budget: ${violation.relPath} (${violation.bytes}B > ${violation.ceilingBytes}B: ${violation.reason})`);
  }
  lines.push(`  kv-cache prefix risks: ${report.kvCacheRisks.length}`);
  for (const risk of report.kvCacheRisks) {
    lines.push(`    ! ${risk.relPath} [${risk.kind}]: ${risk.hint}`);
  }
  if (report.dshPrimitives.available) {
    const spill = report.dshPrimitives.spillPolicy;
    const pruner = report.dshPrimitives.toolResultPruner;
    lines.push(`  dsh primitives: spill-policy(maxInlineTokens=${spill?.maxInlineTokens ?? 'n/a'}), tool-result-pruner(thresholdChars=${pruner?.thresholdChars ?? 'n/a'}, head=${pruner?.headChars ?? 'n/a'}, tail=${pruner?.tailChars ?? 'n/a'})`);
  } else {
    lines.push('  dsh primitives: not present in target root');
  }
  return `${lines.join('\n')}\n`;
}

export async function main(argv = process.argv.slice(2)) {
  const normalized = argv[0] === '--' ? argv.slice(1) : argv;
  let parsed;
  try {
    parsed = parseArgs({
      args: normalized,
      allowPositionals: false,
      options: {
        help: { type: 'boolean', default: false },
        json: { type: 'boolean', default: false },
        root: { type: 'string', default: REPO_ROOT },
        'threshold-bytes': { type: 'string', default: String(DEFAULT_THRESHOLD_BYTES) },
      },
    });
  } catch (error) {
    process.stderr.write(`surface-audit: ${error.message}\n${USAGE}`);
    return 2;
  }

  const { values } = parsed;
  if (values.help) {
    process.stdout.write(USAGE);
    return 0;
  }

  const thresholdBytes = Number.parseInt(values['threshold-bytes'], 10);
  if (String(values['threshold-bytes']).trim() !== String(thresholdBytes) || Number.isNaN(thresholdBytes) || thresholdBytes < 1) {
    process.stderr.write(`surface-audit: invalid --threshold-bytes "${values['threshold-bytes']}"\n`);
    return 2;
  }

  const report = await auditModelSurface(values.root, { thresholdBytes });
  if (values.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(formatSurfaceAuditText(report));
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().then(
    (code) => process.exit(code),
    (err) => {
      process.stderr.write(`surface-audit: ${err?.message || String(err)}\n`);
      process.exit(1);
    },
  );
}
