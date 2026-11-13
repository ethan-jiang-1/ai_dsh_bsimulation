import fs from 'node:fs';
import path from 'node:path';

/**
 * The test lane grammar: one file belongs to exactly one lane.
 *
 * A lane is a cost + entry class, not a subject. The suffix declares it; this
 * module is the only place that reads the declaration, so the runner, the
 * discovery guard, and the policy page cannot drift apart.
 *
 * `tests/checks/` is path-owned: those suites exercise the dev gates themselves
 * (some spawn `node`, some only read files) and are always one lane.
 */
export const LANES = [
  {
    id: 'checks',
    describe: 'the dev gates and audits themselves',
    owner: 'tests/checks/',
    required: true,
  },
  {
    id: 'unit',
    suffix: '.test.mjs',
    describe: 'in-process; no child process',
    required: true,
  },
  {
    id: 'proc',
    suffix: '.proc.test.mjs',
    describe: 'spawns the product',
    required: true,
  },
  {
    id: 'entry',
    suffix: '.entry.test.mjs',
    describe: 'real browser, host, or tarball',
    required: true,
    // Empty until the client entry lane lands; the owner is named so an empty
    // lane is a visible state, never a silent pass.
    emptyOk: true,
    emptyOwner: 'client-module-graph',
  },
];

export const PRELOAD = 'checks/test/preload.mjs';
export const JUNIT = 'checks/report/junit.mjs';

/** Calls that pull a child process in through a test helper. */
const SPAWN_DOOR = /\b(bsim|initViaCli|advanceViaCli|seedReviewed)\s*\(/;
/** Direct child-process use, static import or dynamic import. */
const CHILD_PROCESS = /from\s+['"](?:node:)?child_process['"]|import\(\s*['"](?:node:)?child_process['"]\s*\)/;

/** Strip comments so a predicate quoted in a comment cannot fail or pass a file. */
export function stripComments(text) {
  return String(text)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

function laneById(id) {
  return LANES.find((lane) => lane.id === id) ?? null;
}

/**
 * Assign one repo-relative POSIX path to a lane.
 * Path-owned lanes win; otherwise the longest matching suffix wins, so
 * `.proc.test.mjs` cannot fall through to the `.test.mjs` unit lane.
 * @returns {{ lane: object } | { lane: null, orphan: true } | { lane: null, ambiguous: string[] }}
 */
export function assignLane(rel) {
  const file = String(rel).split(path.sep).join('/');
  const owned = LANES.filter((lane) => lane.owner && file.startsWith(lane.owner));
  if (owned.length === 1) return { lane: owned[0] };
  if (owned.length > 1) return { lane: null, ambiguous: owned.map((lane) => lane.id) };

  const matching = LANES
    .filter((lane) => lane.suffix && file.endsWith(lane.suffix))
    .sort((a, b) => b.suffix.length - a.suffix.length);
  if (matching.length === 0) return { lane: null, orphan: true };
  const longest = matching[0].suffix.length;
  const winners = matching.filter((lane) => lane.suffix.length === longest);
  if (winners.length > 1) return { lane: null, ambiguous: winners.map((lane) => lane.id) };
  return { lane: winners[0] };
}

function walkTests(root) {
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.test.mjs')) out.push(path.relative(root, full).split(path.sep).join('/'));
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
 * Why a unit-lane file is misdeclared. A unit suite must not start a child
 * process; if it does, it is a `*.proc.test.mjs` (or the spawn is a test bug).
 * @returns {string | null} the reason, or null when the file keeps its lane
 */
export function misdeclaration(rel, text) {
  if (assignLane(rel).lane?.id !== 'unit') return null;
  const body = stripComments(text);
  if (CHILD_PROCESS.test(body)) return 'imports child_process';
  const door = body.match(SPAWN_DOOR);
  if (door) return `calls ${door[1]}()`;
  return null;
}

/** Scan the live tree; returns `[{rel, reason}]`. */
export function laneViolations(root) {
  const { byLane } = discover(root);
  const out = [];
  for (const rel of byLane.get('unit') ?? []) {
    const reason = misdeclaration(rel, fs.readFileSync(path.join(root, rel), 'utf8'));
    if (reason) out.push({ rel, reason });
  }
  return out;
}

/** Count skipped cases per file from the JUnit report. */
export function skippedByFile(xml) {
  const out = new Map();
  const pattern = /<testcase\b[^>]*classname="([^"]+)"[^>]*>\s*<skipped\s*\/>/g;
  let match;
  while ((match = pattern.exec(String(xml)))) {
    out.set(match[1], (out.get(match[1]) ?? 0) + 1);
  }
  return out;
}

/** Map a JUnit classname (repo-relative path) to its lane id, or null. */
export function laneOf(rel) {
  const placed = assignLane(rel);
  return placed.lane ? placed.lane.id : null;
}

export { laneById };

/** The suite name without its lane suffix: `a/b.proc.test.mjs` → `a/b`. */
export function suiteName(rel) {
  return String(rel).replace(/(\.proc|\.entry)?\.test\.mjs$/, '');
}
