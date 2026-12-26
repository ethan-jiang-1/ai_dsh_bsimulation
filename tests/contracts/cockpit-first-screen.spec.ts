import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { at } from '../helpers/paths.ts'
import { projectionState } from '../../packages/bizsim-pack/src/client/contract/format.ts'

const BUNDLE = at('packages/bizsim-pack/lib/client.js')

/** Onboarding picker contract (unified intake entry, R-039). */
test('onboarding reuses the DSH picker and cancels without writing', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8')
  assert.match(source, /uiWorkspace\.pickDirectory\(\)/, 'the picker must be the DSH one')
  assert.match(source, /if \(!picked\) return null;/, 'a cancel must return before any create')
  const pickIndex = source.indexOf('uiWorkspace.pickDirectory()')
  const createIndex = source.indexOf('workspaces.create({ path: picked })')
  assert.ok(pickIndex >= 0 && createIndex > pickIndex, 'the workspace is created only after a path is picked')
})

test('opening a run points its session at the run before opening it', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8')
  const enterMatch = /fetch\(['"]bizsim\/session\/enter['"]/.exec(source)
  const enter = enterMatch ? enterMatch.index : -1
  const open = source.indexOf('uiWorkspace.openSession(sessionId)', enter)
  assert.ok(enter > 0, 'the client must call the enter route')
  assert.ok(open > enter, 'the session opens only after the binding request')
  assert.match(source, /openSelected\(item\.workspace\.workspaceId\s*\?\?\s*item\.workspace\.id\s*\?\?\s*['"]['"],\s*item\.row\.path,\s*\{/)
  assert.match(source, /workspacePath:\s*item\.workspace\.path/)
})

test('a refused bind resets and remains retryable', () => {
  const source = fs.readFileSync(BUNDLE, 'utf8')
  const enterMatches = [...source.matchAll(/fetch\(['"]bizsim\/session\/enter['"]/g)]
  assert.ok(enterMatches.length > 0, 'the client must call the enter route')
  const retryable = enterMatches.some((match) => {
    const tail = source.slice(match.index, match.index + 900)
    return /response\.ok/.test(tail) && /bindRef\.current = null/.test(tail)
  })
  assert.ok(retryable, 'a non-2xx bind must be recognized and clear bindRef.current')
  assert.match(
    source,
    /\[\s*props\.sessionId,\s*cwd,\s*noCase,\s*bindRetry,\s*wsConnected,\s*hasTargetHint,?\s*\]/,
    'the bind effect must retry refused binds via bindRetry and wsConnected reconnect without repolling /bizsim/cases on every 2s projection tick',
  )
  assert.match(source, /handleFailure\(\)/, 'refused or failed binds must schedule a bounded retry')
  assert.match(source, /attemptsRef\.current\.count\s*>=\s*MAX_BIND_ATTEMPTS/, 'bind retries must stay bounded by MAX_BIND_ATTEMPTS')
})

test('a no-run response clears the previous projection data', () => {
  const previous = { run: { id: 'case-a' }, readiness: { state: 'ready' }, legacy: false }
  assert.equal(projectionState({ loading: false, error: null, data: previous, failure: null }).kind, 'ready')
  assert.equal(
    projectionState({ loading: false, error: null, data: previous, failure: { code: 'no-run', status: 404 } }).kind,
    'no-case',
    'a session that lost its case must not keep rendering the last one',
  )
  assert.equal(
    projectionState({
      loading: false,
      error: null,
      data: previous,
      failure: { code: 'run-set-as-workspace', status: 400, workspace: '/ws' },
    }).kind,
    'run-set',
    'the run-set refusal keeps its parent',
  )
})

