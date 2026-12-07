import fs from 'node:fs';
import path from 'node:path';
import { stripSourceComments } from '../gates/lib.mjs';

/**
 * The test lane grammar: one file belongs to exactly one lane, and the suffix
 * names the evidence.
 *
 * The suffixes mirror DSH's vocabulary: `.spec` is the in-process unit spec,
 * `.e2e` runs the shipped product in a child process, `.entry` is the real
 * browser/host/tarball entry, and `.test` is reserved for the repository's
 * policy tests (DSH runs its policy tests with `node --test` and `.test.mjs`).
 * The `.test` suffix is **path-owned**: it only names the checks lane inside
 * `tests/checks/`. A `.test.mjs` anywhere else is an orphan, not a policy
 * suite, so the path and the suffix cannot disagree (CHARTER §11).
 */
export const LANES = [
  {
    id: 'checks',
    describe: 'the repository policy tests (gates, tools, probes)',
    owner: 'tests/checks/',
    suffix: '.test.mjs',
    suffixes: ['.test.mjs', '.test.ts', '.test.tsx'],
    required: true,
  },
  {
    id: 'spec',
    suffix: '.spec.mjs',
    suffixes: ['.spec.mjs', '.spec.ts', '.spec.tsx'],
    describe: 'in-process; no child process',
    required: true,
  },
  {
    id: 'e2e',
    suffix: '.e2e.mjs',
    suffixes: ['.e2e.mjs', '.e2e.ts', '.e2e.tsx'],
    describe: 'spawns the product',
    required: true,
  },
  {
    id: 'entry',
    suffix: '.entry.mjs',
    suffixes: ['.entry.mjs', '.entry.ts', '.entry.tsx'],
    describe: 'real browser, host, or tarball',
    required: true,
    // One real tarball entry is the stable keyless proof; the client browser
    // entry remains in the dispatch-only dom-smoke/dsh-page probes.
    emptyOk: true,
    emptyOwner: 'client-entry-lane',
  },
];

export const PRELOAD = 'checks/test/preload.mjs';
export const JUNIT = 'checks/report/junit.mjs';

/** Every suffix the walker collects; the grammar above is the authority. */
export const SUFFIXES = LANES.flatMap((lane) => lane.suffixes ?? (lane.suffix ? [lane.suffix] : []))
  .filter(Boolean)
  .sort((a, b) => b.length - a.length);

/**
 * Calls that pull a child process in through a test helper. A helper that boots
 * the real host belongs here even when its callers never mention `spawn`: the
 * lane a suite belongs to follows the product it drives, not the file that
 * happens to own the `spawn` call.
 */
