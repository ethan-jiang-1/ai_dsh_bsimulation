import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { analyzeComplexity } from '../../../checks/gates/complexity.ts'
import { checkDocsLinks } from '../../../checks/gates/docs-links.ts'
import { scannedFiles, violationsIn } from '../../../checks/gates/document-only.ts'
import { checkHygiene, runtimeSlotViolations } from '../../../checks/gates/hygiene.ts'
import { checkedFiles, productFiles } from '../../../checks/gates/product-files.ts'
import { checkStaticShapes } from '../../../checks/gates/static-shapes.ts'
import {
  CLIENT_DOMAIN_BASELINE_PATH,
  analyzeClientDomainGraph,
  checkClientDomainGraph,
  clientDomainGraphProblems,
} from '../../../checks/gates/verify-client-domain-graph.ts'
import {
  UNKNOWN_CASTS_BASELINE_PATH,
  checkNoUnknownCasts,
  countUnknownCasts,
  findUnknownCasts,
  noUnknownCastProblems,
} from '../../../checks/gates/verify-no-unknown-casts.ts'
import {
  PLUGIN_ENTRY_EXISTING_BASELINE,
  analyzePluginEntryExports,
  checkPluginEntryExports,
} from '../../../checks/gates/verify-plugin-entry-exports.ts'
import { assignLane, isSuiteFile, misdeclaration, suiteName } from '../../../checks/test/lanes.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

