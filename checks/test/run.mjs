#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  JUNIT,
  LANES,
  PRELOAD,
  discover,
  censusErrors,
  laneOf,
  skippedByFile,
  laneViolations,
} from './lanes.mjs';

/**
 * The one test entry. It discovers the tree, assigns every suite to a lane, and
 * runs the selected lane(s) through `node --test`.
 *
 *   node checks/test/run.mjs --all                 # every lane, one process
 *   node checks/test/run.mjs --lane unit           # the cheap lane only
 *   node checks/test/run.mjs --lane spec --lane e2e
 *   node checks/test/run.mjs --all --coverage      # one instrumented process
 *   node checks/test/run.mjs --list                # what belongs where
 *
 * A lane run writes `junit-<lane>.xml`; `--all` writes `junit.xml`. Required
 * lanes fail when a case is skipped, and an empty lane is a visible state, never
 * a silent pass.
 */
const ROOT = process.env.BSIM_TEST_ROOT
  ? path.resolve(process.env.BSIM_TEST_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REPORTS = path.join(ROOT, 'runtime/reports/test');

// The total host floor. The per-file ledger in checks/quality/coverage-baseline.json
// is the binding gate; this flag makes node fail at the same 85.5 before the
// ledger runs. Mixing the client half into this run would lower the global
// branch number and hide the host's own debt.
const COVERAGE = [
  '--experimental-test-coverage',
  '--test-coverage-lines=90',
  '--test-coverage-branches=85.5',
  '--test-coverage-functions=90',
  '--test-coverage-include=packages/bizsim-pack/**',
  '--test-coverage-exclude=**/bsim-data-*/**',
  '--test-coverage-exclude=**/src/client/**',
  '--test-coverage-exclude=packages/bizsim-pack/client/**',
];
// The client half has its own scope and its own 66 branch floor, enforced by
// `checks/verify/coverage.mjs --client`.
const CLIENT_COVERAGE = [
  '--experimental-test-coverage',
  '--test-coverage-include=packages/bizsim-pack/src/client/**',
];

function parse(argv) {
  const out = { all: false, lanes: [], coverage: false, client: false, list: false, allowEmpty: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--all') out.all = true;
    else if (arg === '--coverage') out.coverage = true;
    else if (arg === '--client') out.client = true;
    else if (arg === '--list') out.list = true;
    else if (arg === '--allow-empty') out.allowEmpty = true;
    else if (arg === '--lane') {
      const lane = argv[i + 1];
      if (!lane || lane.startsWith('--')) throw new Error('--lane needs an id');
      out.lanes.push(lane);
      i += 1;
    } else if (arg === '--help' || arg === '-h') out.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  return out;
}

function fail(message) {
  process.stderr.write(`test: ${message}\n`);
  process.exitCode = 2;
}

function usage() {
  process.stdout.write([
    'usage: node checks/test/run.mjs [--all | --lane <id>]... [--coverage] [--list] [--allow-empty]',
    `lanes: ${LANES.map((lane) => `${lane.id} (${lane.suffix ?? lane.owner})`).join(', ')}`,
    '',
  ].join('\n'));
}

function laneSummary(byLane) {
  return LANES
    .map((lane) => `${lane.id} ${byLane.get(lane.id)?.length ?? 0}`)
    .join(', ');
}

function printList(byLane) {
  for (const lane of LANES) {
    const files = byLane.get(lane.id) ?? [];
    process.stdout.write(`${lane.id}: ${files.length} file(s) — ${lane.describe}\n`);
    for (const file of files) process.stdout.write(`  ${file}\n`);
  }
}

function runNode(files, { coverage, junitFile, clean = false }) {
  const args = [
    '--import', './checks/test/preload.mjs',
    '--test',
    '--test-reporter=spec', '--test-reporter-destination=stdout',
    `--test-reporter=./${JUNIT}`, `--test-reporter-destination=${junitFile}`,
  ];
  if (coverage) {
    const flags = clean ? CLIENT_COVERAGE : COVERAGE;
    const lcov = clean ? 'runtime/reports/test/lcov-client.info' : 'runtime/reports/test/lcov.info';
    args.push('--test-reporter=lcov', `--test-reporter-destination=${lcov}`);
    args.push(...flags);
  }
  args.push(...files);
  const started = Date.now();
  const childEnv = { ...process.env };
  delete childEnv.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit', env: childEnv });
  return { status: result.status ?? 1, signal: result.signal ?? null, wall: (Date.now() - started) / 1000 };
}

/** Fail when a required lane skipped a case: a skip is a hole, not a pass. */
function skipErrors(junitPath) {
  if (!fs.existsSync(junitPath)) return [`no JUnit report at ${junitPath}`];
  const byFile = skippedByFile(fs.readFileSync(junitPath, 'utf8'));
  const errors = [];
  for (const [file, count] of byFile) {
    const lane = laneOf(file);
    const spec = LANES.find((entry) => entry.id === lane);
    if (!spec?.required) continue;
    errors.push(`${file}: ${count} skipped case(s) in lane ${lane}`);
  }
  return errors;
}

function main() {
  let options;
  try {
    options = parse(process.argv.slice(2));
  } catch (error) {
    fail(error.message);
    usage();
    return;
  }
  if (options.help) {
    usage();
    return;
  }

  fs.mkdirSync(REPORTS, { recursive: true });

  const { byLane, orphans, ambiguous, files } = discover(ROOT);
  if (orphans.length > 0) {
    fail(`these suites match no lane: ${orphans.join(', ')} (add a suffix or a path-owned lane)`);
    return;
  }
  if (ambiguous.length > 0) {
    fail(`these suites match more than one lane: ${ambiguous.map((entry) => `${entry.rel} (${entry.lanes.join('|')})`).join(', ')}`);
    return;
  }
  const violations = laneViolations(ROOT);
  if (violations.length > 0) {
    fail(`the lane grammar is broken (a spec spawns, an e2e never spawns, or a checks suite has the wrong suffix):\n${violations.map((v) => `  ${v.rel} (${v.reason})`).join('\n')}`);
    return;
  }
  const census = censusErrors(ROOT);
  const singleLaneInnerLoop = !options.list && !options.all && options.lanes.length === 1;
  if (census.length > 0) {
    if (singleLaneInnerLoop) {
      process.stderr.write(`test: WARN the suite census does not match the live tree (run pnpm test:census before commit):\n${census.map((error) => `  ${error}`).join('\n')}\n`);
    } else {
      fail(`the suite census does not match the live tree:\n${census.map((error) => `  ${error}`).join('\n')}`);
      return;
    }
  }
  if (options.list) {
    printList(byLane);
    return;
  }

  const selected = options.all || options.lanes.length === 0
    ? LANES.map((lane) => lane.id)
    : [...new Set(options.lanes)];
  const unknown = selected.filter((id) => !LANES.some((lane) => lane.id === id));
  if (unknown.length > 0) {
    fail(`unknown lane(s): ${unknown.join(', ')}`);
    return;
  }

  if (options.client && !options.coverage) {
    fail('--client only applies with --coverage');
    return;
  }
  if (options.coverage && !options.all) {
    fail('--coverage runs the whole corpus; pass --all');
    return;
  }

  const empty = [];
  for (const id of selected) {
    const lane = LANES.find((entry) => entry.id === id);
    const count = byLane.get(id)?.length ?? 0;
    if (count > 0) continue;
    if (!lane.emptyOk) {
      fail(`lane ${id} has no suites; a lane that runs nothing is a configuration bug`);
      return;
    }
    empty.push(lane);
  }
  if (empty.length > 0 && selected.length === 1 && !options.allowEmpty) {
    const lane = empty[0];
    fail(`lane ${lane.id} has no suites yet (owner: ${lane.emptyOwner}); pass --allow-empty to run it anyway`);
    return;
  }

  const loaderBuild = path.join(ROOT, 'vendor/dsh/vendor/loader/lib/index.js');
  if (selected.includes('spec') && !fs.existsSync(loaderBuild)) {
    fail(`vendor build missing for client-modules.spec (${path.relative(ROOT, loaderBuild)}); run: pnpm --dir vendor/dsh install && bash tools/dev/vendor-build.sh`);
    return;
  }

  const junitFile = options.coverage || selected.length > 1
    ? 'runtime/reports/test/junit.xml'
    : `runtime/reports/test/junit-${selected[0]}.xml`;

  const targets = options.coverage || selected.length > 1
    ? files.map((entry) => entry.rel)
    : (byLane.get(selected[0]) ?? []);

  const run = runNode(targets, { coverage: options.coverage, junitFile, clean: options.client });
  const skips = skipErrors(path.join(ROOT, junitFile));
  const laneCounts = selected.map((id) => `${id}=${byLane.get(id)?.length ?? 0}`).join(' ');
  process.stdout.write(`\ntest: ${targets.length} file(s) ${options.coverage ? 'with coverage ' : ''}(${laneCounts}) in ${run.wall.toFixed(1)}s\n`);
  for (const lane of empty) {
    process.stdout.write(`SKIP lane ${lane.id}: no suites yet (owner: ${lane.emptyOwner}); declared empty, not a pass\n`);
  }
  if (skips.length > 0) {
    for (const error of skips) process.stderr.write(`test: ${error}\n`);
    process.exitCode = 1;
    return;
  }
  process.exitCode = run.status;
}

main();
