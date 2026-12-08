import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../helpers/run.mjs'

const SPEC = path.join(ROOT, 'openspec/specs/platform/distribution/spec.md')
const MANIFEST = path.join(ROOT, 'packages/bizsim-pack/package.json')

/** The requirement block, from its heading to the next H3 requirement. */
function requirementBlock(text: string, title: string): string | null {
  const start = text.indexOf(`### Requirement: ${title}`)
  if (start < 0) return null
  const rest = text.slice(start + 1)
  const end = rest.indexOf('\n### Requirement:')
  return end < 0 ? text.slice(start) : text.slice(start, start + 1 + end)
}

test('the distribution spec and the shipped manifest name the same engine range', () => {
  const text = fs.readFileSync(SPEC, 'utf8')
  const block = requirementBlock(text, 'The pack manifest declares publishable metadata and bounded host compatibility')
  assert.ok(block, 'the bounded-range requirement is missing from the live spec; archive the change that writes it')

  const named = /`(>=?[^`]*<\d[^`]*)`/.exec(block)
  assert.ok(named, 'the requirement names no literal range; a reader cannot tell which hosts are tested')

  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as { engines: { dsh: string } }
  assert.equal(
    named[1],
    manifest.engines.dsh,
    'the authority and the shipped manifest disagree about the tested host range',
  )
})

test('the distribution spec forbids a floor-only range', () => {
  const text = fs.readFileSync(SPEC, 'utf8')
  const block = requirementBlock(text, 'The pack manifest declares publishable metadata and bounded host compatibility')
  assert.ok(block, 'the bounded-range requirement is missing from the live spec')
  assert.doesNotMatch(
    block,
    /SHALL NOT declare\s+an upper bound|floor alone/i,
    'the requirement must not reintroduce the floor-only direction R-012 retired',
  )
  assert.match(block, /upper bound/i, 'the requirement must still state the upper bound')
})
