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
  isVitestSuite,
  laneOf,
  skippedByFile,
  laneViolations,
  suiteTimeByLane,
} from './lanes.mjs';

const THIS_FILE = fileURLToPath(import.meta.url);
const RUNNER_REPO = path.resolve(path.dirname(THIS_FILE), '../..');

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
const COVERAGE_THRESHOLDS = { lines: 90, branches: 80, functions: 90 };
const NODE_COVERAGE_SCOPE = [
  '--experimental-test-coverage',
  '--test-coverage-include=packages/bizsim-pack/**',
  '--test-coverage-exclude=**/bsim-data-*/**',
  '--test-coverage-exclude=packages/bizsim-pack/client/**',
];
const COVERAGE = [
  ...NODE_COVERAGE_SCOPE,
  `--test-coverage-lines=${COVERAGE_THRESHOLDS.lines}`,
  `--test-coverage-branches=${COVERAGE_THRESHOLDS.branches}`,
  `--test-coverage-functions=${COVERAGE_THRESHOLDS.functions}`,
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

function relPosix(root, file) {
  let clean = String(file ?? '').trim().replace(/\?.*$/, '').replaceAll('\\', '/');
  if (!clean) return '';
  if (path.isAbsolute(clean) || /^[A-Za-z]:\//.test(clean)) {
    let rel = path.relative(root, clean).split(path.sep).join('/');
    if (rel.startsWith('..')) {
      try {
        rel = path.relative(fs.realpathSync(root), fs.realpathSync(clean)).split(path.sep).join('/');
      } catch {
        // Keep best-effort relative path when the source is virtual or deleted.
      }
    }
    return rel;
  }
  return clean.replace(/^\.\//, '');
}

/**
 * Union-merge multiple LCOV reports keyed by normalized repo-relative `SF:` paths.
 * Sums `DA:`/`FNDA:`/`BRDA:` hit counts across runtimes instead of overwriting duplicate `SF:` entries.
 */
export function mergeLcovTexts(
  root,
  texts,
  { prefix = 'packages/bizsim-pack/', excludePrefixes = ['packages/bizsim-pack/client/'] } = {},
) {
  const byFile = new Map();
  for (const text of texts) {
    let current = null;
    for (const raw of String(text ?? '').split('\n')) {
      const line = raw.trim();
      if (line.startsWith('SF:')) {
        const sf = relPosix(root, line.slice(3));
        const allowed = sf.startsWith(prefix) && !excludePrefixes.some((ex) => sf.startsWith(ex));
        if (!allowed) {
          current = null;
          continue;
        }
        current = byFile.get(sf) ?? {
          fnLines: new Map(),
          fnHits: new Map(),
          lines: new Map(),
          branches: new Map(),
        };
        byFile.set(sf, current);
        continue;
      }
      if (!current) continue;
      if (line === 'end_of_record') {
        current = null;
      } else if (line.startsWith('FN:')) {
        const rest = line.slice(3);
        const comma = rest.indexOf(',');
        if (comma > 0) {
          const lineNo = Number(rest.slice(0, comma));
          const name = rest.slice(comma + 1);
          const prev = current.fnLines.get(name);
          if (Number.isFinite(lineNo) && (prev === undefined || lineNo < prev)) {
            current.fnLines.set(name, lineNo);
          }
        }
      } else if (line.startsWith('FNDA:')) {
        const rest = line.slice(5);
        const comma = rest.indexOf(',');
        if (comma > 0) {
          const hits = Number(rest.slice(0, comma)) || 0;
          const name = rest.slice(comma + 1);
          current.fnHits.set(name, (current.fnHits.get(name) ?? 0) + hits);
        }
      } else if (line.startsWith('DA:')) {
        const [lineRaw, hitsRaw] = line.slice(3).split(',');
        const lineNo = Number(lineRaw);
        const hits = Number(hitsRaw) || 0;
        if (Number.isFinite(lineNo)) {
          current.lines.set(lineNo, (current.lines.get(lineNo) ?? 0) + hits);
        }
      } else if (line.startsWith('BRDA:')) {
        const [bLineRaw, blockRaw, branchRaw, takenRaw] = line.slice(5).split(',');
        const bLine = Number(bLineRaw);
        const block = Number(blockRaw);
        if (!Number.isFinite(bLine) || !Number.isFinite(block) || branchRaw === undefined) continue;
        const key = `${bLine},${block},${branchRaw}`;
        const prev = current.branches.get(key);
        if (takenRaw === '-' || takenRaw === '' || takenRaw === undefined) {
          if (prev === undefined) current.branches.set(key, null);
        } else {
          const hits = Number(takenRaw) || 0;
          current.branches.set(key, (typeof prev === 'number' ? prev : 0) + hits);
        }
      }
    }
  }

  const chunks = [];
  for (const file of [...byFile.keys()].sort()) {
    const entry = byFile.get(file);
    chunks.push('TN:');
    chunks.push(`SF:${file}`);
    const fnNames = [...new Set([...entry.fnLines.keys(), ...entry.fnHits.keys()])];
    for (const name of fnNames) {
      if (entry.fnLines.has(name)) chunks.push(`FN:${entry.fnLines.get(name)},${name}`);
    }
    let fnh = 0;
    for (const name of fnNames) {
      const hits = entry.fnHits.get(name) ?? 0;
      if (hits > 0) fnh += 1;
      chunks.push(`FNDA:${hits},${name}`);
    }
    chunks.push(`FNF:${fnNames.length}`);
    chunks.push(`FNH:${fnh}`);

    const branchKeys = [...entry.branches.keys()].sort((a, b) => {
      const [al, ab, ar] = a.split(',');
      const [bl, bb, br] = b.split(',');
      return Number(al) - Number(bl) || Number(ab) - Number(bb) || String(ar).localeCompare(String(br));
    });
    let brh = 0;
    for (const key of branchKeys) {
      const val = entry.branches.get(key);
      if (typeof val === 'number' && val > 0) brh += 1;
      chunks.push(`BRDA:${key},${val === null ? '-' : val}`);
    }
    chunks.push(`BRF:${branchKeys.length}`);
    chunks.push(`BRH:${brh}`);

    const lineNos = [...entry.lines.keys()].sort((a, b) => a - b);
    let lh = 0;
    for (const lineNo of lineNos) {
      const hits = entry.lines.get(lineNo) ?? 0;
      if (hits > 0) lh += 1;
      chunks.push(`DA:${lineNo},${hits}`);
    }
    chunks.push(`LF:${lineNos.length}`);
    chunks.push(`LH:${lh}`);
    chunks.push('end_of_record');
  }
  return chunks.length > 0 ? `${chunks.join('\n')}\n` : '';
}

export function lcovTotals(text) {
  let lf = 0;
  let lh = 0;
  let brf = 0;
  let brh = 0;
  let fnf = 0;
  let fnh = 0;
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('LF:')) lf += Number(line.slice(3)) || 0;
    else if (line.startsWith('LH:')) lh += Number(line.slice(3)) || 0;
    else if (line.startsWith('BRF:')) brf += Number(line.slice(4)) || 0;
    else if (line.startsWith('BRH:')) brh += Number(line.slice(4)) || 0;
    else if (line.startsWith('FNF:')) fnf += Number(line.slice(4)) || 0;
    else if (line.startsWith('FNH:')) fnh += Number(line.slice(4)) || 0;
  }
  const pct = (hit, total) => (total > 0 ? (100 * hit) / total : 100);
  return {
    lf, lh, brf, brh, fnf, fnh,
    linePct: pct(lh, lf),
    branchPct: pct(brh, brf),
    functionPct: pct(fnh, fnf),
  };
}

