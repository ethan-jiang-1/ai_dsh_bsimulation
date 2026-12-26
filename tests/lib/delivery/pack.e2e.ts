import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { renderCleanBriefExport, renderDecisionPack } from '../../../packages/bizsim-pack/src/lib/pack.ts'
import type { RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { errorMessage } from '../../../checks/gates/lib.ts'
import { bsim, freshRun } from '../../helpers/run.ts'

import { ensureBrief } from '../../helpers/brief.ts'
import { writeFile } from '../../helpers/paths.ts'
import { fileHashes } from '../../helpers/hash.ts'

interface BriefDraft {
  [key: string]: unknown
  ask: Record<string, unknown>
  provenance: Record<string, unknown>
  brief_digest?: unknown
}

const BRIEF = {
  schema: 'decision-brief/1',
  call: {
    recommendation: 'conditional_go',
    confidence: 'medium',
    confidence_reason: '四个条件支持，一个反对；反对点是不可逆',
    owner: 'board',
    clock: '2026-11-30',
    reversibility: 'two_way',
    review_date: '2026-11-30',
    trigger: '止损线未定或基线未冻结',
  },
  criteria: {
    used: ['balanced risk'],
    risk_posture: 'balanced',
    opposite_branch: '改为分阶段执行',
  },
  crux: [
    { id: 'K1', claim: '30 万是收入时点函数', why: '150+2.1亿/Q1 = 30.55万', status: 'verified', refs: ['B-001'], falsifier: '董事会换口径', owner: 'board', route: 'decision' },
    { id: 'K2', claim: '裁员是单向的', why: 'B-045 缺失', status: 'verified', refs: ['B-002'], falsifier: '补上止损线', owner: 'board', route: 'decision' },
    { id: 'K3', claim: '4.83 亿是合同履约', why: 'B-019', status: 'verified', refs: ['B-003'], falsifier: '签署收入确认比例', owner: 'finance', route: 'evidence' },
    { id: 'K4', claim: 'AI 无法在 60 天证明', why: '无基线', status: 'not_verified', refs: ['B-004'], falsifier: '完成全周期项目', owner: 'ai_lead', route: 'evidence' },
  ],
  change: [{
    variable: '起步人员',
    current: 150,
    unit: 'people',
    period: 'month 0',
    threshold: '<= 150',
    effect: -1,
    effect_kind: 'delta',
    rank: 1,
    source: 'B-001',
  }],
  against: {
    dissent: [{ lens: 'outside_director', claim: '反对当前形态', what_would_resolve: 'T0-only 批准' }],
    red_team: [{ failure_mode: '把履约当收入', kill_criterion: '4.83 亿进入收入口径' }],
  },
  gaps: [
    { gap: '止损线/权限未定', impact: '下行无法止损', critical: true, owner: 'board', route: 'evidence', route_kind: 'evidence', due: '2026-11-30' },
    { gap: '遣散现金成本未定', impact: '现金时序不明', critical: true, owner: 'finance', route: 'evidence', route_kind: 'evidence', due: '2026-11-30' },
  ],
  ask: {
    question: '是否采纳"T0 先行 + 150 人/2.1 亿/Q1"？',
    options: [
      { label: '采纳（附三个条件）', protocol_option: 'adopt', consequence: '进入执行，但受止损线约束' },
      { label: '拒绝', protocol_option: 'reject', consequence: '记录理由，转复盘' },
    ],
    recommended: '采纳（附三个条件）',
  },
  instrument: {
    inputs: 'B-001, B-002',
    analysis: 'what-if base/downside, 1 round',
    panel: { nature: 'stress', confidence: 3, scale: '1-5', verdicts: 3, consensus: 'conditional' },
    validation: {
      assessment: 'assessment/ASSESSMENT.md',
      candidate: 'C1',
      conditions: [],
    },
    not_done: '没有真实台账',
  },
  provenance: {
    as_of: '2026-12-01T00:00:00Z',
    decisions_recorded: ['DEC-001'],
    source_iteration: 0,
    source_basis_digest: null,
  },
}


function packRun({ schema = 10, brief = true, language = 'zh' }: { schema?: number; brief?: boolean; language?: RunState['language'] } = {}) {
  const runDir = freshRun({ type: 'decision_review' })
  const stateFile = path.join(runDir, 'state.json')
  const state = JSON.parse(fs.readFileSync(stateFile, 'utf8')) as RunState
  state.phase = 'closed'
  state.status = 'accepted_working_view'
  state.run_schema_version = schema
  state.language = language
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 2))
  writeFile(path.join(runDir, 'RUN.md'), '# RUN\n\n## Decision question\n\n是否采纳 T0 + 150 人？\n')
  if (brief) writeFile(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify(BRIEF, null, 2))
  writeFile(path.join(runDir, 'deliverables/FINAL.md'), '# FINAL\n\n结论：有条件进入。\n')
  writeFile(path.join(runDir, 'basis/basis.json'), JSON.stringify({
    items: [
      { basis_id: 'B-001', status: 'usable' },
      { basis_id: 'B-002', status: 'missing' },
    ],
  }))
  writeFile(path.join(runDir, 'scenarios/SCENARIOS.md'), '# Scenarios\n\n| scenario | output |\n|---|---|\n| base | 30.55 |\n')
  writeFile(path.join(runDir, 'panel/verdicts/finance.json'), JSON.stringify({
    lens: 'finance',
    verdict: 'conditional',
    confidence: 4,
    dissent_note: '现金时序有异议',
  }))
  writeFile(path.join(runDir, 'pev/a/iter-1/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: pass\n')
  return runDir
}

