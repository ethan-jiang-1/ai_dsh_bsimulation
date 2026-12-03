import os from 'node:os';
import path from 'node:path';
import { requireDir, validateFlags } from '../args.mjs';
import { basisDigest } from '../../../src/lib/digest.mjs';
import { readQuestion } from '../../../src/lib/navigation.mjs';
import { assertCaseRoot } from '../../../src/lib/paths.mjs';
import { caseFiles } from '../../../src/lib/read.mjs';
import { readState } from '../../../src/lib/state.mjs';
import { writeAtomic } from '../../../src/lib/write.mjs';
import { expandHome, readSetup, setupProfiles } from '../env.mjs';
import { qualifiesAsWorkspace, readRunSetEntries, runSetDir, workspaceOfInput } from '../workspace.mjs';

const COLUMNS = ['case', 'run_type', 'phase', 'status', 'schema', 'updated_at', 'question'];

/**
 * The one workspace resolver for read commands. Explicit `--workspace` wins,
 * then `BSIM_WORKSPACE`, then the selected setup record's workspace, then the
 * nearest ancestor whose `runs/` qualifies. `BSIM_CASES` and `casesRoot` were
 * removed in 0.3.0: they fail with a migration message instead of becoming a
 * third discovery contract.
 */
/** @param {{ explicit?: string | boolean | null }} [options] */
export function resolveWorkspace({ explicit = null } = {}) {
  if (explicit === true) throw new Error('missing --workspace <dir>');
  if (typeof explicit === 'string' && explicit.trim() !== '') {
    return workspaceAt(explicit, 'argument');
  }
  const envWorkspace = (process.env.BSIM_WORKSPACE || '').trim();
  if (envWorkspace !== '') return workspaceAt(envWorkspace, 'env');
  if ((process.env.BSIM_CASES || '').trim() !== '') {
    throw new Error('BSIM_CASES was removed in 0.3.0; pass --workspace <project directory> or set BSIM_WORKSPACE');
  }
  const home = path.resolve(expandHome(
    (process.env.BSIM_HOME || process.env.DSH_HOME || '').trim() || path.join(os.homedir(), '.dsh'),
  ));
  let setupError = null;
  if (process.env.BSIM_HOME || process.env.DSH_HOME) {
    let entries = [];
    let record = null;
    try {
      entries = setupProfiles(home);
      if (entries.length <= 1) record = readSetup(home);
    } catch (error) {
      setupError = error;
    }
    if (entries.length > 1) {
      throw new Error(`multiple setup records (${entries.map((entry) => entry.profile).join(', ')}); pass --workspace <project directory>`);
    }
    if (record?.workspace?.path) return workspaceAt(record.workspace.path, `setup:${record.profile}`);
    if (record?.casesRoot) {
      throw new Error('the setup record still points at a legacy casesRoot; rerun bsim setup --workspace <project directory>');
    }
  }
  let dir = path.resolve(process.cwd());
  for (;;) {
    const runSet = runSetDir(dir);
    if (qualifiesAsWorkspace(dir)) {
      return { workspace: dir, root: runSet, source: 'ancestor' };
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  if (setupError) throw setupError;
  throw new Error('no workspace resolved; pass --workspace <dir> or set BSIM_WORKSPACE');
}

function workspaceAt(value, source) {
  const { workspace, runSet } = workspaceOfInput(expandHome(value), source);
  return { workspace, root: runSet, source };
}

/**
 * Read-only bundle enumeration. A directory without `state.json` is skipped; a
 * malformed bundle is reported as invalid, never fixed and never selected as
 * latest.
 */
export function listRuns(runsRoot) {
  const entries = readRunSetEntries(runsRoot);
  const rows = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name.startsWith('_')) continue;
    const runDir = path.join(runsRoot, entry.name);
    try {
      if (!caseFiles(runDir).exists('state.json')) continue;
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
  positionalMax: 1,
  flags: {},
  run({ positional, flags }) {
    validateFlags(flags, digest.flags);
    process.stdout.write(`${basisDigest(requireDir(positional[1]))}\n`);
    return 0;
  },
};

export const list = {
  usage: 'bsim list --workspace <dir> [--json]',
  positionalMax: 0,
  flags: {
    workspace: { type: 'string', role: 'workspace', missingMessage: 'missing --workspace <dir>' },
    json: { type: 'boolean' },
  },
  run({ flags }) {
    validateFlags(flags, list.flags);
    const resolved = resolveWorkspace({ explicit: flags.workspace });
    const rows = listRuns(resolved.root);
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
      return 0;
    }
    process.stdout.write(rows.length === 0 ? '(no runs)\n' : `${table(rows)}\n`);
    return 0;
  },
};

export const index = {
  usage: 'bsim index --workspace <dir>',
  positionalMax: 0,
  flags: {
    workspace: { type: 'string', role: 'workspace', missingMessage: 'missing --workspace <dir>' },
  },
  run({ flags }) {
    validateFlags(flags, index.flags);
    const resolved = resolveWorkspace({ explicit: flags.workspace });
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
        const question = (row.question ?? '').replaceAll('|', '\\|');
        return `| ${caseLabel} | ${row.run_type} | ${row.phase} | ${row.status} | ${row.run_schema_version ?? 'legacy'} | ${row.updated_at} | ${question} |`;
      }),
      '',
    ];
    const runSetFiles = caseFiles(runsRoot);
    // A directory or an unreadable INDEX.md is a named refusal, not a raw EISDIR.
    const indexKind = runSetFiles.kind('INDEX.md');
    if (indexKind !== 'missing' && indexKind !== 'file') {
      const label = indexKind === 'dir' ? 'a directory' : indexKind;
      throw new Error(`refusing to overwrite ${path.join(runsRoot, 'INDEX.md')}: INDEX.md is ${label}, not a file`);
    }
    if (indexKind === 'file') {
      let current;
      try {
        current = runSetFiles.read('INDEX.md');
      } catch (error) {
        throw new Error(`refusing to overwrite ${path.join(runsRoot, 'INDEX.md')}: INDEX.md is unreadable (${error.message})`);
      }
      if (!current.startsWith('# Cases (derived)\n')) {
        throw new Error(`refusing to overwrite ${path.join(runsRoot, 'INDEX.md')}: not a generated case index; move it or choose another workspace`);
      }
    }
    const file = writeAtomic(runsRoot, 'INDEX.md', lines.join('\n'), { rejectSymlinks: true, mode: 0o600 });
    process.stdout.write(`wrote ${file} (${rows.length} case(s))\n`);
    return 0;
  },
};
