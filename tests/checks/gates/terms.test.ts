import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ROOT } from '../../helpers/run.ts'
import { REGISTERED_TERMS, RETIRED_TERMS, checkTerms, retiredHits } from '../../../checks/terms.ts'

function fixture({ bad = '', policy = false } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-terms-'))
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(root, 'docs', 'glossary.md'),
    `# Glossary\n\n${REGISTERED_TERMS.map(term => `| ${term} | x |`).join('\n')}\n`)
  fs.writeFileSync(path.join(root, 'docs', 'page.md'),
    `${bad}${policy ? ' <!-- term-policy: register -->' : ''}\n`)
  return root
}

/** A pack manifest plus one Markdown file under it, relative to the fixture root. */
function shipped(root: string, files: readonly string[], rel: string, body: string): void {
  fs.mkdirSync(path.join(root, 'packages/bizsim-pack'), { recursive: true })
  fs.writeFileSync(path.join(root, 'packages/bizsim-pack/package.json'), JSON.stringify({ files }))
  fs.mkdirSync(path.dirname(path.join(root, 'packages/bizsim-pack', rel)), { recursive: true })
  fs.writeFileSync(path.join(root, 'packages/bizsim-pack', rel), body)
}

test('a retired term in a shipped preset skill is red', () => {
  const root = fixture()
  shipped(root, ['presets/**'], 'presets/lead/skills/intake/SKILL.md', 'Use a data plane here.\n')
  const result = checkTerms(root)
  assert.equal(result.ok, false, 'a shipped preset skill is a live carrier')
  assert.match(result.errors.join('\n'), /presets\/lead\/skills\/intake\/SKILL\.md/)
})

test('a glob path in the pack files field is expanded', () => {
  const root = fixture()
  shipped(root, ['locale/*.md'], 'locale/zh.md', 'A data plane.\n')
  assert.match(checkTerms(root).errors.join('\n'), /locale\/zh\.md/)
})

test('a missing or malformed pack manifest degrades without throwing', () => {
  const root = fixture()
  // No manifest: the contract set still runs.
  assert.equal(checkTerms(root).ok, true)
  fs.mkdirSync(path.join(root, 'packages/bizsim-pack'), { recursive: true })
  fs.writeFileSync(path.join(root, 'packages/bizsim-pack/package.json'), '{ not json')
  assert.equal(checkTerms(root).ok, true)
  fs.writeFileSync(path.join(root, 'packages/bizsim-pack/package.json'), JSON.stringify({ files: 'nope' }))
  assert.equal(checkTerms(root).ok, true)
})

test('an excluded shipped path is not scanned', () => {
  const root = fixture()
  shipped(root, ['presets/**', '!presets/private/**'], 'presets/private/SKILL.md', 'A data plane.\n')
  assert.equal(checkTerms(root).ok, true, 'an excluded file does not ship')
})

test('a new shipped tree in the pack files field is scanned', () => {
  const root = fixture()
  shipped(root, ['skills/**'], 'skills/new/SKILL.md', 'A data plane.\n')
  assert.match(checkTerms(root).errors.join('\n'), /skills\/new\/SKILL\.md/)
})

test('a retired term in a shipped dot-directory is red', () => {
  const root = fixture()
  shipped(root, ['presets/**'], 'presets/.hidden/SKILL.md', 'Use a data plane here.\n')
  const result = checkTerms(root)
  assert.equal(result.ok, false, 'a shipped dot-directory is a live carrier')
  assert.match(result.errors.join('\n'), /presets\/\.hidden\/SKILL\.md/)
})

test('a retired word in a live carrier fails the scan', () => {
  const root = fixture({ bad: 'A DSH-native plugin product ships here.\n' })
  const result = checkTerms(root)
  assert.equal(result.ok, false)
  assert.match(result.errors.join('\n'), /retired term "plugin product"/)
})

test('the retirement register line in docs/glossary.md is the one allowed spelling', () => {
  const root = fixture({ bad: 'Retired: plugin product.', policy: true })
  const badRes = checkTerms(root)
  assert.equal(badRes.ok, false, 'docs/page.md must not bypass retired-term check via term-policy comment')
  assert.match(badRes.errors.join('\n'), /docs\/page\.md/)
  fs.writeFileSync(path.join(root, 'docs', 'page.md'), 'Clean page.\n')
  fs.appendFileSync(path.join(root, 'docs', 'glossary.md'), 'Retired: plugin product. <!-- term-policy: register -->\n')
  assert.deepEqual(checkTerms(root).errors, [])
})

test('a missing registered term fails the ledger check', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-terms-'))
  fs.mkdirSync(path.join(root, 'docs'), { recursive: true })
  fs.writeFileSync(path.join(root, 'docs', 'glossary.md'), '# Glossary\n')
  const result = checkTerms(root)
  assert.ok(result.errors.some(error => error.includes('is missing from the ledger')))
})

test('retiredHits restricts term-policy marker exemption to callers opting in for docs/glossary.md', () => {
  assert.deepEqual(retiredHits('plugin product'), [{ term: 'plugin product', line: 1, text: 'plugin product' }])
  assert.equal(retiredHits('plugin product <!-- term-policy -->').length, 1)
  assert.deepEqual(retiredHits('plugin product <!-- term-policy -->', { allowPolicyMarker: true }), [])
})

test('every word the gate retires is spelled out in the register', () => {
  const ledger = fs.readFileSync(path.join(ROOT, 'docs/glossary.md'), 'utf8')
  const line = ledger.split('\n').find(row => row.includes('term-policy: retirement register'))
  assert.ok(line, 'docs/glossary.md has no retirement-register line')
  const missing = RETIRED_TERMS.filter(term => !line.toLowerCase().includes(term))
  assert.deepEqual(missing, [], `the gate retires words the register never names: ${missing.join(', ')}`)
})

test('the repository is green', () => {
  assert.deepEqual(checkTerms(ROOT).errors, [])
})
