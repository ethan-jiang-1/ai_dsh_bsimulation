import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import {
  checkMethodManifests,
  GENERATED_GUIDES_REL,
  GENERATED_MANIFESTS_REL,
  METHOD_SPECS_REL,
  parseEngineMarkdown,
} from '../../../tools/build/method-manifests.ts'
import { checkPack } from '../../../checks/gates/pack.ts'
import { ROOT } from '../../helpers/paths.ts'

function clonePackTree(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-manifests-'))
  fs.cpSync(path.join(ROOT, 'packages/bizsim-pack'), path.join(tmp, 'packages/bizsim-pack'), {
    recursive: true,
    filter: src => !src.includes('node_modules'),
  })
  return tmp
}

test('method-manifests validates all 5 ENGINE.md specs and detects drift, missing specs, formula mismatches, and symlinks', () => {
  // 1. Live repo must pass checkMethodManifests cleanly.
  const live = checkMethodManifests(ROOT)
  assert.equal(live.ok, true, live.errors.join('; '))
  assert.equal(live.errors.length, 0)

  // 2. Parse rejects malformed frontmatter cleanly.
  assert.throws(() => parseEngineMarkdown('no frontmatter here', 'bad/ENGINE.md'), /frontmatter/i)

  const tmp = clonePackTree()
  try {
    // 3. Tampering generated manifests.generated.ts triggers drift failure.
    const genPath = path.join(tmp, GENERATED_MANIFESTS_REL)
    fs.appendFileSync(genPath, '\n// drifted\n', 'utf8')
    const drifted = checkMethodManifests(tmp)
    assert.equal(drifted.ok, false)
    assert.match(drifted.errors.join('; '), /stale|drift/i)

    // Restore generated file, then tamper key_formulas in funnel-cohort/ENGINE.md.
    fs.copyFileSync(path.join(ROOT, GENERATED_MANIFESTS_REL), genPath)
    const fcSpec = path.join(tmp, METHOD_SPECS_REL, 'funnel-cohort', 'ENGINE.md')
    const origFc = fs.readFileSync(fcSpec, 'utf8')
    fs.writeFileSync(fcSpec, origFc.replace('fc.true_net_cac.v1', 'fc.bogus_formula.v1'), 'utf8')
    const badFormula = checkMethodManifests(tmp)
    assert.equal(badFormula.ok, false)
    assert.match(badFormula.errors.join('; '), /key_formulas|mismatch/i)

    // 4. Symlinked ENGINE.md must be refused fail-closed.
    fs.writeFileSync(fcSpec, origFc, 'utf8')
    const targetFile = path.join(tmp, 'outside.md')
    fs.writeFileSync(targetFile, origFc, 'utf8')
    fs.unlinkSync(fcSpec)
    fs.symlinkSync(targetFile, fcSpec)
    const symRes = checkMethodManifests(tmp)
    assert.equal(symRes.ok, false)
    assert.match(symRes.errors.join('; '), /symlink/i)

    // 5. Missing ENGINE.md fails closed.
    fs.unlinkSync(fcSpec)
    const missingRes = checkMethodManifests(tmp)
    assert.equal(missingRes.ok, false)
    assert.match(missingRes.errors.join('; '), /missing.*funnel-cohort|ENGINE\.md/i)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('pack gate integrates checkMethodManifests and fails on ENGINE.md frontmatter drift', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pack-manifest-'))
  try {
    fs.cpSync(path.join(ROOT, 'packages/bizsim-pack'), path.join(tmp, 'packages/bizsim-pack'), {
      recursive: true,
      filter: src => !src.includes('node_modules'),
    })
    fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(tmp, 'package.json'))
    fs.mkdirSync(path.join(tmp, 'vendor'), { recursive: true })
    fs.copyFileSync(path.join(ROOT, 'vendor/MANIFEST.json'), path.join(tmp, 'vendor/MANIFEST.json'))
    const wfSpec = path.join(tmp, METHOD_SPECS_REL, 'what-if', 'ENGINE.md')
    fs.writeFileSync(
      wfSpec,
      fs.readFileSync(wfSpec, 'utf8').replace('title_zh:', 'title_zh: DRIFTED_'),
      'utf8',
    )
    const res = checkPack(tmp)
    assert.equal(res.ok, false)
    assert.match(res.errors.join('; '), /method-manifests|manifests\.generated\.ts|stale/i)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('bsim methods --json and --describe emit generated manifest metadata, SOP guide, and minimal example', () => {
  const cli = path.join(ROOT, 'packages/bizsim-pack/scripts/bsim/cli.mjs')
  const listRaw = execFileSync(process.execPath, [cli, 'methods', '--json'], { cwd: ROOT, encoding: 'utf8' })
  const listed = JSON.parse(listRaw) as {
    methods: Array<{ id: string; title_zh?: string; boss_question_zh?: string; use_when?: string[] }>
  }
  assert.equal(listed.methods.length, 5)
  const fc = listed.methods.find(m => m.id === 'funnel-cohort')
  assert.ok(fc?.title_zh && fc.title_zh.length > 0)
  assert.ok(fc?.boss_question_zh && fc.boss_question_zh.length > 0)
  assert.ok(Array.isArray(fc?.use_when) && fc.use_when.length > 0)

  const descRaw = execFileSync(
    process.execPath,
    [cli, 'methods', '--describe', 'funnel-cohort', '--json'],
    { cwd: ROOT, encoding: 'utf8' },
  )
  const desc = JSON.parse(descRaw) as {
    id: string
    guide_markdown?: string
    minimal_example?: { schema?: string }
    key_formulas?: string[]
  }
  assert.equal(desc.id, 'funnel-cohort')
  assert.ok(typeof desc.guide_markdown === 'string' && desc.guide_markdown.includes('funnel-cohort'))
  assert.equal(desc.minimal_example?.schema, 'bizsim-funnel-cohort/1')
  assert.ok(Array.isArray(desc.key_formulas) && desc.key_formulas.includes('fc.true_net_cac.v1'))

  // Ensure manifests.generated.ts contains zero SOP prose (lightweight browser-safe metadata only)
  const manifestsSrc = fs.readFileSync(path.join(ROOT, GENERATED_MANIFESTS_REL), 'utf8')
  const guidesSrc = fs.readFileSync(path.join(ROOT, GENERATED_GUIDES_REL), 'utf8')
  assert.equal(manifestsSrc.includes('## 1.'), false)
  assert.equal(guidesSrc.includes('## 1.'), true)
})
