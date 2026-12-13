import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { FORMULAS } from '../../packages/bizsim-pack/src/lib/calc.ts'
import { GATES } from '../../packages/bizsim-pack/src/lib/check.ts'
import { listSharedSimulationMethods } from '../../packages/bizsim-pack/src/shared/methods/registry.ts'
import { SHARED_FORMULAS, SHARED_METRIC_LABELS } from '../../packages/bizsim-pack/src/shared/what-if.ts'
import {
  EXTENSION_CATALOG_REL,
  checkExtensionCatalog,
  renderExtensionCatalog,
} from '../../tools/build/extension-catalog.ts'
import { hygieneViolations } from '../../checks/gates/hygiene.ts'

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const read = (rel: string): string => fs.readFileSync(path.join(root, rel), 'utf8')

test('what-if formulas and metric labels share one source across shared, lib/calc, studio, and client', () => {
  assert.strictEqual(FORMULAS, SHARED_FORMULAS)
  assert.deepEqual(Object.keys(SHARED_METRIC_LABELS).sort(), Object.keys(SHARED_FORMULAS).sort())

  const calcText = read('packages/bizsim-pack/src/lib/calc.ts')
  assert.doesNotMatch(calcText, /const DOMAIN_CHECKS\b/, 'lib/calc.ts must reuse SHARED_DOMAIN_CHECKS')
  assert.doesNotMatch(calcText, /'calc\.revenue\.v1'\s*:/, 'lib/calc.ts must not duplicate formula entries')

  const clientCalcText = read('packages/bizsim-pack/src/client/contract/what-if-calc.ts')
  assert.match(clientCalcText, /WHAT_IF_FORMULAS\s*=\s*SHARED_FORMULAS/)

  for (const rel of [
    'packages/bizsim-pack/src/lib/methods/what-if.ts',
    'packages/bizsim-pack/src/client/contract/what-if-calc.ts',
  ]) {
    const src = read(rel)
    assert.doesNotMatch(src, /const DEFAULT_METRIC_LABELS\b/, `${rel} must import SHARED_METRIC_LABELS`)
    assert.ok(src.includes('SHARED_METRIC_LABELS'), `${rel} must consume SHARED_METRIC_LABELS`)
  }
})

test('docs/reference/extension-catalog.generated.md matches live source with zero drift', () => {
  const check = checkExtensionCatalog(root)
  assert.equal(check.ok, true, check.reason ?? 'extension catalog must match live sources')
  const rendered = renderExtensionCatalog(root)
  for (const formulaId of Object.keys(SHARED_FORMULAS)) {
    assert.ok(rendered.includes(`\`${formulaId}\``), `catalog missing formula ${formulaId}`)
  }
  for (const gate of GATES) {
    assert.ok(rendered.includes(`\`${gate}\``), `catalog missing gate ${gate}`)
  }
  for (const method of listSharedSimulationMethods()) {
    assert.ok(rendered.includes(`\`${method.id}\``), `catalog missing method ${method.id}`)
    assert.ok(rendered.includes(`\`${method.sharedEnginePath}\``), `catalog missing shared engine ${method.sharedEnginePath}`)
  }
})

test('checkExtensionCatalog fails red when the generated catalog drifts from live source', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-catalog-red-'))
  try {
    const target = path.join(tmp, EXTENSION_CATALOG_REL)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    const live = renderExtensionCatalog(root)
    const drifted = live.replace('| `calc.runway.v1` |', '| `calc.drifted.v1` |')
    assert.notEqual(drifted, live, 'negative fixture must mutate rendered catalog')
    fs.writeFileSync(target, drifted, 'utf8')
    const check = checkExtensionCatalog(tmp)
    assert.equal(check.ok, false)
    assert.match(check.reason ?? '', /drifted from live source|missing/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('customization architecture map and SOPs are reachable in 2 hops with zero tracked .agents/ policy gap', () => {
  const contextMap = read('CONTEXT-MAP.md')
  const docsIndex = read('docs/README.md')
  assert.match(contextMap, /docs\/engineering\/customization-architecture\.md/)
  assert.match(contextMap, /docs\/reference\/extension-catalog\.generated\.md/)
  assert.match(docsIndex, /engineering\/customization-architecture\.md/)
  assert.match(docsIndex, /reference\/extension-catalog\.generated\.md/)

  const arch = read('docs/engineering/customization-architecture.md')
  for (const sop of [
    'sop-add-industry-profile.md',
    'sop-add-formula-or-gate.md',
    'sop-add-simulation-method.md',
  ]) {
    assert.ok(arch.includes(sop), `customization-architecture.md must link ${sop}`)
    assert.ok(fs.existsSync(path.join(root, 'docs/engineering', sop)), `missing ${sop}`)
  }

  const hits = hygieneViolations(['.agents/skills/customization/SKILL.md'])
  assert.ok(hits.some(msg => msg.includes('.agents/')), 'hygiene gate must reject tracked .agents/ paths')
})