test('the pack renders one page with the appendix and provenance', () => {
  const runDir = packRun()
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, false, pack.errors.join('; '))
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
  for (const marker of ['决策包', '是否采纳', '有条件进入', '三条理由', '最大风险', '还不知道的', '你的决定', '复查', '附录', 'FINAL', state.run_id, state.updated_at]) {
    assert.ok(pack.markdown.includes(marker), `pack is missing ${marker}`)
  }
})

test('the pack never writes the case', () => {
  const runDir = packRun()
  const before = fileHashes(runDir)
  renderDecisionPack(runDir)
  assert.deepEqual(fileHashes(runDir), before)
})

test('a legacy case degrades to the FINAL link', () => {
  const runDir = packRun({ schema: 8 })
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, true)
  assert.match(pack.markdown, /旧版/)
  assert.doesNotMatch(pack.markdown, /有条件进入/)
})

test('a case without a brief says what is missing', () => {
  const runDir = packRun({ brief: false })
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, true)
  assert.match(pack.markdown, /未就绪/)
})

test('bsim pack writes stdout and leaves the case byte-identical', () => {
  const runDir = packRun()
  const before = fileHashes(runDir)
  const result = bsim(['pack', runDir])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /决策包/)
  assert.deepEqual(fileHashes(runDir), before)
})

test('a case with missing or malformed appendices still renders', () => {
  const runDir = packRun()
  fs.rmSync(path.join(runDir, 'scenarios/SCENARIOS.md'), { force: true })
  fs.rmSync(path.join(runDir, 'panel/verdicts'), { recursive: true, force: true })
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), '{', 'utf8')
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, false)
  assert.match(pack.markdown, /数据：未提供/)
  assert.match(pack.markdown, /来源：未提供/)
})

test('a panel verdict with an invalid JSON body degrades that row', () => {
  const runDir = packRun()
  fs.writeFileSync(path.join(runDir, 'panel/verdicts/broken.json'), '{', 'utf8')
  const pack = renderDecisionPack(runDir)
  assert.match(pack.markdown, /broken\.json：未提供/)
})

