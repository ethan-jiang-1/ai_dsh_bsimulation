import { test } from 'vitest'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import * as host from '../../packages/bizsim-pack/src/index.ts'

/**
 * The Loader resolves a plugin package through `unwrapExports`, which prefers a
 * `default` export and collapses the module to it. A stray `export default
 * apply` therefore discards the named `Config`/`inject` bindings and the row
 * silently loses its declared configuration — DSH postmortem 0001. A Loader
 * smoke stays green through that regression, so the guard has to be explicit.
 *
 * The same check on the client half lives in `client-modules.spec.mjs`; this
 * file owns the host half.
 */

test('the host module has no default export and keeps its named contract', () => {
  assert.equal('default' in host, false, 'a default export makes Loader.unwrapExports discard Config/name')
  assert.equal(typeof host.apply, 'function')
  assert.equal(host.name, 'bizsim-host')
  assert.equal(typeof host.Config, 'object')
  assert.equal(typeof host.Config?.['~standard']?.validate, 'function', 'Config must use the standard-schema seam cordis reads')
})

test('the host namespace round-trips through the real Loader unwrap', () => {
  const loader = Object.create(Loader.prototype) as Loader
  assert.equal(loader.unwrapExports(host), host, 'unwrapExports must return the module namespace itself')
})

test('the Config predicate rejects a wrong-typed value and an unknown key', () => {
  const validate = host.Config['~standard'].validate
  assert.deepEqual(validate({}), { value: {} }, 'an empty row config is valid')
  assert.deepEqual(
    validate({ credentials: { enabled: false }, hostLog: { logDir: '/tmp/x' }, defaultWorkspace: { directoryName: 'a-b' } }),
    { value: { credentials: { enabled: false }, hostLog: { logDir: '/tmp/x' }, defaultWorkspace: { directoryName: 'a-b' } } },
  )

  const wrongType = validate({ credentials: { enabled: 'no' } })
  assert.ok(
    'issues' in wrongType && wrongType.issues.some(issue => /credentials\.enabled.*expected boolean/.test(issue.message)),
    `expected a boolean type error, got ${JSON.stringify(wrongType)}`,
  )

  const unknown = validate({ defaultWorkspac: { directoryName: 'x' } })
  assert.ok(
    'issues' in unknown && unknown.issues.some(issue => /defaultWorkspac/.test(issue.message)),
    `an unknown key must fail loud, got ${JSON.stringify(unknown)}`,
  )

  const unknownNested = validate({ defaultWorkspace: { unknownLeaf: 'x' } })
  assert.ok(
    'issues' in unknownNested && unknownNested.issues.some(issue => /defaultWorkspace\.unknownLeaf/.test(issue.message)),
    `an unknown nested key must fail loud, got ${JSON.stringify(unknownNested)}`,
  )

  const badLeaf = validate({ defaultWorkspace: { directoryName: '../escape' } })
  assert.ok('issues' in badLeaf && badLeaf.issues.length > 0, 'a path-separator leaf name must be refused')

  const badLogDir = validate({ hostLog: { logDir: 42 } })
  assert.ok('issues' in badLogDir && badLogDir.issues.length > 0, 'a non-string logDir must be refused')
})

test('Config accepts credentials.inherit/sourceHome and defaultWorkspace.env object while rejecting invalid types', () => {
  const validate = host.Config['~standard'].validate
  const credsRes = validate({ credentials: { inherit: true, sourceHome: '/tmp/h' } })
  assert.equal('issues' in credsRes, false, `expected valid credentials config, got ${JSON.stringify(credsRes)}`)

  const badInherit = validate({ credentials: { inherit: 'yes' } })
  assert.ok('issues' in badInherit && badInherit.issues.some(issue => /credentials\.inherit.*expected boolean/.test(issue.message)))

  const badSource = validate({ credentials: { sourceHome: 123 } })
  assert.ok('issues' in badSource && badSource.issues.some(issue => /credentials\.sourceHome.*expected string/.test(issue.message)))
})

test('Config rejects string defaultWorkspace.env and accepts env dictionary object', () => {
  const validate = host.Config['~standard'].validate
  const strEnv = validate({ defaultWorkspace: { env: 'x' } })
  assert.ok(
    'issues' in strEnv && strEnv.issues.some(issue => /defaultWorkspace\.env.*expected object/.test(issue.message)),
    `expected object type error, got ${JSON.stringify(strEnv)}`,
  )

  const objEnv = validate({ defaultWorkspace: { env: { DSH_HOME: '/tmp/h' } } })
  assert.equal('issues' in objEnv, false, `expected valid env object, got ${JSON.stringify(objEnv)}`)
})

test('the built lib/index.js bundle preserves the strict named Cordis contract with zero default export', async () => {
  const builtPath = path.resolve(import.meta.dirname, '../../packages/bizsim-pack/lib/index.js')
  const built = (await import(pathToFileURL(builtPath).href)) as {
    name?: string
    apply?: unknown
    Config?: { '~standard'?: { validate?: unknown } }
  }
  assert.equal('default' in built, false, 'built lib/index.js must have no default export')
  assert.deepEqual(Object.keys(built).sort(), ['Config', 'apply', 'name'])
  assert.equal(built.name, 'bizsim-host')
  assert.equal(typeof built.apply, 'function')
  assert.equal(typeof built.Config?.['~standard']?.validate, 'function')
  const loader = Object.create(Loader.prototype) as Loader
  assert.equal(loader.unwrapExports(built), built, 'unwrapExports must preserve built lib/index.js namespace')
})
