import { test } from 'vitest'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../../helpers/run.mjs'
import { manualFacts, requiredManualFacts } from '../../../tools/release/manual-facts.mjs'

const PACK = path.join(ROOT, 'packages/bizsim-pack')
const MANUAL = path.join(ROOT, '_dist', '安装手册.md')
const manifest = JSON.parse(fs.readFileSync(path.join(PACK, 'package.json'), 'utf8')) as {
  name: string
  version: string
  engines?: { dsh?: string }
}
const vendor = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor/MANIFEST.json'), 'utf8')) as { tag: string }
const text = fs.readFileSync(MANUAL, 'utf8')
const readRequiredFacts = requiredManualFacts as (facts: ReturnType<typeof manualFacts>) => Array<[string, string]>

test('the manual repeats every volatile fact from the one facts source', () => {
  const facts = manualFacts({ manifest, vendorTag: vendor.tag, date: '2026-01-01', tarballPath: null })
  for (const [label, value] of readRequiredFacts(facts)) {
    assert.ok(value.length > 0, `${label} is empty in the facts source`)
    assert.ok(text.includes(value), `manual does not repeat ${label} (${value})`)
  }
  assert.match(text, new RegExp(`^\\| 版本 \\| ${manifest.version.replaceAll('.', '\\.')} \\|$`, 'm'))
  assert.match(text, new RegExp(`- 端口：本手册使用 ${facts.port}；`))
  assert.match(text, new RegExp(`- 启动入口：\\\`dsh --profile ${facts.profile}\\\``))
})

test('the manual and the tracked artifact manifest agree without the tarball', () => {
  const digest = /^\| SHA-256 \| `([0-9a-f]{64})`/m.exec(text)?.[1]
  assert.match(digest ?? '', /^[0-9a-f]{64}$/, 'the manual has no SHA-256 row; rerun pnpm export-dist')
  const artifactPath = path.join(ROOT, 'checks/release/artifact-manifest.json')
  assert.ok(fs.existsSync(artifactPath), 'the tracked artifact manifest is missing; run pnpm export-dist')
  const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8')) as {
    format: number
    name: string
    version: string
    tarball: string
    bytes: number
    sha256: string
  }
  assert.equal(artifact.format, 1)
  assert.equal(artifact.name, manifest.name)
  assert.equal(artifact.version, manifest.version)
  assert.equal(artifact.tarball, `${manifest.name}-${manifest.version}.tgz`)
  assert.equal(digest, artifact.sha256, 'the manual digest and artifact manifest disagree')
  const tarball = process.env.BSIM_MANUAL_TEST_TARBALL
    ?? path.join(ROOT, '_dist', `${manifest.name}-${manifest.version}.tgz`)
  if (!fs.existsSync(tarball)) {
    console.info(`no ${tarball}; manifest/manual checked without the artifact`)
    return
  }
  const bytes = fs.readFileSync(tarball)
  assert.equal(bytes.length, artifact.bytes, 'the tarball size and artifact manifest disagree')
  const actual = crypto.createHash('sha256').update(bytes).digest('hex')
  assert.equal(digest, actual, 'the manual digest does not describe the packed tarball')
  assert.equal(artifact.sha256, actual, 'the artifact manifest does not describe the packed tarball')
})

test('the manual template hardcodes neither the profile name nor the port', () => {
  const source = fs.readFileSync(path.join(ROOT, 'tools/release/export-dist.mjs'), 'utf8')
  assert.equal(/(?<![-\w])bizsim(?![-\w])/.test(source), false, 'export-dist still hardcodes the profile name')
  assert.equal(/\b3132\b/.test(source), false, 'export-dist still hardcodes the port')
})
