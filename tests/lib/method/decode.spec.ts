import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  booleanField,
  enumOf,
  finiteNumber,
  integerInRange,
  nonEmptyString,
  ownProp,
  plainObject,
  strictString,
  stringArray,
} from '../../../packages/bizsim-pack/src/lib/decode.ts'

test('plainObject accepts plain and null-prototype objects and rejects non-plain values', () => {
  const plain = { a: 1 }
  assert.deepEqual(plainObject(plain, 'payload'), { ok: true, value: plain })
  const nullProto = Object.create(null) as Record<string, unknown>
  nullProto.k = 'v'
  assert.deepEqual(plainObject(nullProto, 'payload'), { ok: true, value: nullProto })

  class Custom { value = 1 }
  for (const bad of [null, undefined, 'x', 42, true, [], new Date(), new Map(), /re/, new Custom()]) {
    const res = plainObject(bad, 'payload')
    assert.equal(res.ok, false, `expected plainObject to reject ${Object.prototype.toString.call(bad)}`)
    assert.equal(res.path, 'payload')
    assert.equal(res.code, 'expected_plain_object')
  }
})

test('ownProp reads own falsy values and ignores inherited Object.prototype keys', () => {
  const obj = { zero: 0, empty: '', flag: false, nested: { ok: true } } as Record<string, unknown>
  assert.equal(ownProp(obj, 'zero'), 0)
  assert.equal(ownProp(obj, 'empty'), '')
  assert.equal(ownProp(obj, 'flag'), false)
  assert.deepEqual(ownProp(obj, 'nested'), { ok: true })
  assert.equal(ownProp(obj, 'missing'), undefined)
  for (const inherited of ['toString', 'constructor', 'valueOf', '__proto__', 'hasOwnProperty']) {
    assert.equal(ownProp(obj, inherited), undefined, `must ignore inherited key ${inherited}`)
  }
})

test('strictString and nonEmptyString reject non-strings and whitespace-only values', () => {
  assert.deepEqual(strictString('', 's'), { ok: true, value: '' })
  assert.deepEqual(strictString(' hello ', 's'), { ok: true, value: ' hello ' })
  assert.deepEqual(nonEmptyString('  hi\t', 's'), { ok: true, value: 'hi' })

  for (const bad of [null, undefined, 0, 12, true, {}, []]) {
    const s = strictString(bad, 'field')
    assert.equal(s.ok, false)
    assert.equal(s.path, 'field')
    assert.equal(s.code, 'expected_string')
  }
  for (const blank of ['', '   ', '\t\n']) {
    const ne = nonEmptyString(blank, 'field')
    assert.equal(ne.ok, false)
    assert.equal(ne.path, 'field')
    assert.equal(ne.code, 'expected_non_empty_string')
  }
})

test('finiteNumber and integerInRange reject NaN, Infinity, floats, and out-of-range values', () => {
  assert.deepEqual(finiteNumber(0, 'n'), { ok: true, value: 0 })
  assert.deepEqual(finiteNumber(-3.5, 'n'), { ok: true, value: -3.5 })
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '42', null, true]) {
    const res = finiteNumber(bad, 'n')
    assert.equal(res.ok, false)
    assert.equal(res.path, 'n')
    assert.equal(res.code, 'expected_finite_number')
  }

  assert.deepEqual(integerInRange(1, 1, 10, 'i'), { ok: true, value: 1 })
  assert.deepEqual(integerInRange(10, 1, 10, 'i'), { ok: true, value: 10 })
  for (const bad of [0, 11, 2.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1, '5']) {
    const res = integerInRange(bad, 1, 10, 'i')
    assert.equal(res.ok, false, `expected integerInRange to reject ${String(bad)}`)
    assert.equal(res.path, 'i')
  }
})

test('enumOf accepts allowed literals and rejects unknown values and prototype names', () => {
  const modes = ['bind', 'view', 'retire', 'reset'] as const
  assert.deepEqual(enumOf('view', modes, 'mode'), { ok: true, value: 'view' })
  for (const bad of ['delete', 'toString', 'constructor', '__proto__', '', 1, null]) {
    const res = enumOf(bad, modes, 'mode')
    assert.equal(res.ok, false, `expected enumOf to reject ${String(bad)}`)
    assert.equal(res.path, 'mode')
    assert.equal(res.code, 'invalid_enum')
  }
})

test('booleanField accepts strictly booleans and rejects coerced truthy/falsy inputs', () => {
  assert.deepEqual(booleanField(true, 'b'), { ok: true, value: true })
  assert.deepEqual(booleanField(false, 'b'), { ok: true, value: false })
  for (const bad of ['true', 'false', 0, 1, null, undefined, {}]) {
    const res = booleanField(bad, 'b')
    assert.equal(res.ok, false)
    assert.equal(res.path, 'b')
    assert.equal(res.code, 'expected_boolean')
  }
})

test('stringArray preserves nested element error paths and supports nonEmptyItems', () => {
  assert.deepEqual(stringArray(['a', ''], 'items'), { ok: true, value: ['a', ''] })
  assert.deepEqual(stringArray([' a ', 'b'], 'items', { nonEmptyItems: true }), { ok: true, value: ['a', 'b'] })

  const nonArr = stringArray('not-array', 'items')
  assert.equal(nonArr.ok, false)
  assert.equal(nonArr.path, 'items')
  assert.equal(nonArr.code, 'expected_array')

  const badElem = stringArray(['ok', 42], 'items')
  assert.equal(badElem.ok, false)
  assert.equal(badElem.path, 'items[1]')
  assert.equal(badElem.code, 'expected_string')

  const blankElem = stringArray(['ok', '   '], 'items', { nonEmptyItems: true })
  assert.equal(blankElem.ok, false)
  assert.equal(blankElem.path, 'items[1]')
  assert.equal(blankElem.code, 'expected_non_empty_string')
})
