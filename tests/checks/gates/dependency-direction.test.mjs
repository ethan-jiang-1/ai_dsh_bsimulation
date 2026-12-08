import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../helpers/paths.mjs';

/**
 * Faces are products, not module boundaries. A face may import another face's
 * library, but it must not import the judge aggregate (`checks/gates/index.ts`
 * pulls all 21 gates), a verify entry, a test suite, or the test runner. A
 * maintenance entry may import a `tests/helpers` fixture — that is the shared
 * fixture layer — but never an oracle suite. A test suite may import anything,
 * including the aggregate it exercises.
 *
 * The rule is enforced here rather than by a new gate: it is one property of
 * the tree, and this policy suite already owns the tree's shape checks.
 */
const IMPORT = /from\s+'([^']+)'|import\(\s*'([^']+)'\s*\)/g;
const SUITE = /\.(?:spec|e2e|entry|test)\.(?:mjs|ts|tsx)$/;
const AGGREGATES = new Set(['checks/gates/index.ts', 'checks/test/run.ts']);

function targetOf(rel, spec) {
  if (!spec.startsWith('.')) return null;
  const abs = path.resolve(path.dirname(path.join(ROOT, rel)), spec);
  return path.relative(ROOT, abs).split(path.sep).join('/');
}

/** One importer's violations; exported so the negative cases do not need a tree. */
export function directionProblems(rel, text) {
  const problems = [];
  for (const match of String(text).matchAll(IMPORT)) {
    const target = targetOf(rel, match[1] ?? match[2]);
    if (!target) continue;
    if (!rel.startsWith('checks/') && !rel.startsWith('tests/') && (AGGREGATES.has(target) || target.startsWith('checks/verify/'))) {
      problems.push(`${rel} imports the judge aggregate ${target}; import a library instead`);
    }
    if (!rel.startsWith('tests/') && SUITE.test(target)) {
      problems.push(`${rel} imports the suite ${target}; an entry may import a fixture, never a suite`);
    }
  }
  return problems;
}

function liveProblems() {
  const problems = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') walk(full);
      } else if (entry.name.endsWith('.mjs') || entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        const rel = path.relative(ROOT, full).split(path.sep).join('/');
        problems.push(...directionProblems(rel, fs.readFileSync(full, 'utf8')));
      }
    }
  };
  for (const dir of ['checks', 'probes', 'tools', 'tests']) walk(path.join(ROOT, dir));
  return problems;
}

test('a show analyzer imports the kernel, not the 21-gate aggregate', () => {
  assert.deepEqual(directionProblems('probes/analyze/runs.mjs', "import { repoRoot } from '../../checks/gates/index.ts';"), [
    'probes/analyze/runs.mjs imports the judge aggregate checks/gates/index.ts; import a library instead',
  ]);
  assert.deepEqual(directionProblems('probes/analyze/runs.mjs', "import { repoRoot } from '../../checks/gates/lib.ts';"), []);
});

test('an entry does not import a verify entry, a suite, or the runner', () => {
  assert.match(
    directionProblems('tools/dev/gui.mjs', "import { runAllGates } from '../../checks/verify/verify.ts';").join('\n'),
    /imports the judge aggregate checks\/verify\/verify\.ts/,
  );
  assert.match(
    directionProblems('checks/release/windows-canary.ts', "import { x } from '../../tests/lib/run/run.spec.mjs';").join('\n'),
    /imports the suite tests\/lib\/run\/run\.spec\.mjs/,
  );
  assert.match(
    directionProblems('probes/e2e/session.mjs', "import { x } from '../../checks/test/run.ts';").join('\n'),
    /imports the judge aggregate checks\/test\/run\.ts/,
  );
});

test('the fixture layer stays importable from an entry', () => {
  assert.deepEqual(
    directionProblems('checks/release/windows-canary.ts', "import { makeFakeDsh } from '../../tests/helpers/fake-dsh.mjs';"),
    [],
  );
});

test('the live tree keeps one-way dependencies', () => {
  assert.deepEqual(liveProblems(), []);
});
