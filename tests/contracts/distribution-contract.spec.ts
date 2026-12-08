import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../helpers/run.mjs'
import { checkTerms } from '../../checks/terms.ts'

const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')

function axisRows() {
  const text = read('docs/distribution/contract.md')
  const lines = text.split('\n').filter(line => line.trim().startsWith('|'))
  const header = lines.find(line => /^\|\s*Axis\s*\|/i.test(line))
  assert.ok(header, '68 has no six-axis table with an Axis header')
  assert.match(header, /\|\s*Owner\s*\|/i, 'the six-axis table has no Owner column')
  return lines.filter(line => !/^\|\s*-{3,}/.test(line) && !/^\|\s*Axis\s*\|/i.test(line))
}

test('68 names the six axes with an owner each', () => {
  const rows = axisRows()
  const axes = ['Runtime', 'Profile', 'Patch layer', 'App surface', 'Harness home and data', 'Lifecycle']
  for (const axis of axes) {
    const row = rows.find(line => line.toLowerCase().includes(axis.toLowerCase()))
    assert.ok(row, `68 is missing the ${axis} row`)
    const cells = row.split('|').map(cell => cell.trim())
    assert.ok(cells.length >= 4, `${axis} row has too few cells`)
    assert.ok((cells[1] ?? '').length > 0 && cells[1] !== '-', `${axis} has no name`)
    assert.ok((cells[2] ?? '').length > 0 && cells[2] !== '-', `${axis} has no owner`)
  }
})

test('68 states the supported install triplet and the no-bin rule', () => {
  const text = read('docs/distribution/contract.md')
  const order = ['--from-default-profile web', 'dsh plugin --profile', '--port 3132']
  let at = -1
  for (const command of order) {
    const index = text.indexOf(command)
    assert.ok(index > at, `${command} is missing or out of order in 68`)
    at = index
  }
  assert.match(text, /no `bin`|not a `bin`|no package `bin`/i, '68 does not state the no-bin rule')
  assert.match(text, /three install states|three independent|dsh\.profile\.bundles/i)
  assert.match(text, /dsh --profile bizsim/)
})

interface PackManifest {
  bin?: unknown
  engines: { dsh: string }
  peerDependencies?: Record<string, string>
}

test('the pack manifest has no bin and a bounded engine range', () => {
  const manifest = JSON.parse(read('packages/bizsim-pack/package.json')) as PackManifest
  assert.equal(manifest.bin, undefined, 'the manifest declares a bin')
  assert.equal(typeof manifest.engines.dsh, 'string')
  assert.match(manifest.engines.dsh, /<\s*0\.3\.0/, 'engines.dsh must declare the tested upper bound')
  for (const [name, range] of Object.entries(manifest.peerDependencies ?? {})) {
    assert.doesNotMatch(range, /<\s*\d/, `peer ${name} still declares an upper bound`)
  }
})

test('67 points at 68 and keeps the publish contract separate', () => {
  const text = read('docs/distribution/pack-conformance.md')
  assert.match(text, /contract\.md/, '67 does not link the delivery contract')
  assert.match(text, /plugin-publish/i, '67 does not name its own scope')
  assert.doesNotMatch(text, /data plane/i, '67 reintroduced the retired data taxonomy')
})

test('the terms gate is green on the live carriers it owns', () => {
  const result = checkTerms(ROOT)
  assert.deepEqual(result.errors, [])
})