test('verify-no-unknown-casts enforces zero unknown casts and rejects retired baseline recreation', () => {
  assert.equal(checkNoUnknownCasts(ROOT).ok, true)

  const sample = [
    'const a = (1 as unknown) as string',
    'const b = <unknown>2',
    'const c = 3 as string | unknown',
    'const d = 4 as never',
    '// 5 as unknown in comment',
  ].join('\n')
  const found = findUnknownCasts('packages/bizsim-pack/src/sample.ts', sample)
  assert.equal(found.length, 4)

  const baseline = countUnknownCasts(found.slice(0, 2))
  const added = noUnknownCastProblems(found, baseline)
  assert.equal(added.added.length, 2)
  assert.match(added.errors.join('\n'), /new assertion to unknown\/never at packages\/bizsim-pack\/src\/sample\.ts:3/)
  assert.match(added.errors.join('\n'), /new assertion to unknown\/never at packages\/bizsim-pack\/src\/sample\.ts:4/)

  const stale = noUnknownCastProblems(found.slice(0, 1), baseline)
  assert.equal(stale.stale.length, 1)
  assert.match(stale.errors.join('\n'), /stale baseline entry/)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-unknown-casts-'))
  try {
    fs.mkdirSync(path.join(tmp, 'tests'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'tests/a.spec.ts'), 'export const x = 1\n')
    assert.deepEqual(checkNoUnknownCasts(tmp), { ok: true, errors: [], count: 0 })

    fs.writeFileSync(path.join(tmp, 'tests/a.spec.ts'), 'export const x = (1 as unknown) as number\n')
    const castFail = checkNoUnknownCasts(tmp)
    assert.equal(castFail.ok, false)
    assert.match(castFail.errors.join('\n'), /new assertion to unknown\/never at tests\/a\.spec\.ts:1/)

    fs.writeFileSync(path.join(tmp, 'tests/a.spec.ts'), 'export const x = 1\n')
    fs.mkdirSync(path.join(tmp, 'checks/quality'), { recursive: true })
    fs.writeFileSync(path.join(tmp, UNKNOWN_CASTS_BASELINE_PATH), '{}')
    const retiredFail = checkNoUnknownCasts(tmp)
    assert.equal(retiredFail.ok, false)
    assert.match(retiredFail.errors.join('\n'), /retired zero-debt baseline.*must not be recreated/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('verify-plugin-entry-exports passes live repo, rejects extra exports/default, and allows Service/Error/types', () => {
  assert.equal(checkPluginEntryExports(ROOT).ok, true)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-plugin-entry-'))
  try {
    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/src'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'checks/quality'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/package.json'), JSON.stringify({ name: 'dsh-bizsim-pack' }))
    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/src/index.ts'), "export const name = 'bizsim-host'\nexport function apply() {}\n")
    assert.equal(checkPluginEntryExports(tmp).ok, true)
    fs.writeFileSync(path.join(tmp, PLUGIN_ENTRY_EXISTING_BASELINE), '{}')
    const retiredFail = checkPluginEntryExports(tmp)
    assert.equal(retiredFail.ok, false)
    assert.match(retiredFail.errors.join('\n'), /retired zero-debt baseline.*must not be recreated/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }

  const clean = [
    "import { Service } from '@deepseek-ai/cordis'",
    'export type HostOnlyType = { ok: boolean }',
    'export class CustomService extends Service {}',
    'export class CustomError extends Error {}',
    "export const name = 'bizsim-host'",
    'export const Config = {}',
    'export function apply() {}',
  ].join('\n')
  assert.deepEqual(analyzePluginEntryExports('src/index.ts', clean, 'dsh-bizsim-pack', {}).errors, [])

  const leaked = `${clean}\nexport function extraHelper() {}\n`
  const leakedRes = analyzePluginEntryExports('src/index.ts', leaked, 'dsh-bizsim-pack', {})
  assert.match(leakedRes.errors.join('\n'), /exports `extraHelper` beyond Loader fields/)

  const withDefault = `${clean}\nexport default apply\n`
  const defaultRes = analyzePluginEntryExports('src/index.ts', withDefault, 'dsh-bizsim-pack', {})
  assert.match(defaultRes.errors.join('\n'), /exports `default` beyond Loader fields/)

  const staleDebt = analyzePluginEntryExports('src/index.ts', clean, 'dsh-bizsim-pack', {
    'dsh-bizsim-pack': ['sessionDirectoryOf'],
  })
  assert.match(staleDebt.errors.join('\n'), /lists `sessionDirectoryOf`, which src\/index\.ts no longer exports/)

  const cannotExemptDefault = analyzePluginEntryExports('src/index.ts', withDefault, 'dsh-bizsim-pack', {
    'dsh-bizsim-pack': ['default'],
  })
  assert.match(cannotExemptDefault.errors.join('\n'), new RegExp(`${PLUGIN_ENTRY_EXISTING_BASELINE}.*default export cannot be exempted`))
})

test('verify-client-domain-graph blocks cross-domain imports, top-level reverses, cycles, and stale debt', () => {
  assert.equal(checkClientDomainGraph(ROOT).ok, true)

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-client-graph-'))
  try {
    const clientRoot = path.join(tmp, 'packages/bizsim-pack/src/client')
    fs.mkdirSync(path.join(clientRoot, 'contract'), { recursive: true })
    fs.mkdirSync(path.join(clientRoot, 'brief'), { recursive: true })
    fs.mkdirSync(path.join(clientRoot, 'studio'), { recursive: true })

    fs.writeFileSync(path.join(clientRoot, 'contract/types.ts'), 'export interface State { ok: boolean }\n')
    fs.writeFileSync(path.join(clientRoot, 'brief/View.tsx'), "import type { State } from '../contract/types.ts'\nexport const B = (s: State) => s.ok\n")
    fs.writeFileSync(path.join(clientRoot, 'studio/Lab.tsx'), "import type { State } from '../contract/types.ts'\nexport const S = (s: State) => s.ok\n")
    fs.writeFileSync(path.join(clientRoot, 'apply.ts'), "import { B } from './brief/View.tsx'\nimport { S } from './studio/Lab.tsx'\nexport const all = [B, S]\n")
    assert.deepEqual(checkClientDomainGraph(tmp), { ok: true, errors: [] })

    fs.mkdirSync(path.join(tmp, 'checks/quality'), { recursive: true })
    fs.writeFileSync(path.join(tmp, CLIENT_DOMAIN_BASELINE_PATH), '{}')
    const retiredFail = checkClientDomainGraph(tmp)
    assert.equal(retiredFail.ok, false)
    assert.match(retiredFail.errors.join('\n'), /retired zero-debt baseline.*must not be recreated/)
    fs.rmSync(path.join(tmp, CLIENT_DOMAIN_BASELINE_PATH))

    // Cross-sibling violation
    fs.writeFileSync(
      path.join(clientRoot, 'studio/Lab.tsx'),
      "import { B } from '../brief/View.tsx'\nexport const S = () => B({ ok: true })\n",
    )
    const siblingFail = checkClientDomainGraph(tmp)
    assert.equal(siblingFail.ok, false)
    assert.match(siblingFail.errors.join('\n'), /new layering violation studio\/Lab\.tsx -> brief\/View\.tsx/)

    // Cycle + contract violation + top-level reverse violation
    fs.writeFileSync(
      path.join(clientRoot, 'contract/types.ts'),
      "import { B } from '../brief/View.tsx'\nexport const BAD = B\nexport interface State { ok: boolean }\n",
    )
    fs.writeFileSync(
      path.join(clientRoot, 'brief/View.tsx'),
      "import { S } from '../studio/Lab.tsx'\nexport const B = () => S()\n",
    )
    fs.writeFileSync(
      path.join(clientRoot, 'helpers.ts'),
      "import { B } from './brief/View.tsx'\nexport const H = B\n",
    )
    const cycleFail = checkClientDomainGraph(tmp)
    assert.equal(cycleFail.ok, false)
    assert.match(cycleFail.errors.join('\n'), /contract\/types\.ts -> brief\/View\.tsx — contract\/ imports domain "brief"/)
    assert.match(cycleFail.errors.join('\n'), /new import cycle detected:/)
    assert.match(cycleFail.errors.join('\n'), /top-level non-assembly file imports domain "brief"/)
    fs.writeFileSync(path.join(clientRoot, 'contract/types.ts'), 'export interface State { ok: boolean }\n')

    const stale = clientDomainGraphProblems(analyzeClientDomainGraph(tmp), {
      format: 1,
      legacyEdges: ['resolved/a.mjs -> resolved/b.mjs'],
      legacyCycles: [],
    })
    assert.match(stale.join('\n'), /stale legacyEdge resolved\/a\.mjs -> resolved\/b\.mjs/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('lanes, product-files, complexity, document-only, hygiene, and static-shapes handle .ts/.tsx/.css files', () => {
  assert.equal(isSuiteFile('a.spec.ts'), true)
  assert.equal(isSuiteFile('a.spec.tsx'), true)
  assert.equal(isSuiteFile('a.e2e.ts'), true)
  assert.equal(isSuiteFile('a.entry.ts'), true)
  assert.equal(assignLane('tests/contracts/c.spec.tsx').lane?.id, 'spec')
  assert.equal(assignLane('tests/checks/gates/g.test.ts').lane?.id, 'checks')
  assert.equal(suiteName('tests/contracts/c.spec.tsx'), 'tests/contracts/c')
  assert.equal(misdeclaration('tests/checks/bad.spec.ts', ''), 'a checks suite must end .test.ts or .test.tsx')
  assert.equal(misdeclaration('tests/contracts/bad.spec.tsx', "import { spawnSync } from 'node:child_process'"), 'imports child_process')

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-ts-gates-'))
  try {
    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/src/lib'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/src/client'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'checks/gates'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'tools'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'probes'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'docs/engineering'), { recursive: true })

    fs.writeFileSync(
      path.join(tmp, 'packages/bizsim-pack/src/lib/read.ts'),
      'import fs from "node:fs"\nexport const r = (p: string): string => fs.readFileSync(p, "utf8")\n',
    )
    fs.writeFileSync(
      path.join(tmp, 'packages/bizsim-pack/src/lib/domain.ts'),
      'import fs from "node:fs"\nexport const bad = (p: string): string => fs.readFileSync(p, "utf8")\n',
    )
    fs.writeFileSync(
      path.join(tmp, 'packages/bizsim-pack/src/client/App.tsx'),
      'export interface Props { label: string }\nexport const App = ({ label }: Props) => <div>{label}</div>\n',
    )
    fs.writeFileSync(
      path.join(tmp, 'packages/bizsim-pack/src/client/types.d.ts'),
      'export type Ignored = string\n',
    )

    assert.deepEqual(productFiles(tmp), [
      'packages/bizsim-pack/src/lib/domain.ts',
      'packages/bizsim-pack/src/lib/read.ts',
    ])
    assert.deepEqual(checkedFiles(tmp), [
      'packages/bizsim-pack/src/client/App.tsx',
      'packages/bizsim-pack/src/lib/domain.ts',
      'packages/bizsim-pack/src/lib/read.ts',
    ])

    const cx = analyzeComplexity(tmp, { files: ['packages/bizsim-pack/src/client/App.tsx'] })
    assert.equal(cx.length, 1)
    assert.equal(cx[0]?.name, 'App')

    assert.ok(scannedFiles(tmp).includes('packages/bizsim-pack/src/lib/domain.ts'))
    assert.deepEqual(
      violationsIn(fs.readFileSync(path.join(tmp, 'packages/bizsim-pack/src/lib/read.ts'), 'utf8'), 'packages/bizsim-pack/src/lib/read.ts'),
      [],
    )
    assert.match(
      violationsIn(fs.readFileSync(path.join(tmp, 'packages/bizsim-pack/src/lib/domain.ts'), 'utf8'), 'packages/bizsim-pack/src/lib/domain.ts').join('\n'),
      /no-raw-case-fs/,
    )

    // hygiene runtimeSlotViolations scans .ts files under checks/tools/probes
    fs.writeFileSync(path.join(tmp, 'checks/gates/g.ts'), "export const p = 'runtime/unregistered/x.json'\n")
    fs.writeFileSync(path.join(tmp, 'tools/t.ts'), 'export const t = 1\n')
    fs.writeFileSync(path.join(tmp, 'probes/p.ts'), 'export const p = 1\n')
    const slotErrs = runtimeSlotViolations(tmp, new Map([['tmp', { name: 'tmp' }]]))
    assert.match(slotErrs.join('\n'), /unregistered runtime slot "unregistered"/)

    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/src/lib/bad-ts.ts'), 'export const x: number = "oops"\n')
    const shapeFail = checkStaticShapes(tmp, { files: ['packages/bizsim-pack/src/lib/bad-ts.ts'], types: [] })
    assert.equal(shapeFail.ok, false)
    assert.match(shapeFail.errors.join('\n'), /TS2322/)

    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/lib'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'docs/engineering/note.md'), '# Note\nSee `lib/future-bundle.js`.\n')
    assert.deepEqual(checkDocsLinks(tmp).errors, [])
    fs.writeFileSync(path.join(tmp, 'docs/engineering/broken.md'), '# Broken\nSee `src/lib/missing.ts`.\n')
    assert.match(checkDocsLinks(tmp).errors.join('\n'), /src\/lib\/missing\.ts/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }

  // Also ensure checkHygiene accepts ROOT cleanly
  assert.equal(checkHygiene(ROOT).ok, true)
})

test('client-domain-graph catches dynamic imports, import types, and repo re-entry paths', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'client-domain-bypass-'))
  try {
    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/src/client/cases'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/src/client/decision'), { recursive: true })
    fs.writeFileSync(
      path.join(tmp, 'packages/bizsim-pack/src/client/cases/a.ts'),
      "export const load = () => import('../decision/b.ts')\n",
    )
    fs.writeFileSync(
      path.join(tmp, 'packages/bizsim-pack/src/client/cases/c.ts'),
      "export type T = import('../decision/b.ts').B\n",
    )
    fs.writeFileSync(
      path.join(tmp, 'packages/bizsim-pack/src/client/cases/d.ts'),
      "import { B } from '../../../src/client/decision/b.ts'\nexport { B }\n",
    )
    fs.writeFileSync(
      path.join(tmp, 'packages/bizsim-pack/src/client/decision/b.ts'),
      "export const B = 1\nexport const back = () => import('../cases/a.ts')\n",
    )
    const res = checkClientDomainGraph(tmp)
    assert.equal(res.ok, false)
    const joined = res.errors.join('\n')
    assert.match(joined, /cases\/a\.ts -> decision\/b\.ts/)
    assert.match(joined, /cases\/c\.ts -> decision\/b\.ts/)
    assert.match(joined, /cases\/d\.ts -> decision\/b\.ts/)
    assert.match(joined, /cycle detected/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('plugin-entry-exports rejects classes extending fake Error or Service bindings', () => {
  const src = [
    'class FakeError {}',
    'const fake = { Service: class {} }',
    'export const apply = () => {}',
    'export class ArbitraryHelper extends FakeError {}',
    'export class ArbitraryHelper2 extends fake.Service {}',
  ].join('\n')
  const res = analyzePluginEntryExports('packages/bizsim-pack/src/index.ts', src, 'dsh-bizsim-pack')
  assert.ok(res.reportedNames.includes('ArbitraryHelper'), res.errors.join('\n'))
  assert.ok(res.reportedNames.includes('ArbitraryHelper2'), res.errors.join('\n'))
  assert.equal(res.errors.length, 2, res.errors.join('\n'))
})