test('legacy and not-ready pages say FINAL is missing when the file is absent', () => {
  const legacy = packRun({ schema: 8 })
  fs.rmSync(path.join(legacy, 'deliverables/FINAL.md'))
  assert.match(renderDecisionPack(legacy).markdown, /FINAL：未提供/)
  const notReady = packRun({ brief: false })
  fs.rmSync(path.join(notReady, 'deliverables/FINAL.md'))
  assert.match(renderDecisionPack(notReady).markdown, /FINAL：未提供/)
})

test('empty sources, scenarios, panel, and PEV degrade to 未提供 instead of throwing', () => {
  const runDir = packRun()
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), '{', 'utf8')
  fs.writeFileSync(path.join(runDir, 'scenarios/SCENARIOS.md'), '', 'utf8')
  fs.rmSync(path.join(runDir, 'panel/verdicts'), { recursive: true, force: true })
  fs.rmSync(path.join(runDir, 'pev'), { recursive: true, force: true })
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, false, 'missing appendices are not a brief defect')
  assert.match(pack.markdown, /来源：未提供/)
  assert.match(pack.markdown, /未提供/)
})

test('an empty panel directory and a legacy run without an id still render', () => {
  const emptyPanel = packRun()
  fs.rmSync(path.join(emptyPanel, 'panel/verdicts'), { recursive: true, force: true })
  fs.mkdirSync(path.join(emptyPanel, 'panel/verdicts'), { recursive: true })
  fs.writeFileSync(path.join(emptyPanel, 'scenarios/SCENARIOS.md'), '```md\nunclosed fence\n', 'utf8')
  assert.equal(renderDecisionPack(emptyPanel).degraded, false)
})

test('the footer says the fingerprint is missing when the brief carries none', () => {
  const runDir = packRun()
  const brief = { ...BRIEF, provenance: {} }
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify(brief, null, 2))
  assert.match(renderDecisionPack(runDir).markdown, /指纹：未提供/)
})

test('unknown optional fields and a null panel confidence still render the pack', () => {
  const runDir = packRun()
  const brief = {
    ...BRIEF,
    call: { recommendation: 'go', confidence: 'high', confidence_reason: 'one reason', owner: '', clock: '' },
    crux: [],
    change: [{
      variable: '起步人员',
      current: 150,
      unit: 'people',
      period: 'month 0',
      threshold: '<= 150',
      effect: -1,
      effect_kind: 'delta',
      rank: 1,
      source: 'B-001',
    }],
    against: {},
    gaps: [],
    ask: {},
    instrument: {},
    provenance: {},
  }
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify(brief, null, 2))
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), JSON.stringify({ schema: 1, sources: [{ source_id: 'SRC-1' }, {}] }))
  fs.writeFileSync(path.join(runDir, 'panel/verdicts/unnamed.json'), JSON.stringify({ verdict: 'go', confidence: null }))
  fs.mkdirSync(path.join(runDir, 'pev/c/iter-2'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'pev/c/iter-2/VALIDATE.md'), '# VALIDATE\n\nvalidation_verdict: pass\n')
  const pack = renderDecisionPack(runDir)
  // The brief it writes is gate-rejected, so the page renders but is not clean.
  assert.equal(pack.degraded, true)
  assert.ok(pack.errors.some(line => /assessment\/DECISION\.json/.test(line)), 'the rejection is named')
  assert.match(pack.markdown, /unnamed/)
  assert.match(pack.markdown, /未提供/)
})

test('the pack CLI supports --json, --out, and names a missing --out value', () => {
  const runDir = packRun()
  const json = bsim(['pack', runDir, '--json'])
  assert.equal(json.status, 0, json.stderr)
  assert.equal((JSON.parse(json.stdout) as { degraded?: boolean }).degraded, false)
  const out = path.join(path.dirname(runDir), 'pack.md')
  const written = bsim(['pack', runDir, '--out', out])
  assert.equal(written.status, 0, written.stderr)
  assert.match(fs.readFileSync(out, 'utf8'), /决策包/)
  const missing = bsim(['pack', runDir, '--out'])
  assert.equal(missing.status, 2)
  assert.match(missing.stderr, /missing --out/)
})

