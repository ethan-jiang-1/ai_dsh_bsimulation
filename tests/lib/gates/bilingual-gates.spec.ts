import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { isPlaceholderText } from '../../../packages/bizsim-pack/src/lib/document.ts'
import { validateBrief } from '../../../packages/bizsim-pack/src/lib/brief.ts'
import { appendDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { mutateState, readState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { defaultBasisRow, defaultDecisionRow, freshRun, syncEvidenceHeaders, writeAssessment, writeBasis, writeCandidate, writeFinal, writeFrame, writePevLane, writeScenarios } from '../../helpers/run.ts'
import { sampleBrief } from '../../helpers/brief.ts'
import { writeFile } from '../../helpers/paths.ts'

interface SourcesJson {
  sources: Array<{
    source_id: string
    kind?: string
    locator?: string
    owner?: string
    sha256?: string
    readiness?: string
    sensitivity?: string
    note?: string
    [key: string]: unknown
  }>
}

interface BasisJson {
  items: Array<{ source_ref?: string; [key: string]: unknown }>
}

function makePanelRun(verdicts: (string | undefined)[][] | string[][], { language = 'zh', fullwidthBrief = false }: { language?: string; fullwidthBrief?: boolean } = {}) {
  const runDir = freshRun({ type: 'stress_test', language } as { type?: string })
  const runId = readState(runDir).run_id
  writeBasis(runDir)
  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
  writeFile(path.join(runDir, 'panel/RUBRIC.md'), '# Rubric\n\n## Scale\n\n1-5\n\n## Axes\n\n- market fit\n')
  const sep = fullwidthBrief ? '：' : ': '
  writeFile(
    path.join(runDir, 'panel/brief.md'),
    `# Panel brief\n\n- Run${sep}${runId}\n- 问题${sep}是否推进？\n- Basis${sep}B-001 现金储备\n- Scenarios${sep}base vs downside\n`,
  )
  for (const [lens, verdict] of verdicts) {
    writeFile(
      path.join(runDir, `panel/verdicts/${lens}.json`),
      JSON.stringify({
        lens,
        verdict,
        confidence: 4,
        top_strengths: [`${lens} strength`],
        top_risks: [`${lens} risk`],
        must_answer: [`${lens} question`],
        kill_criteria: [],
        basis_refs: ['B-001'],
      }),
    )
  }
  return runDir
}

function writePanelMd(runDir: string, { consensus, dissent = 'none', conditions = '6个月后复核回款', unanswered = '首年备件库存上限' }: { consensus: string; dissent?: string; conditions?: string; unanswered?: string }) {
  writeFile(
    path.join(runDir, 'panel/PANEL.md'),
    [
      '# PANEL',
      '',
      '## Consensus',
      consensus,
      '',
      '## Dissent',
      dissent,
      '',
      '## Conditions',
      conditions,
      '',
      '## Unanswered',
      unanswered,
      '',
    ].join('\n'),
  )
}

test('panel unanimous verdict passes symmetrically in English and Chinese while rejecting contradictory consensus', () => {
  // BUG-341: all-conditional, all-support, all-oppose in zh and en must pass symmetrically
  const unanimousCases: Array<[string, string, string, string]> = [
    [
      'conditional',
      'All three seats are conditional pending churn evidence.',
      '三席一致：有条件支持，须在流失率证据落定后再放款。',
      '三席一致反对，立即否决本项目。',
    ],
    [
      'support',
      'All three seats support the expansion plan.',
      '三席一致支持推进当前扩张方案。',
      '三席一致反对推进当前方案。',
    ],
    [
      'oppose',
      'All three seats oppose moving forward.',
      '三席一致反对当前方案，建议否决。',
      '三席一致支持并立即通过。',
    ],
  ]
  for (const [verdict, enText, zhText, wrongZh] of unanimousCases) {
    const runEn = makePanelRun([['finance', verdict], ['ops', verdict], ['market', verdict]], { language: 'en' })
    writePanelMd(runEn, { consensus: enText })
    const enRes = runGate(runEn, 'panel')
    assert.equal(enRes.ok, true, `en unanimous ${verdict} must pass: ${enRes.errors.join('; ')}`)

    const runZh = makePanelRun([['finance', verdict], ['ops', verdict], ['market', verdict]], { language: 'zh' })
    writePanelMd(runZh, { consensus: zhText })
    const zhRes = runGate(runZh, 'panel')
    assert.equal(zhRes.ok, true, `zh unanimous ${verdict} must pass: ${zhRes.errors.join('; ')}`)

    writePanelMd(runZh, { consensus: wrongZh })
    const badRes = runGate(runZh, 'panel')
    assert.equal(badRes.ok, false, `contradictory zh consensus for unanimous ${verdict} must fail`)
  }

  // Negated-opposite prose stays valid while self-contradictory statements fail
  const suppRun = makePanelRun([['finance', 'support'], ['ops', 'support'], ['market', 'support']], { language: 'zh' })
  writePanelMd(suppRun, { consensus: '三席支持推进，无人反对。' })
  assert.equal(runGate(suppRun, 'panel').ok, true, 'zh support with 无人反对 must pass')
  writePanelMd(suppRun, { consensus: 'All three seats support and do not oppose the plan.' })
  assert.equal(runGate(suppRun, 'panel').ok, true, 'en support with "do not oppose" must pass')

  const oppRun = makePanelRun([['finance', 'oppose'], ['ops', 'oppose'], ['market', 'oppose']], { language: 'en' })
  writePanelMd(oppRun, { consensus: 'All three seats oppose moving forward and do not support the plan.' })
  assert.equal(runGate(oppRun, 'panel').ok, true, 'en oppose with "do not support" must pass')
  writePanelMd(oppRun, { consensus: '三席反对但支持推进。' })
  assert.equal(runGate(oppRun, 'panel').ok, false, 'contradictory zh oppose+support must fail')
})

test('placeholder detection catches Chinese 待定 and punctuated TBD across frame, posture, panel, and final', () => {
  // BUG-342: frame/GOAL.md sections & tables & posture
  const frameDir = freshRun({ type: 'quick_review', language: 'zh' } as { type?: string })
  writeFrame(frameDir)
  appendDecision(frameDir, { type: 'frame_run', option: 'confirm', owner: 'operator' })
  const cleanGoal = fs.readFileSync(path.join(frameDir, 'frame/GOAL.md'), 'utf8')
  assert.equal(runGate(frameDir, 'frame').ok, true, 'baseline clean frame must pass')

  for (const token of ['TBD', 'TBD.', '待定', '待定。', '待补充']) {
    const mutated = cleanGoal.replace(/## Objective\n\n[^\n]+/, `## Objective\n\n${token}`)
    fs.writeFileSync(path.join(frameDir, 'frame/GOAL.md'), mutated, 'utf8')
    const res = runGate(frameDir, 'frame')
    assert.equal(res.ok, false, `frame ## Objective="${token}" must fail`)
    assert.match(res.errors.join('; '), /Objective is empty or a placeholder/)
  }

  // Run posture derived note with Chinese placeholder must fail
  const postureMutated = cleanGoal.replace(
    /\| output \|[^\n]+/,
    '| output | brief | derived | 待定。 |',
  )
  fs.writeFileSync(path.join(frameDir, 'frame/GOAL.md'), postureMutated, 'utf8')
  const postureRes = runGate(frameDir, 'frame')
  assert.equal(postureRes.ok, false, 'Run posture derived note="待定。" must fail')

  // Panel report with Chinese placeholder, punctuated TBD, or multi-line placeholders
  const panelDir = makePanelRun([['finance', 'support'], ['ops', 'support'], ['market', 'support']])
  for (const token of ['待定', 'TBD.', 'TBD\n待定']) {
    writePanelMd(panelDir, { consensus: '三席一致支持。', conditions: token })
    const panelRes = runGate(panelDir, 'panel')
    assert.equal(panelRes.ok, false, `PANEL.md conditions="${token}" must fail`)
  }

  // FINAL.md Open gaps with 待定 / TBD. must fail symmetrically with TBD
  const finalDir = freshRun({ type: 'quick_review', language: 'zh' } as { type?: string })
  writeBasis(finalDir)
  writeScenarios(finalDir)
  writeAssessment(finalDir)
  mutateState(finalDir, (s) => { s.phase = 'reviewed' })
  appendDecision(finalDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  writeFinal(finalDir)
  const cleanFinal = fs.readFileSync(path.join(finalDir, 'deliverables/FINAL.md'), 'utf8')
  assert.equal(runGate(finalDir, 'final').ok, true, 'baseline clean FINAL must pass')

  for (const token of ['TBD', 'TBD.', '待定', '待定。', '- 待定']) {
    const badFinal = cleanFinal.replace(/## Open gaps\n\n[\s\S]*$/, `## Open gaps\n\n${token}\n`)
    fs.writeFileSync(path.join(finalDir, 'deliverables/FINAL.md'), badFinal, 'utf8')
    const res = runGate(finalDir, 'final')
    assert.equal(res.ok, false, `FINAL ## Open gaps="${token}" must fail final gate`)
    const briefRes = runGate(finalDir, 'brief')
    assert.match(briefRes.errors.join('; '), /FINAL section "Open gaps" is only a placeholder/,
      `FINAL ## Open gaps="${token}" must also fail brief gate`)
  }
})

test('brief and plan gates accept concrete English prose containing pending or as needed and bilingual unknown owner/route', () => {
  // BUG-417 #1: brief-core concrete English prose starting with Pending... must pass, bare pending must fail
  const runDir = freshRun({ type: 'decision_review', language: 'en' } as { type?: string })
  const brief = sampleBrief(runDir)
  brief.gaps[0]!.gap = 'Pending Q3 external audit sign-off on channel rebates'
  assert.deepEqual(validateBrief(brief, { runType: 'decision_review' }).errors, [],
    'concrete English sentence starting with Pending must pass brief validation')

  const bareBrief = structuredClone(brief)
  bareBrief.gaps[0]!.gap = 'pending.'
  assert.match(validateBrief(bareBrief, { runType: 'decision_review' }).errors.join('; '), /placeholder/,
    'bare pending. must still fail brief validation')

  const zhBareBrief = structuredClone(brief)
  zhBareBrief.gaps[0]!.gap = '待定'
  assert.match(validateBrief(zhBareBrief, { runType: 'decision_review' }).errors.join('; '), /placeholder/,
    'bare Chinese 待定 must fail brief validation')

  // BUG-417 #2 & #3: plan gate concrete English prose + bilingual unknown owner/route
  const planRun = freshRun({ type: 'decision_review', language: 'en' } as { type?: string })
  writeCandidate(planRun, 'C1')
  mutateState(planRun, (s) => { s.phase = 'candidates'; s.active_candidate = 'C1' })
  const planFile = path.join(planRun, 'candidates/C1/PLAN.md')
  const basePlan = fs.readFileSync(planFile, 'utf8')

  const concretePlan = basePlan
    .replace('| sales | close 12 seats | founder |', '| sales | Close pending enterprise renewals worth 500k EUR by Day 30 | founder |')
    .replace('| gross margin | guardrail | 0.4 | stop below 0.35 |', '| gross margin | guardrail | 0.4 | Scale warehouse temp staff as needed during Q4 holiday surge |')
  fs.writeFileSync(planFile, concretePlan, 'utf8')
  const concreteRes = runGate(planRun, 'plan')
  assert.equal(concreteRes.ok, true, `concrete English prose in PLAN.md must pass: ${concreteRes.errors.join('; ')}`)

  // Bare placeholders must still fail
  for (const bare of ['pending', 'as needed', 'TBD.', '待定']) {
    fs.writeFileSync(planFile, basePlan.replace('| sales | close 12 seats | founder |', `| sales | ${bare} | founder |`), 'utf8')
    assert.equal(runGate(planRun, 'plan').ok, false, `bare placeholder "${bare}" in PLAN.md must fail`)
  }

  // Bilingual unknown + full-width colon owner/route + parenthetical 未知（待查）
  for (const bareUnknown of ['未知', '未知（待查）']) {
    fs.writeFileSync(planFile, basePlan.replace('| gross margin | guardrail | 0.4 | stop below 0.35 |', `| gross margin | guardrail | 0.4 | ${bareUnknown} |`), 'utf8')
    assert.equal(runGate(planRun, 'plan').ok, false, `bare Chinese ${bareUnknown} without owner/route must fail`)
  }

  fs.writeFileSync(
    planFile,
    basePlan.replace('| gross margin | guardrail | 0.4 | stop below 0.35 |', '| gross margin | guardrail | 0.4 | unknown — owner：财务总监；route：尽调访谈 |'),
    'utf8',
  )
  assert.equal(runGate(planRun, 'plan').ok, true, 'unknown with full-width colon owner：/route： must pass')

  fs.writeFileSync(
    planFile,
    basePlan.replace('| gross margin | guardrail | 0.4 | stop below 0.35 |', '| gross margin | guardrail | 0.4 | 未知 — 负责人：财务总监；路径：尽调访谈 |'),
    'utf8',
  )
  assert.equal(runGate(planRun, 'plan').ok, true, 'Chinese 未知 with 负责人：/路径： must pass')
})

test('a placeholder in the Evidence map claim cell fails final and brief', () => {
  const runDir = freshRun({ type: 'quick_review', language: 'zh' } as { type?: string })
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  mutateState(runDir, (s) => { s.phase = 'reviewed' })
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  writeFinal(runDir)
  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  const cleanFinal = fs.readFileSync(finalPath, 'utf8')
  assert.equal(runGate(runDir, 'final').ok, true, 'baseline clean FINAL must pass')
  assert.equal(runGate(runDir, 'brief').ok, true, 'baseline clean brief must pass')

  for (const token of ['待定', '...', '<claim>', 'TBD.']) {
    fs.writeFileSync(finalPath, cleanFinal.replace('| summary | B-001 |', `| ${token} | B-001 |`), 'utf8')
    const finalRes = runGate(runDir, 'final')
    assert.equal(finalRes.ok, false, `Evidence map claim "${token}" must fail final`)
    assert.match(finalRes.errors.join('; '), /claim|placeholder/i, token)
    const briefRes = runGate(runDir, 'brief')
    assert.equal(briefRes.ok, false, `Evidence map claim "${token}" must fail brief`)
    assert.match(briefRes.errors.join('; '), /claim|placeholder/i, token)
  }

  // Boundary: a concrete claim still passes, and a multi-line placeholder body fails final.
  fs.writeFileSync(finalPath, cleanFinal.replace('| summary | B-001 |', '| seat pricing holds | B-001 |'), 'utf8')
  assert.equal(runGate(runDir, 'final').ok, true, runGate(runDir, 'final').errors.join('; '))
  fs.writeFileSync(finalPath, cleanFinal.replace(/## Open gaps\n\n[\s\S]*$/, '## Open gaps\n\n待定\n待定\n'), 'utf8')
  const multi = runGate(runDir, 'final')
  assert.equal(multi.ok, false, 'a multi-line placeholder Open gaps must fail final')
})

test('sources gate resolves SRC refs across CJK delimiters and backticks identically to basis gate', () => {
  // BUG-418: SRC-1、SRC-2, SRC-1，SRC-2, SRC-1；SRC-2, and `SRC-1` must pass both basis and sources gates
  const runDir = freshRun({ type: 'quick_review', language: 'zh' } as { type?: string })
  writeBasis(runDir)
  const sourcesJsonPath = path.join(runDir, 'basis/sources.json')
  const sourcesJson = JSON.parse(fs.readFileSync(sourcesJsonPath, 'utf8')) as SourcesJson
  sourcesJson.sources.push({
    source_id: 'SRC-2',
    kind: 'human_statement',
    locator: 'founder-call',
    owner: 'lead',
    sha256: 'not_available',
    readiness: 'evidence_ready',
    sensitivity: 'internal',
    note: 'confirmed',
  })
  fs.writeFileSync(sourcesJsonPath, `${JSON.stringify(sourcesJson, null, 2)}\n`, 'utf8')
  const baseMd = fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8').replace(
    /(\| SRC-1 \| bp \|[^\n]+\n)/,
    '$1| SRC-2 | human_statement | founder-call | lead | not_available | evidence_ready | internal | confirmed |\n',
  )
  const baseJson = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/basis.json'), 'utf8')) as BasisJson

  for (const ref of ['SRC-1, SRC-2', 'SRC-1、SRC-2', 'SRC-1，SRC-2', 'SRC-1；SRC-2', '`SRC-1`', '`SRC-1`、`SRC-2`']) {
    const md = baseMd.replace(/(\| B-001 \|[^|\n]+\| )SRC-1( \|)/, `$1${ref}$2`)
    const json = structuredClone(baseJson)
    json.items[0]!.source_ref = ref.replace(/`/g, '')
    fs.writeFileSync(path.join(runDir, 'basis/BASIS.md'), md, 'utf8')
    fs.writeFileSync(path.join(runDir, 'basis/basis.json'), `${JSON.stringify(json, null, 2)}\n`, 'utf8')
    const basisRes = runGate(runDir, 'basis')
    const sourcesRes = runGate(runDir, 'sources')
    assert.equal(basisRes.ok, true, `basis gate for "${ref}": ${basisRes.errors.join('; ')}`)
    assert.equal(sourcesRes.ok, true, `sources gate for "${ref}": ${sourcesRes.errors.join('; ')}`)
  }

  // Boundary: unknown SRC-* or malformed token separated by CJK delimiter must still fail sources gate
  for (const badRef of ['SRC-1、SRC-9', 'SRC-1、nope']) {
    const md = baseMd.replace(/(\| B-001 \|[^|\n]+\| )SRC-1( \|)/, `$1${badRef}$2`)
    const json = structuredClone(baseJson)
    json.items[0]!.source_ref = badRef
    fs.writeFileSync(path.join(runDir, 'basis/BASIS.md'), md, 'utf8')
    fs.writeFileSync(path.join(runDir, 'basis/basis.json'), `${JSON.stringify(json, null, 2)}\n`, 'utf8')
    assert.equal(runGate(runDir, 'sources').ok, false, `sources gate must reject "${badRef}"`)
  }
})

test('panel gate rejects English false unanimity, accepts Chinese support-conditional split, multi-line Consensus, and full-width colon in brief.md', () => {
  // BUG-419 #1: English false unanimity ("Unanimous approval — no split among panelists.") must fail on split verdicts,
  // while negated-unanimity split prose ("not unanimous", "no full consensus", "not all seats agree") must pass
  const split3 = makePanelRun([['finance', 'support'], ['ops', 'oppose'], ['market', 'conditional']], { language: 'en' })
  writePanelMd(split3, {
    consensus: 'Unanimous approval — no split among panelists.',
    dissent: 'Ops seat raised margin concerns.',
  })
  assert.equal(runGate(split3, 'panel').ok, false, 'English false unanimity with "no split" must fail when verdicts differ')

  for (const validSplit of [
    'Panel is split — not unanimous: finance supports, ops opposes.',
    'No full consensus; verdicts are mixed.',
    'Not all seats agree; panel is divided.',
  ]) {
    writePanelMd(split3, { consensus: validSplit, dissent: 'Ops seat raised margin concerns.' })
    assert.equal(runGate(split3, 'panel').ok, true, `valid negated-unanimity split "${validSplit}" must pass`)
  }

  // Unanimous compound "三席有条件支持推进。" must NOT pass as a split under differing verdicts
  writePanelMd(split3, { consensus: '三席有条件支持推进。', dissent: '运维席有异议。' })
  assert.equal(runGate(split3, 'panel').ok, false, 'unanimous "三席有条件支持推进。" must fail under split verdicts')

  // BUG-419 #2: Chinese support + conditional split must pass symmetrically with English
  const splitSC = makePanelRun([['finance', 'support'], ['ops', 'support'], ['market', 'conditional']], { language: 'zh' })
  writePanelMd(splitSC, {
    consensus: '两席支持，一席有条件支持。',
    dissent: '市场席要求补充续费率证据。',
  })
  const scRes = runGate(splitSC, 'panel')
  assert.equal(scRes.ok, true, `Chinese support+conditional split must pass: ${scRes.errors.join('; ')}`)

  // BUG-419 #3: multi-line ## Consensus (intro line + conclusion line) must not truncate at line 0
  writePanelMd(splitSC, {
    consensus: '以下为三席评审综合结论：\n三席存在分歧：两席支持，一席有条件支持。',
    dissent: '市场席要求补充续费率证据。',
  })
  const multiRes = runGate(splitSC, 'panel')
  assert.equal(multiRes.ok, true, `multi-line Consensus must pass: ${multiRes.errors.join('; ')}`)

  // BUG-419 #4: full-width colon in panel/brief.md
  const fwRun = makePanelRun([['finance', 'support'], ['ops', 'support'], ['market', 'support']], {
    language: 'zh',
    fullwidthBrief: true,
  })
  writePanelMd(fwRun, { consensus: '三席一致支持推进。' })
  const fwRes = runGate(fwRun, 'panel')
  assert.equal(fwRes.ok, true, `full-width colon in panel/brief.md must pass: ${fwRes.errors.join('; ')}`)
})

test('non-pass PEV DISPOSITION.md Next accepts equivalent Chinese repair, escalate, block, and human review phrasing', () => {
  // BUG-420: non-pass PEV DISPOSITION.md ## Next in Chinese should not trigger the Next-token error
  const runDir = freshRun({ type: 'stress_test', language: 'zh' } as { type?: string })
  writePevLane(runDir, 'pev/a', 1, 'fail')
  const dispPath = path.join(runDir, 'pev/a/iter-1/DISPOSITION.md')
  const baseDisp = fs.readFileSync(dispPath, 'utf8')

  const nextTokenError = (errors: string[]) => errors.some(e => /DISPOSITION\.md Next does not name/i.test(e))

  for (const nextLine of [
    'Repair the scenario formula and re-run validation in iter-2.',
    'Blocked pending finance sign-off.',
    'Escalated to human review after formula discrepancy.',
    '修复情景公式口径并在 iter-2 重新验证。',
    '升级给人工复核后再决定是否推进。',
    '阻塞当前流程，待关键数据补齐后重启。',
  ]) {
    fs.writeFileSync(dispPath, baseDisp.replace(/## Next\n\n[\s\S]*$/, `## Next\n\n${nextLine}\n`), 'utf8')
    const res = runGate(runDir, 'pev')
    assert.equal(nextTokenError(res.errors), false,
      `DISPOSITION.md Next "${nextLine}" must not fail Next-action check: ${res.errors.join('; ')}`)
  }

  // Vague non-action on a fail must still trigger the Next-action error
  fs.writeFileSync(dispPath, baseDisp.replace(/## Next\n\n[\s\S]*$/, '## Next\n\n继续下一步。\n'), 'utf8')
  const vagueRes = runGate(runDir, 'pev')
  assert.equal(nextTokenError(vagueRes.errors), true, 'vague non-action Next on a fail must still fail')
})

test('final gate validates CJK evidence filenames and ignores TBD/TODO inside fenced code blocks', () => {
  // BUG-424 #1: missing CJK filename in Evidence map must FAIL; existing CJK filename must PASS
  const runDir = freshRun({ type: 'quick_review', language: 'zh' } as { type?: string })
  writeBasis(runDir)
  writeScenarios(runDir)
  writeAssessment(runDir)
  mutateState(runDir, (s) => { s.phase = 'reviewed' })
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
  writeFinal(runDir)
  const finalPath = path.join(runDir, 'deliverables/FINAL.md')
  const cleanFinal = fs.readFileSync(finalPath, 'utf8')

  for (const missingCell of [
    'SRC-1, work/不存在.md',
    'SRC-1, work/missing.md.',
    'SRC-1，work/不存在.md。',
    'See work/missing.md!',
    'https://example.com/a.md，work/不存在.md',
  ]) {
    const mutated = cleanFinal.replace('| BP |', `| ${missingCell} |`)
    assert.notEqual(mutated, cleanFinal, 'fixture replacement must modify Evidence map')
    fs.writeFileSync(finalPath, mutated, 'utf8')
    const missRes = runGate(runDir, 'final')
    assert.equal(missRes.ok, false, `missing evidence in "${missingCell}" must fail final gate`)
  }

  writeFile(path.join(runDir, 'work/财务.json'), '{"ok":true}\n')
  for (const presentCell of ['SRC-1, work/财务.json', '见basis/BASIS.md']) {
    fs.writeFileSync(finalPath, cleanFinal.replace('| BP |', `| ${presentCell} |`), 'utf8')
    const okRes = runGate(runDir, 'final')
    assert.equal(okRes.ok, true, `existing evidence "${presentCell}" must pass: ${okRes.errors.join('; ')}`)
  }

  // BUG-424 #2: TBD/TODO inside a fenced code block must NOT fail final gate, while unfenced TBD must fail
  const fencedTbd = cleanFinal.replace(
    '## Red team\n\n',
    '## Red team\n\n```text\nExample template marker: TBD / TODO\n```\n\n',
  )
  fs.writeFileSync(finalPath, fencedTbd, 'utf8')
  const fenceRes = runGate(runDir, 'final')
  assert.equal(fenceRes.ok, true, `TBD/TODO inside fenced code block must not fail final gate: ${fenceRes.errors.join('; ')}`)

  const unfencedTbd = cleanFinal.replace('## Red team\n\n', '## Red team\n\nPending item: TBD\n\n')
  fs.writeFileSync(finalPath, unfencedTbd, 'utf8')
  const unfencedRes = runGate(runDir, 'final')
  assert.equal(unfencedRes.ok, false, 'unfenced TBD in FINAL must still fail')
})

test('metamorphic EN/EUR and ZH/CNY full runs behave identically across frame, basis, sources, assessment, panel, and final gates', () => {
  const variants = [
    {
      label: 'en-EUR',
      language: 'en',
      currency: 'EUR',
      basisUnit: 'EUR/seat/year',
      objective: 'Decide whether the European annual seat plan holds at 120 EUR.',
      claim: 'Annual seat pricing holds at 120 EUR.',
      consensus: 'All three seats agree on conditional approval.',
      conditions: 'Verify Q3 churn stays below 8 percent.',
      unanswered: 'Confirm annual enterprise support cap.',
      finalBody: 'The EUR expansion plan depends on maintaining 120 EUR seat pricing.',
    },
    {
      label: 'zh-CNY',
      language: 'zh',
      currency: 'CNY',
      basisUnit: 'CNY/seat/year',
      objective: '判断中国区年付席位 120 CNY 方案是否成立。',
      claim: '席位年费口径可维持在 120 CNY。',
      consensus: '三席一致有条件支持推进。',
      conditions: '第三季度核验客户流失率低于 8%。',
      unanswered: '确认企业大客户交付人天上限。',
      finalBody: '人民币扩张方案依赖维持 120 CNY 席位定价口径。',
    },
  ]

  const resultsByVariant = []
  for (const variant of variants) {
    const runDir = makePanelRun(
      [['finance', 'conditional'], ['ops', 'conditional'], ['market', 'conditional']],
      { language: variant.language },
    )
    writeFrame(runDir)
    const goalPath = path.join(runDir, 'frame/GOAL.md')
    fs.writeFileSync(
      goalPath,
      fs.readFileSync(goalPath, 'utf8').replace('Decide whether the plan holds.', variant.objective),
      'utf8',
    )
    appendDecision(runDir, { type: 'frame_run', option: 'confirm', owner: 'operator' })

    const basisRow = defaultBasisRow('B-001')
    basisRow[5] = variant.basisUnit
    writeBasis(runDir, [basisRow])

    writeScenarios(runDir)
    const scenariosPath = path.join(runDir, 'scenarios/SCENARIOS.md')
    fs.writeFileSync(
      scenariosPath,
      fs.readFileSync(scenariosPath, 'utf8').replace('| EUR |', `| ${variant.currency} |`),
      'utf8',
    )

    const decisionRow = defaultDecisionRow('D-001')
    decisionRow[1] = variant.claim
    writeAssessment(runDir, [decisionRow])

    writePanelMd(runDir, {
      consensus: variant.consensus,
      dissent: 'none',
      conditions: variant.conditions,
      unanswered: variant.unanswered,
    })

    mutateState(runDir, (s) => { s.phase = 'reviewed' })
    appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt', owner: 'operator' })
    writeFinal(runDir, { body: variant.finalBody })
    syncEvidenceHeaders(runDir)

    const gates = ['frame', 'basis', 'sources', 'assessment', 'panel', 'final']
    const passMatrix = Object.fromEntries(gates.map(gate => [gate, runGate(runDir, gate)]))
    for (const gate of gates) {
      assert.equal(passMatrix[gate]!.ok, true,
        `${variant.label} ${gate} gate must pass: ${passMatrix[gate]!.errors.join('; ')}`)
    }

    // Inject the same structural defect (placeholder in FINAL ## Red team) into both variants
    const finalPath = path.join(runDir, 'deliverables/FINAL.md')
    fs.writeFileSync(
      finalPath,
      fs.readFileSync(finalPath, 'utf8').replace('## Red team\n\n', '## Red team\n\nTBD\n\n'),
      'utf8',
    )
    const failFinal = runGate(runDir, 'final')
    assert.equal(failFinal.ok, false, `${variant.label} must flip final gate to fail when TBD is injected`)
    resultsByVariant.push({ label: variant.label, passAll: gates.every(g => passMatrix[g]!.ok), failFinal: failFinal.ok })
  }

  assert.deepEqual(
    resultsByVariant.map(({ passAll, failFinal }) => ({ passAll, failFinal })),
    [
      { passAll: true, failFinal: false },
      { passAll: true, failFinal: false },
    ],
  )
})

// BUG-979 regression
test('isPlaceholderText and brief gate reject zero-width padded placeholders', () => {
  assert.equal(isPlaceholderText('\u200BTBD\uFEFF'), true)
  assert.equal(isPlaceholderText('\u2060待定\u200D'), true)
  assert.equal(isPlaceholderText('Real grounded finding'), false)

  const runDir = freshRun({ type: 'quick_review' })
  writeFrame(runDir)
  writeBasis(runDir)
  mutateState(runDir, (s) => { s.phase = 'basis'; s.status = 'draft_by_agent'; s.basis_digest = null })
  const brief = sampleBrief(runDir)
  brief.call.confidence_reason = '\u200BTBD\uFEFF'
  assert.ok(validateBrief(brief, { runType: 'quick_review' }).errors.length > 0)
})
