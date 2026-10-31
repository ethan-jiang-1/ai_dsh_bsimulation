import fs from 'node:fs';
import path from 'node:path';
import { allowFlags, requireDir } from '../args.mjs';
import { basisDigest } from '../../../src/lib/digest.mjs';
import { readQuestion } from '../../../src/lib/navigation.mjs';
import { assertCaseRoot } from '../../../src/lib/paths.mjs';
import { readState } from '../../../src/lib/state.mjs';
import { expandHome, setupProfiles } from '../env.mjs';
import { qualifiesAsRunSet } from '../workspace.mjs';

const COLUMNS = ['case', 'run_type', 'phase', 'status', 'schema', 'updated_at', 'question'];

/**
 * One case-root resolver. A positional root wins, then BSIM_CASES, then the
 * unique setup record (or the default profile's entry), then the repository
 * `./runs` with a warning. More than one profile without an explicit root is
 * an error: picking one silently would list or index another profile's cases.
 */
/**
 * Reads classify a path without inventing behaviour: a `runs/` container with a
 * real run (or marker) is a workspace, anything else is the run set itself, so
 * an explicit legacy root and a bare directory keep their old meaning.
 */
function classifyReadTarget(input, source) {
  const dir = path.resolve(expandHome(input));
  const nested = path.join(dir, 'runs');
  if (qualifiesAsRunSet(nested)) return { root: nested, source, warning: null };
  return { root: dir, source, warning: null };
}

export function resolveCasesRoot(positional) {
  if (positional[1]) return classifyReadTarget(positional[1], 'argument');
  const envWorkspace = (process.env.BSIM_WORKSPACE || '').trim();
  if (envWorkspace) return classifyReadTarget(envWorkspace, 'env');
  const env = (process.env.BSIM_CASES || '').trim();
  if (env) return { root: path.resolve(env), source: 'env', warning: null };
  const rawHome = (process.env.BSIM_HOME || '').trim() || (process.env.DSH_HOME || '').trim();
  if (rawHome) {
    const home = path.resolve(expandHome(rawHome));
    let entries = [];
    try {
      entries = setupProfiles(home);
    } catch (error) {
      return {
        root: path.resolve('runs'),
        source: 'cwd',
        warning: `setup record at ${home} is unreadable (${error.message}); using ./runs`,
      };
    }
    if (entries.length === 1) {
      const record = entries[0].record;
      if (record?.workspace?.path) return classifyReadTarget(record.workspace.path, `setup:${entries[0].profile}`);
      if (record?.casesRoot) return { root: path.resolve(record.casesRoot), source: `setup:${entries[0].profile}`, warning: null };
      return {
        root: path.resolve('runs'),
        source: 'cwd',
        warning: `setup record for ${entries[0].profile} has no workspace; using ./runs`,
      };
    }
    if (entries.length > 1) {
      const names = entries.map((entry) => entry.profile).join(', ');
      throw new Error(`multiple setup records (${names}); pass a case root or set BSIM_CASES`);
    }
  }
  return {
    root: path.resolve('runs'),
    source: 'cwd',
    warning: 'no setup record; using ./runs (pass a root or set BSIM_CASES for a deployed home)',
  };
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
  usage: 'bsim list [runsRoot] [--json]   # default: $BSIM_CASES, the setup record, or ./runs',
  run({ positional, flags }) {
    allowFlags(flags, ['json']);
    const resolved = resolveCasesRoot(positional);
    if (resolved.warning) process.stderr.write(`bsim: ${resolved.warning}\n`);
    const rows = listRuns(resolved.root);
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
      return 0;
    }
    process.stdout.write(rows.length === 0 ? '(no cases)\n' : `${table(rows)}\n`);
    return 0;
  },
};

export const index = {
  usage: 'bsim index [runsRoot]   # default: $BSIM_CASES, the setup record, or ./runs',
  run({ positional, flags }) {
    allowFlags(flags, []);
    const resolved = resolveCasesRoot(positional);
    if (resolved.warning) process.stderr.write(`bsim: ${resolved.warning}\n`);
    const runsRoot = resolved.root;
    assertCaseRoot(runsRoot);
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
