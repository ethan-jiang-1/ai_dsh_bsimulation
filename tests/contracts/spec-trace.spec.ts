import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { GATE_LIST } from '../../checks/gates/index.ts'
import { discoverSpecFiles } from '../../checks/gates/lib.ts'
import { MUTANTS } from '../../checks/mutants/run.ts'
import { internalHelperSuites, proofTitleErrors, seamProofErrors, testTitles } from '../../checks/gates/openspec.ts'

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const GATE_NAMES = new Set(GATE_LIST.map(([name]) => name))

function gateName(proof: string): string | null {
  const match = proof.match(/^gate:\s*`?([a-z0-9-]+)`?$/)
  return match?.[1] ?? null
}

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), 'utf8')
}

interface RequirementRow {
  capability: string
  requirement: string
}

function requirements(baseRoot = root): RequirementRow[] {
  const rows: RequirementRow[] = []
  for (const { capability, file } of discoverSpecFiles(path.join(baseRoot, 'openspec/specs'))) {
    for (const match of fs.readFileSync(file, 'utf8').matchAll(/^### Requirement:\s*(.+)$/gm)) {
      if (match[1] !== undefined) rows.push({ capability, requirement: match[1].trim() })
    }
  }
  return rows
}

type TraceRow = readonly [capability: string, requirement: string, proof: string]

function traceRows(): TraceRow[] {
  const text = read('docs/reference/spec-trace.md')
  const rows: TraceRow[] = []
  for (const line of text.split('\n')) {
    if (!line.trim().startsWith('|')) continue
    const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
    const [cap, req, proof] = cells
    if (cells.length === 3 && cap !== undefined && req !== undefined && proof !== undefined && cap !== 'Capability' && !/^[-:]+$/.test(cap)) {
      rows.push([cap, req, proof])
    }
  }
  return rows
}

test('every requirement has exactly one proof row', () => {
  const specs = requirements().map(row => `${row.capability} :: ${row.requirement}`)
  const traced = traceRows().map(([capability, requirement]) => `${capability} :: ${requirement}`)
  assert.equal(new Set(traced).size, traced.length, 'duplicate rows in docs/spec-trace.md')
  const missing = specs.filter(row => !traced.includes(row))
  const extra = traced.filter(row => !specs.includes(row))
  assert.deepEqual(missing, [], 'requirements without a proof row')
  assert.deepEqual(extra, [], 'proof rows without a requirement')
})

test('every proof names an existing test, a registered gate, or a human review reason', () => {
  assert.ok(traceRows().length > 0, 'the trace table is empty')
  for (const [capability, requirement, proof] of traceRows()) {
    const label = `${capability} :: ${requirement}`
    if (proof.startsWith('human:')) {
      assert.ok(proof.slice('human:'.length).trim().length >= 20, `${label} needs a real human-review reason`)
      continue
    }
    const gate = gateName(proof)
    if (gate) {
      assert.ok(GATE_NAMES.has(gate), `${label} names an unregistered gate: ${gate}`)
      continue
    }
    const match = proof.match(/^`([^`]+)`\s*::\s*(.+)$/)
    assert.ok(match, `${label} proof must be \`path\` :: test name, gate: <name>, or human: reason`)
    const [, file, testName] = match
    assert.ok(file !== undefined && testName !== undefined, `${label} proof capture failed`)
    assert.ok(fs.existsSync(path.join(root, file)), `${label} names a missing file: ${file}`)
    assert.ok(testTitles(read(file)).includes(testName), `${label} names a test title ${file} does not contain: ${testName}`)
  }
})

test('gate proofs use a registered gate name', () => {
  assert.equal(gateName('gate: pack-install'), 'pack-install')
  assert.equal(gateName('`pack-install`'), null)
  const missingGate = gateName('gate: not-a-gate')
  assert.equal(missingGate !== null && GATE_NAMES.has(missingGate), false)
})