function combinedThresholdErrors(lcovText) {
  const t = lcovTotals(lcovText);
  const errors = [];
  if (t.linePct < COVERAGE_THRESHOLDS.lines) {
    errors.push(`combined line coverage ${t.linePct.toFixed(2)}% is below ${COVERAGE_THRESHOLDS.lines}% (${t.lh}/${t.lf})`);
  }
  if (t.branchPct < COVERAGE_THRESHOLDS.branches) {
    errors.push(`combined branch coverage ${t.branchPct.toFixed(2)}% is below ${COVERAGE_THRESHOLDS.branches}% (${t.brh}/${t.brf})`);
  }
  if (t.functionPct < COVERAGE_THRESHOLDS.functions) {
    errors.push(`combined function coverage ${t.functionPct.toFixed(2)}% is below ${COVERAGE_THRESHOLDS.functions}% (${t.fnh}/${t.fnf})`);
  }
  return errors;
}

export function normalizeVitestJunit(root, xml) {
  const rewriteSuite = (full, attrs, body = '') => {
    const rawName = /\bname="([^"]+)"/.exec(attrs)?.[1] ?? '';
    const rel = relPosix(root, rawName);
    if (!rel) return full;
    const nextAttrs = attrs.replace(/\bname="([^"]+)"/, `name="${rel}"`);
    if (!body) return `<testsuite${nextAttrs}/>`;
    const nextBody = body.replace(/(<testcase\b[^>]*\bclassname=")([^"]*)(")/g, `$1${rel}$3`);
    return `<testsuite${nextAttrs}>${nextBody}</testsuite>`;
  };
  return String(xml ?? '')
    .replace(/<testsuite\b([^>]*)>([\s\S]*?)<\/testsuite>/g, (full, attrs, body) => rewriteSuite(full, attrs, body))
    .replace(/<testsuite\b([^>]*?)\/>/g, (full, attrs) => rewriteSuite(full, attrs));
}

