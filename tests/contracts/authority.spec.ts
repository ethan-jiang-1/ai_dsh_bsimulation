import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../helpers/paths.mjs'

const root = ROOT
const read = (rel: string): string => fs.readFileSync(path.join(root, rel), 'utf8')

// R-001 (openspec/rejected/platform.md) says vendor/dsh is a pinned submodule. The P0 scaffold
// copied a rejected "tracked copy, no submodule" design into the authority
// carriers, so two documents still describe an architecture the vendor gate
// fails. These exact claims must not come back; negativity is cheap and a
// missed stale claim is expensive.
const STALE: readonly (readonly [string, RegExp])[] = [
  ['openspec/specs/platform/host-boundary/spec.md', /SHALL NOT use a git submodule/i],
  ['openspec/specs/platform/host-boundary/spec.md', /regular tracked copy/i],
  ['openspec/config.yaml', /not a submodule|regular tracked copy/i],
  ['package.json', /copied in-tree|no submodule/i],
]

const REQUIRED: readonly (readonly [string, RegExp])[] = [
  ['openspec/specs/platform/host-boundary/spec.md', /git submodule/i],
  ['openspec/specs/platform/host-boundary/spec.md', /gitlink|160000/i],
  ['openspec/specs/platform/host-boundary/spec.md', /vendor\/MANIFEST\.json/],
  ['openspec/config.yaml', /submodule/i],
  ['package.json', /submodule/i],
]

test('authority carriers describe the pinned submodule, not the rejected tracked copy', () => {
  const failures = []
  for (const [rel, pattern] of STALE) {
    if (pattern.test(read(rel))) failures.push(`${rel} still matches ${pattern}`)
  }
  assert.equal(failures.length, 0, failures.join('; '))
})

test('authority carriers state the pin and the gitlink', () => {
  const failures = []
  for (const [rel, pattern] of REQUIRED) {
    if (!pattern.test(read(rel))) failures.push(`${rel} does not match ${pattern}`)
  }
  assert.equal(failures.length, 0, failures.join('; '))
})

test('the scenario spec does not name a phantom calculator module', () => {
  assert.doesNotMatch(read('openspec/specs/artifacts/scenarios/spec.md'), /src\/lib\/calc/)
})
