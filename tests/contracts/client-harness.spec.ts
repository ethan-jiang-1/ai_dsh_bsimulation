import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))

const FILES = [
  'tests/contracts/cockpit-client.spec.ts',
  'tests/contracts/cockpit-client-store.spec.ts',
  'tests/contracts/cockpit-client-interactions.spec.ts',
  'tests/contracts/cockpit-client-surfaces.spec.ts',
  'tests/contracts/cockpit-documents.spec.ts',
  'tests/contracts/cockpit-shell.spec.ts',
  'tests/contracts/cockpit-surface.spec.ts',
  'tests/contracts/cockpit-settings-client.spec.ts',
]

test('every client contract suite imports the shared harness', () => {
  for (const rel of FILES) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8')
    assert.match(
      text,
      /from '\.\.\/helpers\/client-bundle\.ts'/,
      `${rel} must import the shared client harness`,
    )
    assert.doesNotMatch(
      text,
      /^function (?:loadBundle|textOf)\b/m,
      `${rel} must not define a local loader or text extractor; use tests/helpers/client-bundle.ts`,
    )
  }
})

test('the shared harness exports the loader and the extractor', () => {
  const text = fs.readFileSync(path.join(root, 'tests/helpers/client-bundle.ts'), 'utf8')
  assert.match(text, /export function loadClientBundle/)
  assert.match(text, /import \{ apply, inject \}/, 'the harness imports the real module')
  assert.doesNotMatch(text, /new Function\(/, 'the harness must not evaluate the bundle text')
  assert.match(text, /export function textOf/)
  assert.doesNotMatch(text, /proves rendering/i, 'the harness is not a rendering proof')
})

function walkTestSources(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkTestSources(full, out)
    else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) out.push(full)
  }
  return out
}

test('retired fake-React helpers stay deleted and no test file imports them or touches React private internals', () => {
  assert.equal(
    fs.existsSync(path.join(root, 'tests/helpers/client-hooks.ts')),
    false,
    'tests/helpers/client-hooks.ts must stay deleted (R-063)',
  )
  assert.equal(
    fs.existsSync(path.join(root, 'tests/helpers/cockpit-client-fixture.ts')),
    false,
    'tests/helpers/cockpit-client-fixture.ts must stay deleted (R-063)',
  )
  const selfRel = 'tests/contracts/client-harness.spec.ts'
  const banned = [
    'helpers/client-hooks',
    'helpers/cockpit-client-fixture',
    '__CLIENT_' + 'INTERNALS',
  ]
  const hits: string[] = []
  for (const file of walkTestSources(path.join(root, 'tests'))) {
    const rel = path.relative(root, file).replaceAll('\\', '/')
    if (rel === selfRel) continue
    const text = fs.readFileSync(file, 'utf8')
    for (const token of banned) {
      if (text.includes(token)) hits.push(`${rel}: ${token}`)
    }
  }
  assert.deepEqual(hits, [], `retired fake-React references found:\n${hits.join('\n')}`)
})
