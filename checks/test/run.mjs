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
  executedTestSummary,
  laneOf,
  skippedByFile,
  laneViolations,
  suiteTimeByLane,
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

// Single-pass instrumentation of all shipped source modules (host + client
// sources; excludes the generated `client/client.js` bundle and runtime data).
// `checks/verify/coverage.mjs` enforces the exact host (85.5%) and client (66%)
// branch floors and per-file ledgers independently from this one `lcov.info`.
const COVERAGE = [
  '--experimental-test-coverage',
  '--test-coverage-lines=90',
  '--test-coverage-branches=80',
  '--test-coverage-functions=90',
  '--test-coverage-include=packages/bizsim-pack/**',
  '--test-coverage-exclude=**/bsim-data-*/**',
  '--test-coverage-exclude=packages/bizsim-pack/client/**',
];
// Standalone client-only instrumentation retained for explicit `test:coverage:client`.
const CLIENT_COVERAGE = [
  '--experimental-test-coverage',
  '--test-coverage-include=packages/bizsim-pack/src/client/**',
];

function parse(argv) {
  const out = { all: false, lanes: [], coverage: false, client: false, list: false, allowEmpty: false, testNamePattern: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--all') out.all = true;
    else if (arg === '--coverage') out.coverage = true;
    else if (arg === '--client') out.client = true;
    else if (arg === '--list') out.list = true;
    else if (arg === '--allow-empty') out.allowEmpty = true;
    else if (arg === '--test-name-pattern') {
      const pattern = argv[i + 1];
      if (!pattern || pattern.startsWith('--')) throw new Error('--test-name-pattern needs a pattern');
      out.testNamePattern = pattern;
      i += 1;
    } else if (arg.startsWith('--test-name-pattern=')) {
      const pattern = arg.slice('--test-name-pattern='.length);
      if (!pattern) throw new Error('--test-name-pattern needs a pattern');
      out.testNamePattern = pattern;
    } else if (arg === '--lane') {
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

function runNode(files, { coverage, junitFile, clean = false, testNamePattern = null }) {
  const tsxFiles = files.filter((file) => file.endsWith('.tsx'));
  if (tsxFiles.length > 0) {
    throw new Error(`node --test cannot run .tsx suites directly before Vitest convergence: ${tsxFiles.join(', ')}`);
  }
  const args = [
    '--import', './checks/test/preload.mjs',
    '--test',
    '--test-reporter=spec', '--test-reporter-destination=stdout',
    `--test-reporter=./${JUNIT}`, `--test-reporter-destination=${junitFile}`,
  ];
  if (testNamePattern) args.push(`--test-name-pattern=${testNamePattern}`);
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

  const requiredVendorBuilds = [
    ...(selected.includes('spec')
      ? [
        'vendor/dsh/vendor/loader/lib/index.js',
        'vendor/dsh/vendor/include/lib/index.js',
        'vendor/dsh/packages/client/ui-slots/lib/index.js',
        'vendor/dsh/packages/client/ui-renderer/lib/client.js',
        'vendor/dsh/packages/test-support/session-snapshot/lib/index.js',
        'vendor/dsh/packages/test-support/llm-mock-server/lib/index.js',
      ]
      : []),
    ...(selected.includes('e2e')
      ? ['vendor/dsh/packages/test-support/session-snapshot/lib/index.js']
      : []),
  ];
  const missingVendor = [...new Set(requiredVendorBuilds)].filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  if (missingVendor.length > 0) {
    fail(
      `vendor build missing (${missingVendor.join(', ')}); run:\n`
      + '  CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore && bash tools/dev/vendor-build.sh',
    );
    return;
  }

  const junitFile = options.coverage || selected.length > 1
    ? 'runtime/reports/test/junit.xml'
    : `runtime/reports/test/junit-${selected[0]}.xml`;

  const targets = options.coverage || selected.length > 1
    ? files.map((entry) => entry.rel)
    : (byLane.get(selected[0]) ?? []);

  if (targets.length === 0) {
    if (empty.length === selected.length && selected.length === 1 && options.allowEmpty) {
      for (const lane of empty) {
        process.stdout.write(`SKIP lane ${lane.id}: no suites yet (owner: ${lane.emptyOwner}); declared empty, not a pass\n`);
      }
      return;
    }
    fail('executedTests === 0 (no suite files selected)');
    return;
  }

  const junitPath = path.join(ROOT, junitFile);
  fs.rmSync(junitPath, { force: true });
  const run = runNode(targets, {
    coverage: options.coverage,
    junitFile,
    clean: options.client,
    testNamePattern: options.testNamePattern,
  });
  const skips = skipErrors(junitPath);
  const summary = fs.existsSync(junitPath)
    ? executedTestSummary(fs.readFileSync(junitPath, 'utf8'))
    : { total: 0, skipped: 0, executed: 0 };
  const laneCounts = selected.map((id) => `${id}=${byLane.get(id)?.length ?? 0}`).join(' ');
  process.stdout.write(`\ntest: ${targets.length} file(s), ${summary.executed} executed case(s) ${options.coverage ? 'with coverage ' : ''}(${laneCounts}) in ${run.wall.toFixed(1)}s\n`);
  // Where case time goes, by lane (summed case durations, not process wall
  // time). Not a gate: a CLI product's e2e share is
  // expected to dominate, and the policy asks why each expensive suite cannot be
  // cheaper, not whether the ratio crosses a line.
  if (fs.existsSync(junitPath)) {
    const byLane = suiteTimeByLane(fs.readFileSync(junitPath, 'utf8'));
    const total = [...byLane.values()].reduce((sum, value) => sum + value, 0);
    if (total > 0) {
      const parts = [...byLane.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([lane, seconds]) => `${lane} ${seconds.toFixed(1)}s (${((100 * seconds) / total).toFixed(1)}%)`);
      process.stdout.write(`test: test time by lane — ${parts.join(', ')}\n`);
    }
  }
  for (const lane of empty) {
    process.stdout.write(`SKIP lane ${lane.id}: no suites yet (owner: ${lane.emptyOwner}); declared empty, not a pass\n`);
  }
  if (skips.length > 0) {
    for (const error of skips) process.stderr.write(`test: ${error}\n`);
    process.exitCode = 1;
    return;
  }
  if (summary.executed <= 0) {
    process.stderr.write(`test: executedTests === 0 across ${targets.length} file(s); empty suite or unmatched filter cannot pass\n`);
    process.exitCode = run.status !== 0 ? run.status : 2;
    return;
  }
  process.exitCode = run.status;
}

main();