const SPAWN_DOOR = /\b(bsim|initViaCli|advanceViaCli|seedReviewed|bootAndReplay)\s*\(/;
/** Direct child-process use, static import or dynamic import. */
const CHILD_PROCESS = /from\s+['"](?:node:)?child_process['"]|import\(\s*['"](?:node:)?child_process['"]\s*\)/;
const VITEST_IMPORT = /\bfrom\s+['"]vitest['"]|\bimport\s*\(\s*['"]vitest['"]\s*\)/;

/** True when a suite imports Vitest or uses `.tsx` (must execute via Vitest). */
export function isVitestSuite(root, rel) {
  const file = String(rel).split(path.sep).join('/').replace(/^\.\//, '');
  if (file.endsWith('.tsx')) return true;
  const full = path.join(root, file);
  if (!fs.existsSync(full)) return false;
  return VITEST_IMPORT.test(stripComments(fs.readFileSync(full, 'utf8')));
}

/** Return all repo-relative suite paths in `discover(root)` handled by Vitest. */
export function discoverVitestSuites(root) {
  const { files } = discover(root);
  return files.map((entry) => entry.rel).filter((rel) => isVitestSuite(root, rel));
}

export function isSuiteFile(name) {
  return SUFFIXES.some((suffix) => name.endsWith(suffix));
}

/** True when a suite reaches a child process, directly or through a helper. */
export function spawnsProcess(text) {
  return SPAWN_DOOR.test(text) || CHILD_PROCESS.test(text);
}

/** Strip comments so a predicate quoted in a comment cannot fail or pass a file. */
export function stripComments(text) {
  return stripSourceComments(text);
}

function laneById(id) {
  return LANES.find((lane) => lane.id === id) ?? null;
}

/**
 * Assign one repo-relative POSIX path to a lane.
 * Path-owned lanes win inside their path; outside it their suffix does not
 * exist, so a `.test.mjs` outside `tests/checks/` is an orphan. The remaining
 * suffixes do not overlap, so the runner's result and a shell glob agree.
 * @returns {{ lane: { id: string } } | { lane: null, orphan: true } | { lane: null, ambiguous: string[] }}
 */
export function assignLane(rel) {
  const file = String(rel).split(path.sep).join('/');
  const owned = LANES.filter((lane) => lane.owner && file.startsWith(lane.owner));
  if (owned.length === 1) return { lane: owned[0] };
  if (owned.length > 1) return { lane: null, ambiguous: owned.map((lane) => lane.id) };

  // A path-owned lane's suffix is not a free-floating name: it only applies
  // under its owner. Otherwise `tests/contracts/x.test.mjs` would silently
  // become a policy suite and the census would bless it.
  const matching = LANES
    .flatMap((lane) => {
      if (lane.owner) return [];
      const suffixes = lane.suffixes ?? (lane.suffix ? [lane.suffix] : []);
      return suffixes
        .filter((suffix) => file.endsWith(suffix))
        .map((suffix) => ({ lane, suffix }));
    })
    .sort((a, b) => b.suffix.length - a.suffix.length);
  if (matching.length === 0) return { lane: null, orphan: true };
  const longest = matching[0].suffix.length;
  const winners = matching.filter((item) => item.suffix.length === longest).map((item) => item.lane);
  if (winners.length > 1) return { lane: null, ambiguous: winners.map((lane) => lane.id) };
  return { lane: winners[0] };
}

function walkTests(root) {
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (isSuiteFile(entry.name)) out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  };
  const tests = path.join(root, 'tests');
  if (fs.existsSync(tests)) walk(tests);
  return out.sort();
}

/**
 * Walk `tests/**` and place every suite in its lane.
 * @returns {{ files: Array<{rel: string, lane: string}>, byLane: Map<string, string[]>, orphans: string[], ambiguous: Array<{rel: string, lanes: string[]}> }}
 */
export function discover(root) {
  const files = [];
  const byLane = new Map(LANES.map((lane) => [lane.id, []]));
  const orphans = [];
  const ambiguous = [];
  for (const rel of walkTests(root)) {
    const placed = assignLane(rel);
    if (placed.orphan) {
      orphans.push(rel);
      continue;
    }
    if (placed.ambiguous) {
      ambiguous.push({ rel, lanes: placed.ambiguous });
      continue;
    }
    files.push({ rel, lane: placed.lane.id });
    byLane.get(placed.lane.id).push(rel);
  }
  return { files, byLane, orphans, ambiguous };
}

/**
 * Why a file breaks the grammar. A spec must not start a child process; an e2e
 * suite must start one; the checks lane must use its own `.test.mjs` suffix so
 * the name matches the path.
 * @returns {string | null} the reason, or null when the file keeps its lane
 */
export function misdeclaration(rel, text) {
  const lane = assignLane(rel).lane;
  if (!lane) return null;
  if (lane.id === 'checks') {
    const allowed = lane.suffixes ?? [lane.suffix];
    if (!allowed.some((suffix) => String(rel).endsWith(suffix))) {
      return String(rel).endsWith('.mjs') ? 'a checks suite must end .test.mjs' : 'a checks suite must end .test.ts or .test.tsx';
    }
  }
  const body = stripComments(text);
  if (lane.id === 'spec') {
    if (CHILD_PROCESS.test(body)) return 'imports child_process';
    const door = body.match(SPAWN_DOOR);
    if (door) return `calls ${door[1]}()`;
    return null;
  }
  if (lane.id === 'e2e' && !spawnsProcess(body)) return 'does not spawn the product';
  return null;
}

/** Scan the live tree; returns `[{rel, reason}]` for every lane. */
export function laneViolations(root) {
  const out = [];
  for (const rel of walkTests(root)) {
    const reason = misdeclaration(rel, fs.readFileSync(path.join(root, rel), 'utf8'));
    if (reason) out.push({ rel, reason });
  }
  return out;
}

/** Count skipped cases per file from the JUnit report. */
export function skippedByFile(xml) {
  const out = new Map();
  const pattern = /<testcase\b[^>]*classname="([^"]+)"[^>]*?(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  let match;
  while ((match = pattern.exec(String(xml)))) {
    const body = match[2] ?? '';
    if (/<skipped\b/.test(body)) {
      const file = match[1].replace(/^\.\//, '');
      out.set(file, (out.get(file) ?? 0) + 1);
    }
  }
  return out;
}

/** Count total, skipped, and executed leaf testcases from a JUnit XML report. */
export function executedTestSummary(xml) {
  let total = 0;
  let skipped = 0;
  const pattern = /<testcase\b[^>]*?(?:\/>|>([\s\S]*?)<\/testcase>)/g;
  let match;
  while ((match = pattern.exec(String(xml ?? '')))) {
    total += 1;
    if (match[1] && /<skipped\b/.test(match[1])) skipped += 1;
  }
  return { total, skipped, executed: Math.max(0, total - skipped) };
}

/**
 * Sum a JUnit report's per-suite times into lane totals. The report names each
 * suite by its repo-relative path, so the lane of a suite is the lane of that
 * path — no second map to drift from `discover()`.
 * @param {string} xml - a JUnit XML report
 * @returns {Map<string, number>} lane id -> seconds
 */
export function suiteTimeByLane(xml) {
  const out = new Map();
  for (const match of String(xml ?? '').matchAll(/<testsuite\b([^>]*)>/g)) {
    const attrs = match[1];
    const name = /\bname="([^"]+)"/.exec(attrs)?.[1];
    const time = Number(/\btime="([0-9.]+)"/.exec(attrs)?.[1] ?? 0);
    if (!name || !Number.isFinite(time)) continue;
    const lane = laneOf(name.replace(/^\.\//, ''));
    if (!lane) continue;
    out.set(lane, (out.get(lane) ?? 0) + time);
  }
  return out;
}

/** Map a JUnit classname (repo-relative path) to its lane id, or null. */
export function laneOf(rel) {
  const placed = assignLane(rel);
  return placed.lane ? placed.lane.id : null;
}

/** The suite name without its lane suffix: `a/b.e2e.mjs` → `a/b`. */
export function suiteName(rel) {
  return String(rel).replace(/(\.spec|\.e2e|\.entry|\.test)\.(?:mjs|ts|tsx)$/, '');
}

/** The number of `test(` cases in a suite source; comments are stripped. */
export function testCount(text) {
  return (stripComments(text).match(/\btest\s*\(/g) ?? []).length;
}

/** The tracked baseline for the suite set; a matching tree is not re-derived. */
export const SUITE_CENSUS = 'checks/test/suite-census.json';

function readCensus(root) {
  const file = path.join(root, SUITE_CENSUS);
  if (!fs.existsSync(file)) return { error: `missing tracked suite census: ${SUITE_CENSUS}` };
  let value;
  try {
    value = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return { error: `invalid tracked suite census: ${error.message}` };
  }
  if (!value || value.schema !== 2 || !value.suites || typeof value.suites !== 'object' || Array.isArray(value.suites)) {
    return { error: 'invalid tracked suite census: expected schema 2 and a suites object; run pnpm test:census' };
  }
  for (const [rel, entry] of Object.entries(value.suites)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)
      || typeof entry.lane !== 'string' || entry.lane === ''
      || !Number.isInteger(entry.tests) || entry.tests < 0) {
      return { error: `invalid tracked suite census entry for ${rel}: expected { lane, tests }; run pnpm test:census` };
    }
  }
  return { suites: value.suites };
}

/**
 * Every suite in the census must still exist with the same lane, and every live
 * suite must be in the census. A removed suite is the one case disk cannot show,
 * which is why the baseline is tracked.
 * @returns {string[]} one message per difference, each naming the path and lane
 */
export function censusErrors(root) {
  const loaded = readCensus(root);
  if (loaded.error) return [loaded.error];
  const live = new Map(discover(root).files.map((entry) => [entry.rel, entry.lane]));
  const census = loaded.suites;
  const errors = [];
  for (const [rel, entry] of Object.entries(census)) {
    const liveLane = live.get(rel);
    if (!liveLane) {
      errors.push(`suite missing from the live tree: ${rel} (lane ${entry.lane}); restore it or run pnpm test:census`);
      continue;
    }
    if (liveLane !== entry.lane) {
      errors.push(`suite changed lane: ${rel} (census ${entry.lane}, live ${liveLane}); run pnpm test:census to accept the move`);
    }
    const count = testCount(fs.readFileSync(path.join(root, rel), 'utf8'));
    if (entry.tests !== count) {
      errors.push(`suite test count changed: ${rel} (census ${entry.tests}, live ${count}); run pnpm test:census`);
    }
  }
  for (const [rel, lane] of live) {
    if (!Object.hasOwn(census, rel)) {
      errors.push(`suite is not in the tracked census: ${rel} (lane ${lane}); run pnpm test:census`);
    }
  }
  return errors;
}

/** Write the live suite set to the tracked census; the deliberate update path. */
export function writeCensus(root) {
  const { files } = discover(root);
  const suites = {};
  for (const entry of files) {
    suites[entry.rel] = {
      lane: entry.lane,
      tests: testCount(fs.readFileSync(path.join(root, entry.rel), 'utf8')),
    };
  }
  const file = path.join(root, SUITE_CENSUS);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ schema: 2, suites }, null, 2)}\n`, 'utf8');
  return { file, count: files.length };
}

export { laneById };
