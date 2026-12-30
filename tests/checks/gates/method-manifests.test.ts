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
  SIM_ENGINES_SKILL_REL,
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

test('method-manifests validates sole what-if ENGINE.md spec and detects drift, missing specs, formula mismatches, and symlinks', () => {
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

    // Restore generated file, then tamper key_formulas in what-if/ENGINE.md.
    fs.copyFileSync(path.join(ROOT, GENERATED_MANIFESTS_REL), genPath)
    const wiSpec = path.join(tmp, METHOD_SPECS_REL, 'what-if', 'ENGINE.md')
    const origWi = fs.readFileSync(wiSpec, 'utf8')
    fs.writeFileSync(wiSpec, origWi.replace('calc.causal_eval.v2', 'calc.bogus_formula.v9'), 'utf8')
    const badFormula = checkMethodManifests(tmp)
    assert.equal(badFormula.ok, false)
    assert.match(badFormula.errors.join('; '), /key_formulas|mismatch/i)

    // 4. Symlinked ENGINE.md must be refused fail-closed.
    fs.writeFileSync(wiSpec, origWi, 'utf8')
    const targetFile = path.join(tmp, 'outside.md')
    fs.writeFileSync(targetFile, origWi, 'utf8')
    fs.unlinkSync(wiSpec)
    fs.symlinkSync(targetFile, wiSpec)
    const symRes = checkMethodManifests(tmp)
    assert.equal(symRes.ok, false)
    assert.match(symRes.errors.join('; '), /symlink/i)

    // 5. Missing ENGINE.md fails closed.
    fs.unlinkSync(wiSpec)
    const missingRes = checkMethodManifests(tmp)
    assert.equal(missingRes.ok, false)
    assert.match(missingRes.errors.join('; '), /missing.*what-if|ENGINE\.md/i)

    // 6. sim-engines/SKILL.md drift, missing artifact_file/bizsim_methods, missing file, symlinked dir/file, and unreadable fail closed.
    fs.writeFileSync(wiSpec, origWi, 'utf8')
    const skillPath = path.join(tmp, SIM_ENGINES_SKILL_REL)
    const skillDir = path.dirname(skillPath)
    const origSkill = fs.readFileSync(skillPath, 'utf8')

    fs.writeFileSync(skillPath, origSkill.replaceAll('what-if', 'removed-engine'), 'utf8')
    const skillDrift = checkMethodManifests(tmp)
    assert.equal(skillDrift.ok, false)
    assert.match(skillDrift.errors.join('; '), /sim-engines.*what-if/i)

    fs.writeFileSync(skillPath, origSkill.replaceAll('scenarios/model.json', 'scenarios/wrong.json'), 'utf8')
    const artifactDrift = checkMethodManifests(tmp)
    assert.equal(artifactDrift.ok, false)
    assert.match(artifactDrift.errors.join('; '), /artifact_file.*model\.json/i)

    fs.writeFileSync(skillPath, origSkill.replaceAll('bizsim_methods', 'read_only_tool'), 'utf8')
    const toolDrift = checkMethodManifests(tmp)
    assert.equal(toolDrift.ok, false)
    assert.match(toolDrift.errors.join('; '), /bizsim_methods/i)

    if (process.platform !== 'win32' && typeof process.getuid === 'function' && process.getuid() !== 0) {
      fs.writeFileSync(skillPath, origSkill, 'utf8')
      fs.chmodSync(skillPath, 0o000)
      try {
        const unreadableRes = checkMethodManifests(tmp)
        assert.equal(unreadableRes.ok, false)
        assert.match(unreadableRes.errors.join('; '), /unreadable.*sim-engines/i)
      } finally {
        fs.chmodSync(skillPath, 0o644)
      }
    }

    const symSkillTarget = path.join(tmp, 'outside-skill.md')
    fs.writeFileSync(symSkillTarget, origSkill, 'utf8')
    fs.unlinkSync(skillPath)
    fs.symlinkSync(symSkillTarget, skillPath)
    const skillSymlink = checkMethodManifests(tmp)
    assert.equal(skillSymlink.ok, false)
    assert.match(skillSymlink.errors.join('; '), /symlink.*sim-engines|sim-engines.*symlink/i)

    fs.unlinkSync(skillPath)
    const missingSkill = checkMethodManifests(tmp)
    assert.equal(missingSkill.ok, false)
    assert.match(missingSkill.errors.join('; '), /missing.*sim-engines/i)

    const outsideSkillDir = path.join(tmp, 'outside-sim-engines-dir')
    fs.mkdirSync(outsideSkillDir, { recursive: true })
    fs.writeFileSync(path.join(outsideSkillDir, 'SKILL.md'), origSkill, 'utf8')
    fs.rmSync(skillDir, { recursive: true, force: true })
    fs.symlinkSync(outsideSkillDir, skillDir, 'dir')
    const symlinkDirRes = checkMethodManifests(tmp)
    assert.equal(symlinkDirRes.ok, false)
    assert.match(symlinkDirRes.errors.join('; '), /symlink.*sim-engines/i)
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
  assert.equal(listed.methods.length, 1)
  const wi = listed.methods.find(m => m.id === 'what-if')
  assert.ok(wi?.title_zh && wi.title_zh.length > 0)
  assert.ok(wi?.boss_question_zh && wi.boss_question_zh.length > 0)
  assert.ok(Array.isArray(wi?.use_when) && wi.use_when.length > 0)

  const descRaw = execFileSync(
    process.execPath,
    [cli, 'methods', '--describe', 'what-if', '--json'],
    { cwd: ROOT, encoding: 'utf8' },
  )
  const desc = JSON.parse(descRaw) as {
    id: string
    guide_markdown?: string
    minimal_example?: { schema?: string }
    key_formulas?: string[]
  }
  assert.equal(desc.id, 'what-if')
  assert.ok(typeof desc.guide_markdown === 'string' && desc.guide_markdown.includes('what-if'))
  assert.equal(desc.minimal_example?.schema, 'bizsim-causal-what-if/2')
  assert.ok(Array.isArray(desc.key_formulas) && desc.key_formulas.includes('calc.causal_eval.v2'))

  // Ensure manifests.generated.ts contains zero SOP prose (lightweight browser-safe metadata only)
  const manifestsSrc = fs.readFileSync(path.join(ROOT, GENERATED_MANIFESTS_REL), 'utf8')
  const guidesSrc = fs.readFileSync(path.join(ROOT, GENERATED_GUIDES_REL), 'utf8')
  assert.equal(manifestsSrc.includes('## 1.'), false)
  assert.equal(guidesSrc.includes('## 1.'), true)
})
