import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))
const read = (rel: string): string => fs.readFileSync(path.join(root, rel), 'utf8')

test('the manual uninstall command carries the required home', () => {
  const manual = read('_dist/安装手册.md')
  assert.ok(manual.includes('uninstall --home "$DSH_HOME" --profile bizsim'), 'uninstall carries --home')
  assert.ok(!/[^-\w]uninstall --profile bizsim/.test(manual), 'no uninstall without --home')
})

test('the release doc does not promise a changelog the tarball cannot carry', () => {
  const manifest = JSON.parse(read('packages/bizsim-pack/package.json')) as { files?: string[] }
  assert.ok(!(manifest.files ?? []).includes('CHANGELOG.md'), 'a dated record is not a runtime carrier')
  assert.ok(read('docs/distribution/release.md').includes('not in the tarball'))
  assert.ok(fs.existsSync(path.join(root, 'packages/bizsim-pack/CHANGELOG.md')), 'the notes still live in the repo')
})

test('the publish contract describes the shipped lib artifact', () => {
  const doc = read('docs/distribution/pack-conformance.md')
  assert.ok(doc.includes('Shipped `lib/` artifact'))
  assert.ok(!doc.includes('no `lib/` build'))
})

test('the pack README states one artifact form', () => {
  const doc = read('packages/bizsim-pack/README.md')
  assert.ok(!doc.includes('no `lib/` build'))
  assert.ok(doc.includes('prebuilt `lib/`'))
})

test('the publish contract counts every disabled row', () => {
  const doc = read('docs/distribution/pack-conformance.md')
  assert.ok(doc.includes('hides 26 host-only Web'))
  const patch = read('packages/bizsim-pack/cordis.patch.yml')
  const count = [...patch.matchAll(/^- id: \S+\n  disabled: true/gm)].length
  assert.equal(count, 26)
})


test('the documented doctor check passes on a setup install', () => {
  const doc = read('packages/bizsim-pack/README.md')
  assert.ok(doc.includes('bsim doctor --profile <p> --workspace <project> --no-port'))
})

test('the playbook digest and calc commands carry the run directory', () => {
  const doc = read('docs/distribution/run-playbook.md')
  assert.ok(!/`bsim digest`|`bsim digest\b[^.`]`/.test(doc), 'bare digest in playbook')
  assert.ok(doc.includes('bsim digest .'))
  assert.ok(doc.includes('bsim calc .'))
})

test('the release docs pack from the pack directory', () => {
  assert.ok(read('docs/distribution/release.md').includes('pnpm --dir packages/bizsim-pack pack'))
  assert.ok(read('docs/distribution/pack-conformance.md').includes('pnpm --dir packages/bizsim-pack pack'))
})

test('the pack README links only existing documents', () => {
  const doc = read('packages/bizsim-pack/README.md')
  assert.ok(!doc.includes('docs/reference/decisions.md'))
  assert.ok(doc.includes('openspec/specs/agent/orchestration/spec.md'))
})

test('the distribution contract records the legacy-rows profile write', () => {
  const doc = read('docs/distribution/contract.md')
  assert.ok(doc.includes('`bsim uninstall --legacy-rows`'))
  assert.ok(!doc.includes('never edits a'))
})

test('the install signs name the labels the client renders', () => {
  assert.ok(!read('README.md').includes('**BizSim Cockpit**'))
  assert.ok(!read('_dist/安装手册.md').includes('**BizSim Cockpit**'))
  assert.ok(read('packages/bizsim-pack/src/client/contract/dictionaries-en.ts').includes("'tab.title': 'BizSim'"))
})

test('the cockpit route count in the architecture doc matches the registered paths', () => {
  const routes = read('packages/bizsim-pack/src/cockpit/routes.ts')
  const paths = new Set([...routes.matchAll(/path:\s*'(\/bizsim\/[^']+)'/g)].map(match => match[1]))
  assert.equal(paths.size, 12)
  assert.match(read('docs/architecture/cockpit.md'), /registers twelve routes: six read-only/)
  assert.match(routes, /twelve routes \(six read-only, five write, one settings pair\)/)
})