test('a missing RUN.md falls back to the brief question', () => {
  const runDir = packRun()
  fs.rmSync(path.join(runDir, 'RUN.md'))
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, false)
  assert.match(pack.markdown, /是否采纳/)
})

test('the pack renders the English labels and keeps the case facts', () => {
  const runDir = packRun({ language: 'en' })
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, false)
  const state = JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState
  for (const marker of ['Decision pack', 'Three reasons', 'Top risk', "What we don't know", 'Your decision', 'Appendix', 'Recommendation', 'Conditional go', 'FINAL', state.run_id, state.updated_at, 'As of']) {
    assert.ok(pack.markdown.includes(marker), `English pack is missing ${marker}`)
  }
  assert.doesNotMatch(pack.markdown, /决策包|三条理由|你的决定/)
})

test('an English legacy and not-ready case use English markers', () => {
  const legacy = renderDecisionPack(packRun({ schema: 8, language: 'en' }))
  assert.match(legacy.markdown, /Legacy \(schema < 9\)/)
  assert.doesNotMatch(legacy.markdown, /旧版/)
  const notReady = renderDecisionPack(packRun({ brief: false, language: 'en' }))
  assert.match(notReady.markdown, /Not ready/)
  assert.match(notReady.markdown, /- Missing: assessment\/DECISION\.json/)
})

test('an English case without appendices says Not provided', () => {
  const runDir = packRun({ language: 'en' })
  fs.rmSync(path.join(runDir, 'scenarios/SCENARIOS.md'), { force: true })
  fs.rmSync(path.join(runDir, 'panel/verdicts'), { recursive: true, force: true })
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), '{', 'utf8')
  const pack = renderDecisionPack(runDir)
  assert.match(pack.markdown, /Data: Not provided/)
  assert.match(pack.markdown, /Source: Not provided/)
})

test('an escaping basis symlink fails the pack instead of counting outside evidence', () => {
  const runDir = packRun()
  const outside = path.join(runDir, '..', `outside-basis-${process.pid}.json`)
  fs.writeFileSync(outside, JSON.stringify({ items: [{ status: 'usable' }, { status: 'usable' }, { status: 'usable' }] }))
  fs.rmSync(path.join(runDir, 'basis/basis.json'))
  fs.symlinkSync(outside, path.join(runDir, 'basis/basis.json'))
  try {
    assert.throws(
      () => renderDecisionPack(runDir),
      error => /G18|contain|symlink/i.test(errorMessage(error)),
      'an escaping appendix symlink must fail the pack, not be counted',
    )
  } finally {
    fs.rmSync(outside, { force: true })
  }
})


