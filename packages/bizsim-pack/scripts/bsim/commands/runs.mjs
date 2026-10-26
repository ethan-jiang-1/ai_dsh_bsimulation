import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, requireDir } from '../args.mjs';
import { basisDigest } from '../../../src/lib/digest.mjs';
import { readQuestion } from '../../../src/lib/navigation.mjs';
import { insidePath, packRoot } from '../../../src/lib/paths.mjs';
import { readState } from '../../../src/lib/state.mjs';

const COLUMNS = ['case', 'run_type', 'phase', 'status', 'schema', 'updated_at', 'question'];

function runsRootOf(positional) {
  const env = (process.env.BSIM_CASES || '').trim();
  return path.resolve(positional[1] ?? (env || 'runs'));
}

function assertIndexRoot(runsRoot) {
  if (insidePath(packRoot(), runsRoot)) {
    throw new Error(`refusing to write an index inside the pack: ${runsRoot}`);
  }
  const home = (process.env.BSIM_HOME || '').trim() || (process.env.DSH_HOME || '').trim();
  if (home && insidePath(path.join(home, 'profiles'), runsRoot)) {
    throw new Error(`refusing to write an index inside the DSH profiles tree: ${runsRoot}`);
  }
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
        question: readQuestion(runDir),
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
  const caseLabel = row.renamed ? `${row.dir} [run_id: ${row.run_id}]` : row.dir;
  return [
    caseLabel,
    row.run_type,
    row.phase,
    row.status,
    row.run_schema_version ?? 'legacy',
    row.updated_at,
    row.question,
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
  usage: 'bsim list [runsRoot] [--json]   # default: $BSIM_CASES or ./runs',
  run({ positional, flags }) {
    allowFlags(flags, ['json']);
    const rows = listRuns(runsRootOf(positional));
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
      return 0;
    }
    process.stdout.write(rows.length === 0 ? '(no cases)\n' : `${table(rows)}\n`);
    return 0;
  },
};

export const index = {
  usage: 'bsim index [runsRoot]   # default: $BSIM_CASES or ./runs',
  run({ positional, flags }) {
    allowFlags(flags, []);
    const runsRoot = runsRootOf(positional);
    assertIndexRoot(runsRoot);
    const rows = listRuns(runsRoot);
    const lines = [
      '# Cases (derived)',
      '',
      '> Non-authoritative. Regenerate with `bsim index`. Current state is each',
      '> case’s `state.json`; this page is a view, not a second state.',
      '',
      '| case | run_type | phase | status | schema | updated_at | question |',
      '|---|---|---|---|---|---|---|',
      ...rows.map((row) => {
        if (row.error) return `| ${row.dir} | INVALID | | | | | ${row.error.replaceAll('|', '\\|')} |`;
        const caseLabel = `${row.dir}${row.renamed ? ` [run_id: ${row.run_id}]` : ''}`.replaceAll('|', '\\|');
        const question = row.question.replaceAll('|', '\\|');
        return `| ${caseLabel} | ${row.run_type} | ${row.phase} | ${row.status} | ${row.run_schema_version ?? 'legacy'} | ${row.updated_at} | ${question} |`;
      }),
      '',
    ];
    const file = path.join(runsRoot, 'INDEX.md');
    if (fs.existsSync(file)) {
      const stat = fs.lstatSync(file);
      if (!stat.isFile()) throw new Error(`refusing to overwrite ${file}: not a regular file`);
      const current = fs.readFileSync(file, 'utf8');
      if (!current.startsWith('# Cases (derived)\n')) {
        throw new Error(`refusing to overwrite ${file}: not a generated case index; move it or choose another root`);
      }
    }
    fs.mkdirSync(runsRoot, { recursive: true });
    fs.writeFileSync(file, lines.join('\n'), { encoding: 'utf8', mode: 0o600 });
    fs.chmodSync(file, 0o600);
    process.stdout.write(`wrote ${file} (${rows.length} case(s))\n`);
    return 0;
  },
};
