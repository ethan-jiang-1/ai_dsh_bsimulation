import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, requireDir } from '../args.mjs';
import { basisDigest } from '../../../src/lib/digest.mjs';
import { readState } from '../../../src/lib/state.mjs';

const COLUMNS = ['run_id', 'run_type', 'phase', 'status', 'schema', 'updated_at', 'question'];

/** Body of one `## <heading>` section, or null when absent. */
function sectionBody(text, heading) {
  const lines = text.split('\n');
  const pattern = new RegExp(`^##\\s+${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');
  const start = lines.findIndex((line) => pattern.test(line.trim()));
  if (start < 0) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join('\n').trim();
}

/** The human question from RUN.md; the init placeholder means H0 is pending. */
function questionOf(runDir) {
  const file = path.join(runDir, 'RUN.md');
  if (!fs.existsSync(file)) return '(H0 pending)';
  const body = sectionBody(fs.readFileSync(file, 'utf8'), 'Decision question');
  if (!body) return '(H0 pending)';
  const text = body.replace(/\s+/g, ' ').trim();
  if (!text || /^TBD in H0\.?$/i.test(text)) return '(H0 pending)';
  return text;
}

function runsRootOf(positional) {
  return path.resolve(positional[1] ?? 'runs');
}

/**
 * Read-only bundle enumeration. A directory without `state.json` is a probe
 * workspace and is skipped; a malformed bundle is reported as invalid, never
 * fixed and never selected as latest.
 */
export function listRuns(runsRoot) {
  if (!fs.existsSync(runsRoot)) return [];
  const rows = [];
  for (const entry of fs.readdirSync(runsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const runDir = path.join(runsRoot, entry.name);
    if (!fs.existsSync(path.join(runDir, 'state.json'))) continue;
    try {
      const state = readState(runDir);
      rows.push({
        run_id: state.run_id,
        run_type: state.run_type,
        phase: state.phase,
        status: state.status,
        run_schema_version: state.run_schema_version ?? null,
        updated_at: state.updated_at,
        question: questionOf(runDir),
        renamed: state.run_id !== entry.name,
        dir: entry.name,
      });
    } catch (error) {
      rows.push({ dir: entry.name, error: error.message });
    }
  }
  return rows.sort((a, b) => a.dir.localeCompare(b.dir));
}

function cells(row) {
  if (row.error) return [row.dir, 'INVALID', '', '', '', '', row.error];
  return [
    row.run_id,
    row.run_type,
    row.phase,
    row.status,
    row.run_schema_version ?? 'legacy',
    row.updated_at,
    row.renamed ? `${row.question} [renamed: ${row.dir}]` : row.question,
  ];
}

function table(rows) {
  const lines = rows.map(cells);
  const widths = COLUMNS.map((column, index) => Math.max(column.length, ...lines.map((line) => String(line[index]).length)));
  const format = (line) => line.map((cell, index) => String(cell).padEnd(widths[index])).join('  ').trimEnd();
  return [format(COLUMNS), format(widths.map((width) => '-'.repeat(width))), ...lines.map(format)].join('\n');
}

export const digest = {
  usage: 'bsim digest <runDir>',
  run({ positional, flags }) {
    allowFlags(flags, []);
    process.stdout.write(`${basisDigest(requireDir(positional[1]))}\n`);
    return 0;
  },
};

export const list = {
  usage: 'bsim list [runsRoot] [--json]',
  run({ positional, flags }) {
    allowFlags(flags, ['json']);
    const rows = listRuns(runsRootOf(positional));
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
      return 0;
    }
    process.stdout.write(rows.length === 0 ? '(no runs)\n' : `${table(rows)}\n`);
    return 0;
  },
};

export const index = {
  usage: 'bsim index [runsRoot]',
  run({ positional, flags }) {
    allowFlags(flags, []);
    const runsRoot = runsRootOf(positional);
    const rows = listRuns(runsRoot);
    const lines = [
      '# Runs index (derived)',
      '',
      '> Non-authoritative. Regenerate with `bsim index`. Current state is each',
      '> run’s `state.json`; this page is a view, not a second state.',
      '',
      '| run_id | run_type | phase | status | schema | updated_at | question |',
      '|---|---|---|---|---|---|---|',
      ...rows.map((row) => {
        if (row.error) return `| ${row.dir} | INVALID | | | | | ${row.error.replaceAll('|', '\\|')} |`;
        const question = `${row.question}${row.renamed ? ` [renamed: ${row.dir}]` : ''}`.replaceAll('|', '\\|');
        return `| ${row.run_id} | ${row.run_type} | ${row.phase} | ${row.status} | ${row.run_schema_version ?? 'legacy'} | ${row.updated_at} | ${question} |`;
      }),
      '',
    ];
    fs.mkdirSync(runsRoot, { recursive: true });
    const file = path.join(runsRoot, 'INDEX.md');
    fs.writeFileSync(file, lines.join('\n'), 'utf8');
    process.stdout.write(`wrote ${file} (${rows.length} run(s))\n`);
    return 0;
  },
};
