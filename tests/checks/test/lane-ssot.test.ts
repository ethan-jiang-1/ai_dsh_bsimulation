import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { at } from '../../helpers/paths.ts'
import { LANES, discoverVitestSuitesByProject, discoverVitestSuitesByProjects, vitestProjectOf } from '../../../checks/test/lanes.ts'
import { LADDER_FIELDS, LADDER_RUNGS } from '../../../checks/gates/openspec.ts'

const POLICY = at('docs/engineering/testing.md')
const SCHEMA = at('openspec/schemas/bizsim/schema.yaml')
const TEMPLATE = at('openspec/schemas/bizsim/templates/tasks.md')
const ACTIVE_TEST_DOCS = [
  'tests/README.md',
  'tests/checks/README.md',
  'tests/helpers/README.md',
  'tests/lib/README.md',
  'docs/engineering/testing.md',
  'docs/engineering/dev-loop.md',
  'checks/README.md',
  'tools/dev/README.md',
  'docs/architecture/cockpit-copy.md',
  'snapshots/session/lead-short/README.md',
  'packages/bizsim-pack/src/README.md',
  'packages/bizsim-pack/scripts/bsim/README.md',
] as const

function text(file: string): string {
  return fs.readFileSync(file, 'utf8')
}

function writeSuite(root: string, rel: string, body: string): void {
  const full = path.join(root, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, body, 'utf8')
}

test('the policy table names every lane suffix the runner knows', () => {
  const policy = text(POLICY)
  for (const lane of LANES) {
    assert.ok(policy.includes(lane.suffix), `docs/testing.md does not name ${lane.suffix} (lane ${lane.id})`)
  }
  assert.match(policy, /This table is the SSOT/, 'the policy must declare itself the naming SSOT')
})

