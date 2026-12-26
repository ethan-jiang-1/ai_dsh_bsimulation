import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { at } from '../helpers/paths.ts'

const PRESETS = ['lead', 'analyst', 'critic', 'panelist', 'validator']
const PRESET_DIR = at('packages/bizsim-pack/presets')
const REFERENCE = at('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md')
const REFERENCE_ZH = at('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-ZH.md')
const REFERENCE_EN = at('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-EN.md')
const REFERENCE_RULES = at('packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION-RULES.md')
const WORKSPACE_MANUAL = at('packages/bizsim-pack/scaffold/AGENTS.md')

function read(file: string): string {
  assert.ok(fs.existsSync(file), `missing file: ${path.relative(process.cwd(), file)}`)
  return fs.readFileSync(file, 'utf8')
}

test('the five presets carry the case-language output rule', () => {
  for (const preset of PRESETS) {
    const file = path.join(PRESET_DIR, preset, 'preset.patch.yml')
    const text = read(file)
    assert.match(
      text,
      /案件的交付语言/u,
      `${preset} preset does not require the case delivery language`,
    )
    assert.match(text, /CURRENT\.md/u, `${preset} preset does not name the compass language`)
    assert.doesNotMatch(
      text,
      /面向用户的文字用简体中文；/u,
      `${preset} preset still hardcodes Chinese for every case`,
    )
    assert.match(
      text,
      /标识符、枚举、文件名、代码保持英文/u,
      `${preset} preset does not keep identifiers English`,
    )
  }
})

test('the communication reference carries both template sets', () => {
  const indexText = read(REFERENCE)
  const zhText = read(REFERENCE_ZH)
  const enText = read(REFERENCE_EN)
  const rulesText = read(REFERENCE_RULES)
  for (const child of ['COMMUNICATION-RULES.md', 'COMMUNICATION-ZH.md', 'COMMUNICATION-EN.md']) {
    assert.ok(indexText.includes(child), `COMMUNICATION.md 1-hop index is missing ${child}`)
  }
  for (const label of ['进度', '结论', '依据', '待定', '可靠性']) {
    assert.ok(zhText.includes(label), `COMMUNICATION-ZH.md is missing the Chinese "${label}" line`)
  }
  for (const label of ['Progress', 'Conclusion', 'Basis', 'Open', 'Reliability']) {
    assert.ok(enText.includes(label), `COMMUNICATION-EN.md is missing the English "${label}" line`)
  }
  for (const checkpoint of ['H0', 'H1', 'H2']) {
    assert.ok(zhText.includes(checkpoint), `COMMUNICATION-ZH.md is missing ${checkpoint}`)
    assert.ok(enText.includes(checkpoint), `COMMUNICATION-EN.md is missing ${checkpoint}`)
  }
  assert.match(indexText, /ask_user_question/u, 'communication reference index does not name the checkpoint tool')
  assert.match(enText, /Confirm \(Recommended\)/u, 'COMMUNICATION-EN.md does not carry the English H0 card')
  assert.match(zhText, /\(Recommended\)/u, 'COMMUNICATION-ZH.md does not keep the recommended marker')
  assert.match(rulesText, /禁用/u, 'COMMUNICATION-RULES.md does not carry the banned-word list')
})

test('the Lead names the communication reference', () => {
  const lead = read(path.join(PRESET_DIR, 'lead', 'preset.patch.yml'))
  assert.match(lead, /reference\/COMMUNICATION\.md/u, 'Lead persona does not point at the communication reference')
  const manual = read(WORKSPACE_MANUAL)
  assert.match(manual, /COMMUNICATION\.md/u, 'the case manual detail index does not name the communication reference')
})

test('model-produced surfaces follow the case delivery language in every persona prompt', () => {
  for (const preset of PRESETS) {
    const text = read(path.join(PRESET_DIR, preset, 'preset.patch.yml'))
    assert.match(
      text,
      /含工具调用 description/u,
      `${preset} language rule must name tool-call descriptions (the host renders them verbatim)`,
    )
    assert.match(
      text,
      /步骤间叙述/u,
      `${preset} language rule must name inter-step narration`,
    )
  }
  const lead = read(path.join(PRESET_DIR, 'lead', 'preset.patch.yml'))
  assert.match(
    lead,
    /建案前读 `runs\/_run-settings\.json` 的 locale/u,
    'the Lead must resolve the pre-case delivery language from the workspace locale',
  )
  const rules = read(REFERENCE_RULES)
  assert.match(
    rules,
    /工具调用 description/u,
    'the shipped communication reference must carry the tool-description shape rule',
  )
})

test('the H2 card template in zh and en omits Recommended', () => {
  const zhText = read(REFERENCE_ZH)
  const zhStart = zhText.indexOf('### H2 —')
  const zhBlockMatch = zhText.slice(zhStart).match(/```text\n([\s\S]*?)\n```/)
  const zhBlock = zhBlockMatch?.[1]
  assert.ok(zhStart >= 0 && zhBlock !== undefined, 'expected Chinese ### H2 code template in COMMUNICATION-ZH.md')
  assert.doesNotMatch(zhBlock, /（Recommended）|\(Recommended\)/u, 'Chinese H2 adoption card template must not mark (Recommended)')

  const enText = read(REFERENCE_EN)
  const enStart = enText.indexOf('### 8.4 H2 card')
  const enBlockMatch = enText.slice(enStart).match(/```text\n([\s\S]*?)\n```/)
  const enBlock = enBlockMatch?.[1]
  assert.ok(enStart >= 0 && enBlock !== undefined, 'expected English ### 8.4 H2 code template in COMMUNICATION-EN.md')
  assert.doesNotMatch(enBlock, /（Recommended）|\(Recommended\)/u, 'English H2 adoption card template must not mark (Recommended)')
})