test('a proof must name a real test title', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'spec-trace-title-'))
  const trace = path.join(tmp, 'docs/reference/spec-trace.md')
  const suite = path.join(tmp, 'tests/lib/x.spec.mjs')
  fs.mkdirSync(path.dirname(trace), { recursive: true })
  fs.mkdirSync(path.dirname(suite), { recursive: true })
  fs.writeFileSync(suite, "// test('commented title', () => {});\ntest('trace gate rejects a role-clone child', () => {});\n")
  const row = (proof: string): string => `| run-gates | The trace gate reports child session evidence | ${proof} |\n`
  try {
    fs.writeFileSync(trace, row('`tests/lib/x.spec.mjs` :: trace gate'))
    const substring = proofTitleErrors(tmp)
    assert.equal(substring.length, 1, substring.join('; '))
    assert.match(substring[0] ?? '', /The trace gate reports child session evidence/)
    assert.match(substring[0] ?? '', /tests\/lib\/x\.spec\.mjs/)
    assert.match(substring[0] ?? '', /does not name an exact test title/)

    fs.writeFileSync(trace, row('`tests/lib/x.spec.mjs` :: commented title'))
    const comment = proofTitleErrors(tmp)
    assert.equal(comment.length, 1, comment.join('; '))
    assert.match(comment[0] ?? '', /does not name an exact test title in tests\/lib\/x\.spec\.mjs/)

    fs.writeFileSync(trace, row('`tests/lib/x.spec.mjs` :: trace gate rejects a role-clone child'))
    assert.deepEqual(proofTitleErrors(tmp), [])
    assert.deepEqual(proofTitleErrors(root), [], 'the live trace table must name exact titles')

    fs.writeFileSync(trace, row('gate: pack-install'))
    assert.deepEqual(proofTitleErrors(tmp), [])

    fs.writeFileSync(trace, row('human: a real human review reason that is long enough'))
    assert.deepEqual(proofTitleErrors(tmp), [])
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('the helper fence follows an internal suite moved outside tests/lib', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'spec-trace-fence-'))
  const trace = path.join(tmp, 'docs/reference/spec-trace.md')
  fs.mkdirSync(path.dirname(trace), { recursive: true })
  const row = (proof: string): string => `| run-gates | PEV gate requires a passing verdict | ${proof} |\n`
  try {
    fs.writeFileSync(trace, row('`tests/cli/env.spec.mjs` :: resolveHome follows flags, env, and the default'))
    const moved = seamProofErrors(tmp)
    assert.equal(moved.length, 1, moved.join('; '))
    assert.match(moved[0] ?? '', /tests\/cli\/env\.spec\.mjs/)

    fs.writeFileSync(trace, row('`tests/cli/calc.e2e.mjs` :: a public CLI proof'))
    assert.deepEqual(seamProofErrors(tmp), [])

    fs.writeFileSync(trace, row('`tests/lib/method/calc.spec.mjs` :: an internal helper'))
    assert.equal(seamProofErrors(tmp).length, 1)

    assert.deepEqual(internalHelperSuites('tests/cli/env.spec.mjs'), ['tests/cli/env.spec.mjs'])
    assert.deepEqual(internalHelperSuites('tests/lib/method/calc.spec.mjs'), ['tests/lib/method/calc.spec.mjs'])
    assert.deepEqual(internalHelperSuites('tests/cli/calc.e2e.mjs'), [])
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('run-gates proofs and canonical mutants exercise public gate/CLI seams, never an internal helper suite', () => {
  for (const [capability, requirement, proof] of traceRows()) {
    if (capability !== 'run-gates' && capability !== 'run/gates') continue
    assert.deepEqual(
      internalHelperSuites(proof),
      [],
      `${capability} :: ${requirement} points at an internal helper suite (${proof}); prove through runGate or CLI`,
    )
  }
  for (const mutant of MUTANTS) {
    const normalizedSuite = mutant.suite.replaceAll('\\', '/').replace(/^\.\//, '')
    assert.deepEqual(
      internalHelperSuites(normalizedSuite),
      [],
      `mutant ${mutant.id} (${mutant.name}) points at an internal helper suite ${mutant.suite}; target a gate/CLI suite`,
    )
  }
})

test('the specs name the current run schema the pack writes', async () => {
  const { RUN_SCHEMA_VERSION } = await import('../../packages/bizsim-pack/src/lib/state.ts')
  const claims = []
  for (const { capability, file } of discoverSpecFiles(path.join(root, 'openspec/specs'))) {
    const text = fs.readFileSync(file, 'utf8')
    for (const match of text.matchAll(/current `run_schema_version` \(v(\d+)\)/g)) {
      claims.push(capability)
      assert.equal(Number(match[1]), RUN_SCHEMA_VERSION,
        `${capability}/spec.md calls v${match[1]} the current schema; the pack writes v${RUN_SCHEMA_VERSION}`)
    }
  }
  // Deleting the phrase must not make the check vacuous: run-gates (or nested
  // run/gates) is the one spec that names the current schema a new run writes.
  assert.ok(claims.includes('run-gates') || claims.includes('run/gates'), 'a spec must state the current run_schema_version a new run writes')
})

test('spec discovery walks nested domain/capability paths recursively', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'spec-trace-nested-'))
  try {
    const flat = path.join(tmp, 'openspec/specs/run-protocol/spec.md')
    const nested = path.join(tmp, 'openspec/specs/cockpit/ui/spec.md')
    fs.mkdirSync(path.dirname(flat), { recursive: true })
    fs.mkdirSync(path.dirname(nested), { recursive: true })
    fs.writeFileSync(flat, '## Requirements\n\n### Requirement: Flat rule\n', 'utf8')
    fs.writeFileSync(nested, '## Requirements\n\n### Requirement: Nested rule\n', 'utf8')
    assert.deepEqual(requirements(tmp), [
      { capability: 'cockpit/ui', requirement: 'Nested rule' },
      { capability: 'run-protocol', requirement: 'Flat rule' },
    ])
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('every live spec lives under a nested 5-domain capability and run-protocol-map stays retired', () => {
  const DOMAINS = new Set(['platform', 'agent', 'run', 'artifacts', 'cockpit'])
  const specs = discoverSpecFiles(path.join(root, 'openspec/specs'))
  assert.ok(specs.length >= 17, `expected at least 17 nested specs, found ${specs.length}`)
  for (const { capability } of specs) {
    const parts = capability.split('/')
    const domain = parts[0]
    assert.equal(parts.length, 2, `spec capability must be <domain>/<capability>: ${capability}`)
    assert.ok(domain !== undefined && DOMAINS.has(domain), `spec domain ${domain} must be one of ${[...DOMAINS].join(', ')}`)
  }
  assert.equal(
    fs.existsSync(path.join(root, 'docs/reference/run-protocol-map.md')),
    false,
    'docs/reference/run-protocol-map.md was retired when run-protocol decomposed into nested specs (R-048)',
  )
})