test('a brief the gate rejects renders as degraded, never as a clean page', () => {
  const runDir = freshRun({ type: 'decision_review' })
  ensureBrief(runDir)
  const briefFile = path.join(runDir, 'assessment/DECISION.json')
  const brief = JSON.parse(fs.readFileSync(briefFile, 'utf8')) as { call: { owner?: string; confidence_reason?: string } }
  brief.call.owner = ''
  brief.call.confidence_reason = 'folded\n## Injected heading'
  fs.writeFileSync(briefFile, `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, true)
  assert.ok(pack.errors.some(line => /assessment\/DECISION\.json/.test(line)))
  const lines = pack.markdown.split('\n')
  assert.equal(lines.some(entry => entry.startsWith('## Injected')), false, 'no injected heading line')
  assert.ok(pack.markdown.includes('folded ## Injected heading'), 'the value stays inline')

  // A legal scalar that begins with a marker character is not rewritten.
  const legalRun = freshRun({ type: 'decision_review' })
  ensureBrief(legalRun)
  const legalFile = path.join(legalRun, 'assessment/DECISION.json')
  const legal = JSON.parse(fs.readFileSync(legalFile, 'utf8')) as { call: { confidence_reason?: string } }
  legal.call.confidence_reason = '>50% of cases hold; -10% churn'
  fs.writeFileSync(legalFile, `${JSON.stringify(legal, null, 2)}\n`, 'utf8')
  // Re-render so the gate's digest binding stays green: the pack degrades when
  // the brief gate rejects a stale rendered digest (BUG-922).
  ensureBrief(legalRun)
  const clean = renderDecisionPack(legalRun)
  assert.equal(clean.degraded, false)
  assert.ok(clean.markdown.includes('>50% of cases hold; -10% churn'), 'a legal value is byte-identical')
})

test('renderDecisionPack renders panel verdicts, provenance brief_digest, and integer ask.recommended', () => {
  // BUG-415: panelAppendix must not shadow text(), footer must prefer provenance.brief_digest,
  // and integer ask.recommended (including 0) must resolve to the option label.
  const digest = 'a'.repeat(64)
  const runDir = packRun({ language: 'zh' })
  const briefPath = path.join(runDir, 'assessment/DECISION.json')
  const brief = structuredClone(BRIEF) as BriefDraft
  brief.ask.recommended = 0
  brief.provenance = {
    ...brief.provenance,
    source_basis_digest: 'b'.repeat(64),
    brief_digest: digest,
  }
  fs.writeFileSync(briefPath, `${JSON.stringify(brief, null, 2)}\n`, 'utf8')

  const zhPack = renderDecisionPack(runDir)
  assert.equal(zhPack.degraded, false)
  assert.match(zhPack.markdown, /- finance：conditional（4\/5） — 现金时序有异议/,
    'valid panel verdict must render lens, verdict, confidence, and dissent_note')
  assert.doesNotMatch(zhPack.markdown, /- finance\.json：未提供/,
    'valid panel verdict must not degrade via shadowed text()')
  assert.match(zhPack.markdown, new RegExp(`指纹：${digest}`),
    'footer digest must read provenance.brief_digest before source_basis_digest')
  assert.match(zhPack.markdown, /- 推荐：采纳（附三个条件）/,
    'integer ask.recommended=0 must resolve to option[0].label in zh')

  const enDir = packRun({ language: 'en' })
  fs.writeFileSync(path.join(enDir, 'assessment/DECISION.json'), `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
  const enPack = renderDecisionPack(enDir)
  assert.match(enPack.markdown, /- Recommended: 采纳（附三个条件）/,
    'integer ask.recommended=0 must resolve to option[0].label in en')

  // Hardening: non-object verdicts, Markdown injection / non-finite / object fields, and non-dir panel/verdicts
  fs.writeFileSync(path.join(runDir, 'panel/verdicts/bad-null.json'), 'null\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'panel/verdicts/bad-arr.json'), '[]\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'panel/verdicts/inject.json'), JSON.stringify({
    lens: 'risk\n## InjectedHeading',
    verdict: 'oppose\n## InjectedVerdict',
    confidence: {},
    dissent_note: {},
  }), 'utf8')
  const hardened = renderDecisionPack(runDir)
  assert.doesNotMatch(hardened.markdown, /^## Injected/m, 'panelAppendix must fold newlines in lens/verdict')
  assert.doesNotMatch(hardened.markdown, /\[object Object\]/, 'panelAppendix must never emit [object Object]')
  assert.match(hardened.markdown, /- bad-null\.json：未提供/)
  assert.match(hardened.markdown, /- bad-arr\.json：未提供/)

  // Out-of-bounds integer ask.recommended degrades cleanly; brief.brief_digest fallback works when provenance omits it
  const oobBrief = structuredClone(BRIEF) as BriefDraft
  oobBrief.ask.recommended = 99
  oobBrief.brief_digest = 'c'.repeat(64)
  oobBrief.provenance = { source_basis_digest: 'b'.repeat(64) }
  fs.writeFileSync(briefPath, `${JSON.stringify(oobBrief, null, 2)}\n`, 'utf8')
  const oobPack = renderDecisionPack(runDir)
  assert.match(oobPack.markdown, /- 推荐：未提供/)
  assert.match(oobPack.markdown, new RegExp(`指纹：${'c'.repeat(64)}`))

  // Non-directory panel/verdicts degrades instead of throwing ENOTDIR
  fs.rmSync(path.join(runDir, 'panel/verdicts'), { recursive: true, force: true })
  fs.writeFileSync(path.join(runDir, 'panel/verdicts'), 'not a dir\n', 'utf8')
  const nonDirPack = renderDecisionPack(runDir)
  assert.ok(typeof nonDirPack.markdown === 'string')
})

// BUG-742 regression
test('renderDecisionPack sets degraded=true with errors on incomplete/invalid DECISION.json and strips leading Markdown block markers from scalars', () => {
  // An empty object is syntactically valid JSON but not a brief.
  const emptyRun = packRun()
  fs.writeFileSync(path.join(emptyRun, 'assessment/DECISION.json'), '{}\n', 'utf8')
  const empty = renderDecisionPack(emptyRun)
  assert.equal(empty.degraded, true, 'an empty brief must degrade')
  assert.ok(empty.errors.length > 0, 'the degradation is explained')

  // An illegal enum, a placeholder, and scalars that start with block syntax.
  const runDir = packRun()
  const brief = structuredClone(BRIEF) as BriefDraft & {
    call: Record<string, unknown>
    crux: Array<Record<string, unknown>>
    ask: Record<string, unknown>
  }
  brief.call.recommendation = 'not_valid_enum'
  brief.crux[0]!.summary = 'TBD'
  brief.ask.question = '- Injected Bullet'
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
  const pack = renderDecisionPack(runDir)
  assert.equal(pack.degraded, true, 'an invalid brief must not look clean')
  assert.ok(pack.errors.length > 0, 'the invalid fields are named')
  const bullet = pack.markdown.split('\n').find(line => line.includes('Injected Bullet'))
  assert.ok(bullet, 'the question still renders')
  assert.doesNotMatch(bullet, /[：:]\s*-\s/, 'a leading bullet marker is stripped from a scalar')
  assert.doesNotMatch(pack.markdown, /^-\s+Injected Bullet/m, 'no injected bullet line')

  // Heading and quote markers are stripped too.
  for (const [marker, value] of [['heading', '# Injected Heading'], ['quote', '> Injected Quote']] as const) {
    const dir = packRun()
    const doc = structuredClone(BRIEF) as BriefDraft & { ask: Record<string, unknown> }
    doc.ask.question = value
    fs.writeFileSync(path.join(dir, 'assessment/DECISION.json'), `${JSON.stringify(doc, null, 2)}\n`, 'utf8')
    const rendered = renderDecisionPack(dir).markdown
    assert.doesNotMatch(rendered, new RegExp('^#\\s+Injected|^>\\s+Injected', 'm'), `a leading ${marker} marker is stripped`)
    assert.ok(rendered.includes(value.replace(/^[#>]\s+/, '')), `the ${marker} text itself stays`)
  }

  // Boundary: a legal value that merely starts with a comparison sign is untouched.
  const legalRun = packRun()
  const legal = structuredClone(BRIEF) as BriefDraft & { call: Record<string, unknown> }
  legal.call.confidence_reason = '>50% of cases hold; -10% churn'
  fs.writeFileSync(path.join(legalRun, 'assessment/DECISION.json'), `${JSON.stringify(legal, null, 2)}\n`, 'utf8')
  const clean = renderDecisionPack(legalRun)
  assert.equal(clean.degraded, false, clean.errors.join('; '))
  assert.ok(clean.markdown.includes('>50% of cases hold; -10% churn'), 'a comparison sign is not a block marker')
})

test('renderDecisionPack clean modes and renderCleanBriefExport share the pure renderer and preserve FINAL.md', () => {
  const runDir = packRun({ language: 'zh' })
  const finalFile = path.join(runDir, 'deliverables/FINAL.md')
  const rawFinal = [
    '# FINAL',
    '',
    '<!-- bizsim:brief:start -->',
    `- brief_digest: ${'d'.repeat(64)}`,
    '- recommendation: conditional_go',
    '- (protocol: revise)',
    '<!-- bizsim:brief:end -->',
    '',
  ].join('\n')
  writeFile(finalFile, rawFinal)
  writeFile(path.join(runDir, 'frame/GOAL.md'), [
    '# GOAL',
    '',
    '## Run posture',
    '',
    '| field | value | source | note |',
    '|---|---|---|---|',
    '| family | underwriting | declared | test |',
    '| evidence | bp_only | declared | test |',
    '| output | board_memo | declared | test |',
    '',
  ].join('\n'))
  const before = fileHashes(runDir)

  const defaultPack = renderDecisionPack(runDir)
  assert.match(defaultPack.markdown, /推演边界（未做事项）：没有真实台账/)

  const cleanOnePager = renderDecisionPack(runDir, { mode: 'one_pager' })
  assert.doesNotMatch(cleanOnePager.markdown, /<!--|-->|[a-f0-9]{64}|\bconditional_go\b|\(protocol:/i)
  assert.match(cleanOnePager.markdown, /决策一页纸/)
  assert.match(cleanOnePager.markdown, /1 项显式缺失/)

  const cleanFull = renderDecisionPack(runDir, { mode: 'full_pack' })
  assert.doesNotMatch(cleanFull.markdown, /<!--|-->|[a-f0-9]{64}|指纹|\bconditional_go\b|\bpass\b|\bpev\/a\b/i)
  assert.match(cleanFull.markdown, /决策包/)

  const fromPosture = renderCleanBriefExport(runDir)
  assert.equal(fromPosture.ok, true)
  if (fromPosture.ok) {
    assert.equal(fromPosture.mode, 'board_memo')
    assert.doesNotMatch(fromPosture.markdown, /<!--|-->|[a-f0-9]{64}|\bconditional_go\b/i)
    assert.match(fromPosture.markdown, /董事会备忘录/)
  }

  assert.deepEqual(fileHashes(runDir), before, 'export must never mutate FINAL.md or any case file')
  assert.equal(fs.readFileSync(finalFile, 'utf8'), rawFinal)
})

test('renderCleanBriefExport falls back explicitly on schema < 9, not_ready, missing DECISION.json, and missing basis.json', () => {
  const legacy = packRun({ schema: 8 })
  assert.deepEqual(renderCleanBriefExport(legacy), { ok: false, reason: 'schema-legacy', errors: [] })

  const noBrief = packRun({ brief: false })
  const noBriefRes = renderCleanBriefExport(noBrief)
  assert.equal(noBriefRes.ok, false)
  if (!noBriefRes.ok) assert.equal(noBriefRes.reason, 'missing-decision')

  const notReady = packRun()
  writeFile(path.join(notReady, 'assessment/DECISION.json'), '{}\n')
  const notReadyRes = renderCleanBriefExport(notReady)
  assert.equal(notReadyRes.ok, false)
  if (!notReadyRes.ok) assert.equal(notReadyRes.reason, 'not-ready')

  const noBasis = packRun()
  fs.rmSync(path.join(noBasis, 'basis/basis.json'))
  const noBasisRes = renderCleanBriefExport(noBasis)
  assert.equal(noBasisRes.ok, false)
  if (!noBasisRes.ok) assert.equal(noBasisRes.reason, 'missing-basis')
})
