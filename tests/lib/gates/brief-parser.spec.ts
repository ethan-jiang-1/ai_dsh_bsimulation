import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

import { parseValidatedBrief, readBrief, validateBrief } from '../../../packages/bizsim-pack/src/lib/brief-core.ts'
import { renderBriefText } from '../../../packages/bizsim-pack/src/lib/brief-render.ts'
import { freshRun } from '../../helpers/run.ts'
import { sampleBrief, writeBriefFile } from '../../helpers/brief.ts'

test('parseValidatedBrief returns one strongly typed view and the same field errors as validateBrief', () => {
  const runDir = freshRun()
  const raw = structuredClone(sampleBrief(runDir))
  const parsed = parseValidatedBrief(raw)
  assert.ok(parsed, 'a JSON object must parse')
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.errors, [])
  assert.equal(parsed.raw, raw, 'the raw authored object stays the identity/digest source')
  assert.notEqual(parsed.value, raw, 'the typed view is a fresh in-memory object')
  assert.equal(parsed.value.call?.recommendation, raw.call.recommendation)
  assert.equal(parsed.value.instrument?.validation?.conditions?.[0]?.id, 'PEV-C-1')
  assert.equal(parsed.value.ask?.options?.[0]?.label, raw.ask.options[0]?.label)

  const invalid = structuredClone(sampleBrief(runDir))
  invalid.call.recommendation = 'maybe'
  invalid.ask.options = []
  const invalidParsed = parseValidatedBrief(invalid)
  assert.ok(invalidParsed)
  assert.equal(invalidParsed.ok, false)
  assert.deepEqual(invalidParsed.errors, validateBrief(invalid).errors)
  assert.ok(invalidParsed.errors.some(line => line.startsWith('call.recommendation:')))
  assert.ok(invalidParsed.errors.some(line => line.startsWith('ask.options:')))

  assert.equal(parseValidatedBrief(null), null)
  assert.equal(parseValidatedBrief([]), null)
  assert.deepEqual(validateBrief(null), { errors: ['brief: must be a JSON object'], missing: ['brief'] })
})

test('legacy v7..v12 brief aliases normalize in memory only and never change the authored JSON or digest', () => {
  const runDir = freshRun()
  const legacy = structuredClone(sampleBrief(runDir))
  Reflect.set(legacy, 'against', {
    dissent: [{ lens: 'cfo', dissent: 'the cash buffer is too thin' }],
    red_team: [{ criterion: 'churn is not observable' }],
  })
  Reflect.set(legacy.ask, 'recommended', 1)
  const before = JSON.stringify(legacy)

  const parsed = parseValidatedBrief(legacy)
  assert.ok(parsed)
  assert.equal(parsed.ok, true, parsed.errors.join('; '))
  assert.equal(parsed.value.against?.dissent?.[0]?.claim, 'the cash buffer is too thin')
  assert.equal(parsed.value.against?.red_team?.[0]?.failure_mode, 'churn is not observable')
  assert.equal(parsed.value.against?.red_team?.[0]?.kill_criterion, 'churn is not observable')
  assert.equal(parsed.value.ask?.recommended, 'Capped pilot')

  // Read-only: the authored object (and its JSON) keeps the legacy spellings.
  assert.equal(JSON.stringify(legacy), before)
  assert.equal('claim' in (parsed.value.against?.dissent?.[0] ?? {}), true)
  assert.equal(parsed.raw, legacy)

  // readBrief returns the authored object (digest source), not the normalized view.
  const file = path.join(runDir, 'assessment/DECISION.json')
  writeBriefFile(runDir, legacy)
  const textBefore = fs.readFileSync(file, 'utf8')
  const read = readBrief(runDir)
  assert.ok(read.brief)
  assert.ok(read.raw)
  assert.equal(fs.readFileSync(file, 'utf8'), textBefore)
  assert.equal('claim' in (read.brief.against?.dissent?.[0] ?? {}), true, 'the returned brief is the normalized view')
  assert.equal('claim' in (read.raw.against?.dissent?.[0] ?? {}), false, 'the raw object keeps the authored spelling')
  assert.equal(parseValidatedBrief(read.raw)?.value.against?.dissent?.[0]?.claim, 'the cash buffer is too thin')
})

test('v13+ malformed rows still fail naming the field through the same parser', () => {
  const runDir = freshRun({ type: 'decision_review' })
  const bad = structuredClone(sampleBrief(runDir))
  Reflect.set(bad, 'against', { dissent: [null], red_team: [{ failure_mode: 'x', kill_criterion: 'y' }] })
  const parsed = parseValidatedBrief(bad, { runType: 'decision_review' })
  assert.ok(parsed)
  assert.equal(parsed.ok, false)
  assert.ok(parsed.errors.some(line => line.startsWith('against.dissent[0]')))
  assert.deepEqual(parsed.errors, validateBrief(bad, { runType: 'decision_review' }).errors)
})

test('readBrief checks nesting depth before scalar validation (coded, not RangeError)', () => {
  const runDir = freshRun()
  const file = path.join(runDir, 'assessment/DECISION.json')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const depth = 6000
  fs.writeFileSync(file, `${'{"a":'.repeat(depth)}1${'}'.repeat(depth)}`)
  let thrown: unknown
  try {
    readBrief(runDir)
  } catch (error) {
    thrown = error
  }
  assert.ok(thrown instanceof Error, 'a deep brief must throw the coded refusal')
  assert.match(thrown.message, /nesting depth exceeds 64/)
  assert.equal((thrown as Error & { code?: string }).code, 'EINVAL')
})

test('a malformed change[].refs or baseline is normalized, never a renderer TypeError', () => {
  const runDir = freshRun()
  const raw = structuredClone(sampleBrief(runDir))
  const change = raw.change?.[0]
  assert.ok(change)
  Reflect.set(change, 'refs', 'B-001')
  Reflect.set(change, 'baseline', { nope: true })
  change.source = ''
  const parsed = parseValidatedBrief(raw)
  assert.ok(parsed)
  assert.equal(parsed.value.change?.[0]?.refs, undefined)
  assert.equal(parsed.value.change?.[0]?.baseline, undefined)
  const text = renderBriefText(parsed.value, 'digest')
  assert.match(text, /\| starting cash \|/)
  assert.match(text, /not stated/)
})

test('validateBrief rejects hollow crux refs and non-array validation conditions', () => {
  const runDir = freshRun()
  const badRefs = sampleBrief(runDir)
  ;(badRefs.crux as Array<{ refs: unknown[] }>)[0]!.refs = ['', 42]
  assert.ok(validateBrief(badRefs, { runType: 'quick_review' }).errors.length > 0)

  const badCond = sampleBrief(runDir)
  ;(badCond as { instrument: { validation: { conditions: unknown } } }).instrument.validation.conditions = 'not-an-array'
  assert.ok(validateBrief(badCond, { runType: 'quick_review' }).errors.length > 0)
})