export function mergeJunitReports(reports) {
  const suites = [];
  let tests = 0;
  let failures = 0;
  let errors = 0;
  let time = 0;
  for (const xml of reports) {
    const pattern = /<testsuite\b([^>]*)>(?:[\s\S]*?<\/testsuite>)|<testsuite\b[^>]*?\/>/g;
    let match;
    while ((match = pattern.exec(String(xml ?? '')))) {
      suites.push(match[0]);
      const attrs = /\b<testsuite\b([^>]*)/.exec(match[0])?.[1] ?? '';
      tests += Number(/\btests="(\d+)"/.exec(attrs)?.[1] ?? 0);
      failures += Number(/\bfailures="(\d+)"/.exec(attrs)?.[1] ?? 0);
      errors += Number(/\berrors="(\d+)"/.exec(attrs)?.[1] ?? 0);
      time += Number(/\btime="([0-9.]+)"/.exec(attrs)?.[1] ?? 0);
    }
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<testsuites tests="${tests}" failures="${failures}" errors="${errors}" time="${time.toFixed(6)}">`,
    ...suites,
    '</testsuites>',
    '',
  ].join('\n');
}

function runNode(files, {
  coverage,
  junitFile,
  lcovFile,
  clean = false,
  splitWithVitest = false,
  testNamePattern = null,
}) {
  const tsxFiles = files.filter((file) => file.endsWith('.tsx'));
  if (tsxFiles.length > 0) {
    throw new Error(`node --test cannot run .tsx suites directly: ${tsxFiles.join(', ')}`);
  }
  const args = [
    '--import', './checks/test/preload.mjs',
    '--test',
    '--test-reporter=spec', '--test-reporter-destination=stdout',
    `--test-reporter=./${JUNIT}`, `--test-reporter-destination=${junitFile}`,
  ];
  if (testNamePattern) args.push(`--test-name-pattern=${testNamePattern}`);
  if (coverage) {
    const flags = clean
      ? CLIENT_COVERAGE
      : splitWithVitest
        ? [...NODE_COVERAGE_SCOPE, '--test-coverage-exclude=packages/bizsim-pack/src/client/**', '--test-coverage-exclude=packages/bizsim-pack/src/shared/**']
        : COVERAGE;
    args.push('--test-reporter=lcov', `--test-reporter-destination=${lcovFile}`);
    args.push(...flags);
  }
  args.push(...files);
  const started = Date.now();
  const childEnv = { ...process.env };
  delete childEnv.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit', env: childEnv });
  return { status: result.status ?? 1, signal: result.signal ?? null, wall: (Date.now() - started) / 1000 };
}

function runVitest(files, { coverage, junitFile, testNamePattern = null }) {
  const binName = process.platform === 'win32' ? 'vitest.cmd' : 'vitest';
  const localBin = path.join(ROOT, 'node_modules/.bin', binName);
  const vitestBin = fs.existsSync(localBin) ? localBin : path.join(RUNNER_REPO, 'node_modules/.bin', binName);
  if (!fs.existsSync(vitestBin)) {
    process.stderr.write(`test: missing vitest binary at ${vitestBin}\n`);
    return { status: 2, signal: null, wall: 0 };
  }
  const args = [
    'run',
    '--config', path.join(ROOT, 'vitest.config.ts'),
    '--project', 'client',
    '--reporter=default',
    '--reporter=junit',
    `--outputFile.junit=${junitFile}`,
  ];
  if (testNamePattern) args.push('-t', testNamePattern);
  if (coverage) args.push('--coverage');
  args.push(...files);
  const started = Date.now();
  const childEnv = { ...process.env };
  delete childEnv.NODE_TEST_CONTEXT;
  const result = spawnSync(vitestBin, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: childEnv,
    shell: process.platform === 'win32',
  });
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

  const vitestAll = targets.filter((rel) => isVitestSuite(ROOT, rel));
  const nodeAll = targets.filter((rel) => !isVitestSuite(ROOT, rel));
  const clientVitestOnly = options.client && vitestAll.length > 0;
  const vitestTargets = vitestAll;
  const nodeTargets = clientVitestOnly ? [] : nodeAll;
  const activeTargets = [...nodeTargets, ...vitestTargets];

  const finalLcovRel = options.client ? 'runtime/reports/test/lcov-client.info' : 'runtime/reports/test/lcov.info';
  const finalLcovPath = path.join(ROOT, finalLcovRel);
  const nodeLcovRel = 'runtime/reports/test/lcov-node.info';
  const nodeLcovPath = path.join(ROOT, nodeLcovRel);
  const vitestLcovPath = path.join(ROOT, 'runtime/reports/test/vitest-coverage/lcov.info');
  if (options.coverage) {
    fs.rmSync(finalLcovPath, { force: true });
    fs.rmSync(nodeLcovPath, { force: true });
    fs.rmSync(vitestLcovPath, { force: true });
  }

  const nodeJunitRel = vitestTargets.length > 0 ? 'runtime/reports/test/junit-node.tmp.xml' : junitFile;
  const vitestJunitRel = nodeTargets.length > 0 ? 'runtime/reports/test/junit-vitest.tmp.xml' : junitFile;
  const nodeJunitPath = path.join(ROOT, nodeJunitRel);
  const vitestJunitPath = path.join(ROOT, vitestJunitRel);
  fs.rmSync(nodeJunitPath, { force: true });
  fs.rmSync(vitestJunitPath, { force: true });

  let status = 0;
  let totalWall = 0;
  const missingReports = [];
  const reports = [];

  if (nodeTargets.length > 0) {
    const nodeRun = runNode(nodeTargets, {
      coverage: options.coverage,
      junitFile: nodeJunitRel,
      lcovFile: vitestTargets.length > 0 ? nodeLcovRel : finalLcovRel,
      clean: options.client,
      splitWithVitest: vitestTargets.length > 0,
      testNamePattern: options.testNamePattern,
    });
    totalWall += nodeRun.wall;
    if (nodeRun.status !== 0) status = nodeRun.status;
    if (fs.existsSync(nodeJunitPath)) {
      reports.push(fs.readFileSync(nodeJunitPath, 'utf8'));
    } else {
      missingReports.push(nodeJunitRel);
    }
  }

  if (vitestTargets.length > 0) {
    const vitestRun = runVitest(vitestTargets, {
      coverage: options.coverage,
      junitFile: vitestJunitRel,
      testNamePattern: options.testNamePattern,
    });
    totalWall += vitestRun.wall;
    if (vitestRun.status !== 0 && status === 0) status = vitestRun.status;
    if (fs.existsSync(vitestJunitPath)) {
      reports.push(normalizeVitestJunit(ROOT, fs.readFileSync(vitestJunitPath, 'utf8')));
    } else {
      missingReports.push(vitestJunitRel);
    }
  }

  if (nodeTargets.length > 0 && vitestTargets.length > 0) {
    fs.rmSync(nodeJunitPath, { force: true });
    fs.rmSync(vitestJunitPath, { force: true });
    if (reports.length > 0) {
      fs.writeFileSync(junitPath, mergeJunitReports(reports), 'utf8');
    }
  } else if (vitestTargets.length > 0 && reports.length > 0) {
    fs.writeFileSync(junitPath, reports[0], 'utf8');
  }

  let thresholdErrors = [];
  if (options.coverage && vitestTargets.length > 0) {
    const lcovInputs = [];
    if (nodeTargets.length > 0 && fs.existsSync(nodeLcovPath)) {
      lcovInputs.push(fs.readFileSync(nodeLcovPath, 'utf8'));
      fs.rmSync(nodeLcovPath, { force: true });
    }
    if (fs.existsSync(vitestLcovPath)) {
      lcovInputs.push(fs.readFileSync(vitestLcovPath, 'utf8'));
    }
    const mergedLcov = mergeLcovTexts(ROOT, lcovInputs, {
      prefix: options.client ? 'packages/bizsim-pack/src/client/' : 'packages/bizsim-pack/',
    });
    fs.writeFileSync(finalLcovPath, mergedLcov, 'utf8');
    if (!options.client) thresholdErrors = combinedThresholdErrors(mergedLcov);
  }

  const skips = missingReports.length > 0
    ? missingReports.map((rel) => `missing JUnit report from child runner (${rel})`)
    : skipErrors(junitPath);
  const summary = fs.existsSync(junitPath)
    ? executedTestSummary(fs.readFileSync(junitPath, 'utf8'))
    : { total: 0, skipped: 0, executed: 0 };
  const laneCounts = selected.map((id) => `${id}=${byLane.get(id)?.length ?? 0}`).join(' ');
  process.stdout.write(`\ntest: ${activeTargets.length} file(s), ${summary.executed} executed case(s) ${options.coverage ? 'with coverage ' : ''}(${laneCounts}) in ${totalWall.toFixed(1)}s\n`);
  // Where case time goes, by lane (summed case durations, not process wall
  // time). Not a gate: a CLI product's e2e share is
  // expected to dominate, and the policy asks why each expensive suite cannot be
  // cheaper, not whether the ratio crosses a line.
  if (fs.existsSync(junitPath)) {
    const byLaneTimes = suiteTimeByLane(fs.readFileSync(junitPath, 'utf8'));
    const total = [...byLaneTimes.values()].reduce((sum, value) => sum + value, 0);
    if (total > 0) {
      const parts = [...byLaneTimes.entries()]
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
  if (thresholdErrors.length > 0) {
    for (const error of thresholdErrors) process.stderr.write(`test: ${error}\n`);
    process.exitCode = status !== 0 ? status : 1;
    return;
  }
  if (summary.executed <= 0) {
    process.stderr.write(`test: executedTests === 0 across ${activeTargets.length} file(s); empty suite or unmatched filter cannot pass\n`);
    process.exitCode = status !== 0 ? status : 2;
    return;
  }
  process.exitCode = status;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(THIS_FILE);
  } catch {
    return path.resolve(process.argv[1]) === THIS_FILE;
  }
}

if (isMainModule()) main();
