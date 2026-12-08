import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../../helpers/paths.mjs'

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
const IMPORT = /from\s+(['"])([^'"]+)\1|import\(\s*(['"])([^'"]+)\3\s*\)/g
const SUITE = /\.(?:spec|e2e|entry|test)\.(?:mjs|ts|tsx)$/
const AGGREGATES = new Set(['checks/gates/index.ts', 'checks/test/run.ts'])

function targetOf(rel: string, spec: string): string | null {
  if (!spec.startsWith('.')) return null
  const abs = path.resolve(path.dirname(path.join(ROOT, rel)), spec)
  return path.relative(ROOT, abs).split(path.sep).join('/')
}

/** One importer's violations; exported so the negative cases do not need a tree. */
export function directionProblems(rel: string, text: string): string[] {
  const problems: string[] = []
  for (const match of text.matchAll(IMPORT)) {
    const spec = match[2] ?? match[4]
    if (!spec) continue
    const target = targetOf(rel, spec)
    if (!target) continue
    if (!rel.startsWith('checks/') && !rel.startsWith('tests/') && (AGGREGATES.has(target) || target.startsWith('checks/verify/'))) {
      problems.push(`${rel} imports the judge aggregate ${target}; import a library instead`)
    }
    if (!rel.startsWith('tests/') && SUITE.test(target)) {
      problems.push(`${rel} imports the suite ${target}; an entry may import a fixture, never a suite`)
    }
  }
  return problems
}

function liveProblems(): string[] {
  const problems: string[] = []
  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules') walk(full)
      } else if (entry.name.endsWith('.mjs') || entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        const rel = path.relative(ROOT, full).split(path.sep).join('/')
        problems.push(...directionProblems(rel, fs.readFileSync(full, 'utf8')))
      }
    }
  }
  for (const dir of ['checks', 'probes', 'tools', 'tests']) walk(path.join(ROOT, dir))
  return problems
}

test('a show analyzer imports the kernel, not the 21-gate aggregate', () => {
  assert.deepEqual(directionProblems('probes/analyze/runs.mjs', "import { repoRoot } from '../../checks/gates/index.ts';"), [
    'probes/analyze/runs.mjs imports the judge aggregate checks/gates/index.ts; import a library instead',
  ])
  assert.deepEqual(directionProblems('probes/analyze/runs.mjs', "import { repoRoot } from '../../checks/gates/lib.ts';"), [])
})

test('an entry does not import a verify entry, a suite, or the runner', () => {
  assert.match(
    directionProblems('tools/dev/gui.mjs', "import { runAllGates } from '../../checks/verify/verify.ts';").join('\n'),
    /imports the judge aggregate checks\/verify\/verify\.ts/,
  )
  assert.match(
    directionProblems('checks/release/windows-canary.ts', "import { x } from '../../tests/lib/run/run.spec.mjs';").join('\n'),
    /imports the suite tests\/lib\/run\/run\.spec\.mjs/,
  )
  assert.match(
    directionProblems('probes/e2e/session.mjs', "import { x } from '../../checks/test/run.ts';").join('\n'),
    /imports the judge aggregate checks\/test\/run\.ts/,
  )
})

test('double-quoted imports and TS lane suffixes are enforced', () => {
  assert.deepEqual(
    directionProblems('probes/analyze/runs.ts', 'import { repoRoot } from "../../checks/gates/index.ts"'),
    ['probes/analyze/runs.ts imports the judge aggregate checks/gates/index.ts; import a library instead'],
  )
  assert.deepEqual(
    directionProblems('probes/e2e/session.ts', 'await import("../../checks/test/run.ts")'),
    ['probes/e2e/session.ts imports the judge aggregate checks/test/run.ts; import a library instead'],
  )
  assert.match(
    directionProblems('tools/dev/gui.ts', 'import { runAllGates } from "../../checks/verify/verify.ts"').join('\n'),
    /imports the judge aggregate checks\/verify\/verify\.ts/,
  )
  for (const suitePath of [
    'tests/lib/run/run.spec.ts',
    'tests/contracts/presets.spec.ts',
    'tests/contracts/cockpit-view.spec.tsx',
    'tests/cli/smoke.e2e.ts',
    'tests/release/pack.entry.ts',
    'tests/checks/gates/surface.test.ts',
  ]) {
    assert.match(
      directionProblems('checks/release/windows-canary.ts', `import { x } from "../../${suitePath}"`).join('\n'),
      new RegExp(`imports the suite ${suitePath.replaceAll('.', '\\.')}`),
    )
    assert.match(
      directionProblems('probes/e2e/probe.ts', `await import('../../${suitePath}')`).join('\n'),
      new RegExp(`imports the suite ${suitePath.replaceAll('.', '\\.')}`),
    )
  }
  assert.deepEqual(
    directionProblems('checks/release/windows-canary.ts', 'import { makeFakeDsh } from "../../tests/helpers/fake-dsh.mjs"'),
    [],
  )
})

test('the fixture layer stays importable from an entry', () => {
  assert.deepEqual(
    directionProblems('checks/release/windows-canary.ts', "import { makeFakeDsh } from '../../tests/helpers/fake-dsh.mjs';"),
    [],
  )
})

test('the live tree keeps one-way dependencies', () => {
  assert.deepEqual(liveProblems(), [])
})