test('active test docs use the authored Vitest suffixes and the single tarball-entry truth', () => {
  const retiredSuffix = /\.(?:test|spec|e2e|entry)\.mjs\b/
  const retiredPhrase = /node:test`? only|node --test tests\//
  const staleTarballClaim = /test suite does not re-run it|not the real tarball|test suite does not re-run/
  for (const rel of ACTIVE_TEST_DOCS) {
    const doc = text(at(rel))
    assert.doesNotMatch(doc, retiredSuffix, `${rel} still names a retired .mjs test suffix`)
    assert.doesNotMatch(doc, retiredPhrase, `${rel} still names the retired node:test runner as current`)
    assert.doesNotMatch(doc, staleTarballClaim, `${rel} still says the test suite skips tarball installation`)
  }

  const testsReadme = text(at('tests/README.md'))
  assert.match(
    testsReadme,
    /docs\/engineering\/testing\.md/,
    'tests/README must point at the lane table SSOT instead of copying it',
  )
  assert.doesNotMatch(
    testsReadme,
    /\|\s*Suffix \/ path\s*\|/,
    'tests/README must not carry a second suffix table beside docs/engineering/testing.md',
  )
  assert.match(testsReadme, /`pnpm test` runs every lane/, 'tests/README must state the default test scope')

  const pkg = JSON.parse(text(at('package.json'))) as { scripts?: Record<string, string> }
  assert.match(pkg.scripts?.test ?? '', /run\.ts --all\b/, 'pnpm test must keep selecting all lanes')
  assert.ok(
    fs.existsSync(at('tests/entry/pack-install.entry.ts')),
    'the entry lane tarball install named by the docs must exist',
  )
})

test('the landing schema projects every lane suffix and points at the policy', () => {
  const schema = text(SCHEMA)
  for (const lane of LANES) {
    assert.ok(schema.includes(lane.suffix), `schema.yaml does not name ${lane.suffix} (lane ${lane.id})`)
  }
  assert.match(schema, /docs\/engineering\/testing\.md/, 'schema.yaml must name the naming SSOT')
  assert.match(schema, /tests\/checks\/test\/lane-ssot\.test\.ts/, 'schema.yaml must name the projection guard')
})

test('the tasks template asks for a lane suffix and names every lane id', () => {
  const template = text(TEMPLATE)
  assert.match(template, /lane suffix/, 'tasks.md must ask the author for the lane suffix')
  for (const lane of LANES) {
    assert.match(template, new RegExp(`\\b${lane.id}\\b`), `tasks.md does not name the ${lane.id} lane`)
  }
})

/**
 * The evidence ladder is DSH's five-step doctrine (export shape → behavior →
 * registry lifecycle → REAL composition → assembled transcript). A rung with no
 * asset is allowed only when the policy says so out loud with `缺口:`; a silent
 * omission is how a whole rung disappears from a repo without anyone noticing.
 */
test('the policy names every rung of the evidence ladder', () => {
  const policy = text(POLICY)
  for (const rung of LADDER_RUNGS) {
    assert.ok(policy.includes(rung), `docs/engineering/testing.md does not name rung "${rung}"`)
  }
})

test('every ladder rung points at an existing asset or declares its gap', () => {
  const lines = text(POLICY).split('\n')
  for (const rung of LADDER_RUNGS) {
    const row = lines.find(line => line.startsWith('|') && line.includes(rung))
    assert.ok(row, `the ladder row for "${rung}" must be a table row that starts with "|"`)
    // Only a token that can carry evidence counts: a suite suffix from the lane
    // grammar, or a snapshot tree. Any other existing path (`docs/`) would make
    // the row green while naming nothing that could fail.
    const assets = [...row.matchAll(/`([^`]+)`/g)]
      .map((match): string | undefined => match[1])
      .filter((token): token is string => token !== undefined && !token.includes('<'))
      .filter(token => /\.(?:spec|e2e|entry|test)\.(?:mjs|ts|tsx)$/.test(token) || token.startsWith('snapshots/'))
      .map(token => token.replace(/^\.\//, ''))
    const existing = assets.filter((token) => {
      const candidate = token.replace(/\/\*\*.*$/, '').replace(/\/\*.*$/, '')
      return fs.existsSync(at(candidate))
    })
    const declaredGap = /缺口[:：]/.test(row)
    assert.ok(
      existing.length > 0 || declaredGap,
      `rung "${rung}" names no existing asset and carries no 缺口: marker (row: ${row.trim()})`,
    )
  }
})

test('the tasks template records the failure class, the lane choice, and the rung', () => {
  const template = text(TEMPLATE)
  for (const label of LADDER_FIELDS) {
    assert.match(template, new RegExp(`^- ${label}:`, 'm'), `tasks.md Delivery Record is missing "${label}"`)
  }
})

test('vitestProjectOf routes suites cleanly across whole-client, client, node, and non-vitest', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lane-vitest-project-'))
  try {
    writeSuite(tmp, 'tests/checks/sample.test.ts', "import { test } from 'vitest'\nimport '../../../packages/bizsim-pack/src/client/App.tsx'\n")
    writeSuite(tmp, 'tests/lib/run/sample.e2e.ts', "import { test } from 'vitest'\nimport '../../packages/bizsim-pack/src/client/App.tsx'\n")
    writeSuite(tmp, 'tests/contracts/ui.spec.tsx', 'export const ok = true\n')
    writeSuite(tmp, 'tests/contracts/client-import.spec.ts', "import { test } from 'vitest'\nimport { x } from '../../packages/bizsim-pack/src/client/view.tsx'\n")
    writeSuite(tmp, 'tests/contracts/commented-client.spec.ts', "import { test } from 'vitest'\n// from '../../packages/bizsim-pack/src/client/view.tsx'\n")
    writeSuite(tmp, 'tests/lib/legacy.spec.ts', "import test from 'node:test'\n")

    assert.equal(vitestProjectOf(tmp, 'tests/contracts/dsh-whole-client.vitest.ts'), 'whole-client')
    assert.equal(vitestProjectOf(tmp, 'tests/contracts/dsh-slot-runtime.vitest.tsx'), 'whole-client')
    assert.equal(vitestProjectOf(tmp, 'tests/checks/sample.test.ts'), 'node')
    assert.equal(vitestProjectOf(tmp, 'tests/lib/run/sample.e2e.ts'), 'node')
    assert.equal(vitestProjectOf(tmp, 'tests/contracts/ui.spec.tsx'), 'client')
    assert.equal(vitestProjectOf(tmp, 'tests/contracts/client-import.spec.ts'), 'client')
    assert.equal(vitestProjectOf(tmp, 'tests/contracts/commented-client.spec.ts'), 'node')
    assert.equal(vitestProjectOf(tmp, 'tests/lib/legacy.spec.ts'), null)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('discoverVitestSuitesByProject partitions discovered vitest suites by project', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lane-vitest-discover-'))
  try {
    writeSuite(tmp, 'tests/contracts/client-ui.spec.ts', "import { test } from 'vitest'\nimport { mountClient } from '../helpers/client-harness.ts'\n")
    writeSuite(tmp, 'tests/contracts/node-core.spec.ts', "import { test } from 'vitest'\n")
    writeSuite(tmp, 'tests/checks/ui.test.tsx', "import { test } from 'vitest'\n")
    writeSuite(tmp, 'tests/contracts/dsh-whole-client.vitest.ts', "import { test } from 'vitest'\n")
    writeSuite(tmp, 'tests/lib/legacy.spec.ts', "import test from 'node:test'\n")

    assert.deepEqual(discoverVitestSuitesByProject(tmp, 'client'), ['tests/contracts/client-ui.spec.ts'])
    assert.deepEqual(discoverVitestSuitesByProject(tmp, 'node'), ['tests/checks/ui.test.tsx', 'tests/contracts/node-core.spec.ts'])
    assert.deepEqual(discoverVitestSuitesByProjects(tmp), {
      client: ['tests/contracts/client-ui.spec.ts'],
      node: ['tests/checks/ui.test.tsx', 'tests/contracts/node-core.spec.ts'],
    })
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
