import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as gateModule from '../../../packages/bizsim-pack/src/lib/check.ts'
import { GATES, phaseGates, runGate, runGates } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.ts'
import { attachSession } from '../../../packages/bizsim-pack/src/lib/trace.ts'
import { decisionReviewedViaCli, reviewedViaCli, withHome, workspaceOf, writeBasis, writePevLane, writeScenarios } from '../../helpers/run.ts'
import { at, BP } from '../../helpers/paths.ts'
import { mutateState, readState, type RunState } from '../../../packages/bizsim-pack/src/lib/state.ts'
import { briefBlock, ensureBrief, REGION_END, REGION_START } from '../../helpers/brief.ts'

interface SessionHeader {
  agentPreset: string
  cwd: string
  workingDirectory: string
  [key: string]: unknown
}

const bp = BP

test('the gate module exposes five curated names, not the check functions', () => {
  assert.deepEqual(Object.keys(gateModule).sort(), ['GATES', 'PHASE_LOG_GATES', 'phaseGates', 'runGate', 'runGates'])
})

test('phase gate matrix follows the run type', () => {
  assert.deepEqual(phaseGates('quick_review', 'framed'), ['frame'])
  assert.deepEqual(phaseGates('quick_review', 'simulated'), ['basis', 'sources', 'authorize'])
  assert.deepEqual(phaseGates('quick_review', 'reviewed'), ['authorize', 'structure', 'brief', 'assessment', 'scenario'])
  assert.deepEqual(phaseGates('stress_test', 'reviewed'), ['authorize', 'structure', 'brief', 'assessment', 'scenario', 'panel', 'pev'])
  assert.deepEqual(phaseGates('decision_review', 'reviewed'), ['authorize', 'structure', 'brief', 'assessment', 'scenario', 'panel', 'pev'])
  assert.deepEqual(phaseGates('quick_review', 'candidates'), ['review'])
  assert.deepEqual(phaseGates('stress_test', 'closed'), ['authorize', 'structure', 'brief', 'record', 'final', 'review', 'panel', 'pev'])
  assert.deepEqual(phaseGates('quick_review', 'validated'), ['structure', 'pev', 'plan'])
})

test('runGates evaluates a set and prefixes each failure with its gate', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gates-'))
  const runDir = path.join(root, 'run')
  initRun({ runDir, bpPath: bp, runType: 'quick_review' })
  const result = runGates(runDir, ['structure', 'final'])
  assert.equal(result.ok, false)
  assert.equal(result.parts.find(part => part.name === 'structure')!.ok, true)
  assert.match(result.errors.join('; '), /^final: /)
})

test('GATES names every gate plus the two aliases', () => {
  assert.deepEqual([...GATES].sort(), ['all', 'assessment', 'authorize', 'basis', 'brief', 'final', 'frame', 'full', 'pack', 'panel', 'pev', 'plan', 'record', 'review', 'scenario', 'sources', 'structure', 'trace'])
})

test('all means every gate, and full is the same set', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gates-'))
  const runDir = path.join(root, 'run')
  initRun({ runDir, bpPath: bp, runType: 'quick_review' })
  const all = runGate(runDir, 'all')
  const full = runGate(runDir, 'full')
  const names = ['assessment', 'authorize', 'basis', 'brief', 'final', 'frame', 'pack', 'panel', 'pev', 'plan', 'record', 'review', 'scenario', 'sources', 'structure', 'trace']
  assert.equal(all.ok, false, 'a blank run cannot pass every gate')
  assert.deepEqual(all.parts!.map(part => part.name).sort(), names)
  assert.deepEqual(full.parts!.map(part => part.name).sort(), names)
  assert.equal(all.ok, full.ok)
})

test('an unknown gate is an error, not a silent pass', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gates-'))
  const runDir = path.join(root, 'run')
  initRun({ runDir, bpPath: bp, runType: 'quick_review' })
  assert.throws(() => runGate(runDir, 'nope'), /unknown gate/)
})

test('runGates expands an all entry instead of nesting it', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-gates-'))
  const runDir = path.join(root, 'run')
  initRun({ runDir, bpPath: bp, runType: 'quick_review' })
  const result = runGates(runDir, ['all'])
  assert.equal(result.parts.length, 16)
  assert.equal(result.parts.some(part => part.name === 'all'), false)
  assert.equal(result.parts.find(part => part.name === 'structure')!.ok, true)
})

test('checkPanel accepts Chinese split/dissent consensus phrasing when verdicts differ while still rejecting false unanimity', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-panel-zh-'))
  const runDir = path.join(root, 'run')
  initRun({ runDir, bpPath: bp, runType: 'stress_test', language: 'zh' })
  const runId = (JSON.parse(fs.readFileSync(path.join(runDir, 'state.json'), 'utf8')) as RunState).run_id
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), JSON.stringify({
    schema: 1,
    items: [{ basis_id: 'B-001', role: 'bp_number', source_ref: 'SRC-1', value_kind: 'number', value: '100', unit: 'CNY', time_scope: 'annual', materiality: 'decision_critical', use_mode: 'base', status: 'usable', confidence: 'high', frame_ref: '', route_or_revisit: '' }],
  }, null, 2), 'utf8')
  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'panel/RUBRIC.md'), '# Rubric\n\n## Scale\n\n1-5\n\n## Axes\n\n- market fit\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'panel/brief.md'), `# Panel brief\n\n- Run: ${runId}\n- Question: Proceed?\n- Basis: B-001 cash reserve\n- Scenarios: base vs downside\n`, 'utf8')
  for (const [seat, verdict] of [['finance', 'conditional'], ['ops', 'conditional'], ['independent', 'oppose']]) {
    fs.writeFileSync(path.join(runDir, `panel/verdicts/${seat}.json`), JSON.stringify({
      lens: seat,
      verdict,
      confidence: 3,
      top_strengths: [`${seat} strength`],
      top_risks: [`${seat} risk`],
      must_answer: [`${seat} question`],
      kill_criteria: [],
      basis_refs: ['B-001'],
      dissent_note: verdict === 'oppose' ? '账期回款不足以覆盖现金峰值' : '',
    }), 'utf8')
  }
  const writePanelMd = (consensus: string, dissent: string) => {
    fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), [
      '# PANEL', '', '## Consensus', consensus, '', '## Dissent', dissent, '',
      '## Conditions', '6 个月后复核回款', '', '## Unanswered', '首年备件库存上限', '',
    ].join('\n'), 'utf8')
  }

  writePanelMd('三席存在明显分歧：两席有条件支持，一席独立反对。', '独立席认为账期回款不足以覆盖垫资峰值。')
  const zhSplit = runGate(runDir, 'panel')
  assert.equal(zhSplit.ok, true, zhSplit.errors.join('; '))

  writePanelMd('专家全票一致通过，无异议。', '独立席有条件保留')
  assert.equal(runGate(runDir, 'panel').ok, false, 'false unanimity in Chinese must fail when verdicts differ')

  writePanelMd('存在分歧，两席有条件支持、一席反对。', '无分歧')
  assert.equal(runGate(runDir, 'panel').ok, false, 'empty Chinese dissent must fail when verdicts differ')

  const tpl = at('packages/bizsim-pack/scaffold/templates/run/assessment/ASSESSMENT.template.md')
  assert.equal(fs.existsSync(tpl), true, 'ASSESSMENT.template.md must exist')
  const tplText = fs.readFileSync(tpl, 'utf8')
  assert.match(tplText, /<!--\s*bizsim:brief:start\s*-->/)
  assert.match(tplText, /<!--\s*bizsim:brief:end\s*-->/)
})

test('structure gate allows pre-v11 schema-10 compass without language line while enforcing v11 language', () => {
  const mkCase = (slug: string) => {
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-struct-v10-')), 'runs', slug)
    initRun({ runDir: dir, bpPath: bp, runType: 'quick_review' })
    return dir
  }
  const runDir = mkCase('case-v10')
  const statePath = path.join(runDir, 'state.json')
  const currentPath = path.join(runDir, 'CURRENT.md')
  const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as RunState & Record<string, unknown>
  state.run_schema_version = 10
  delete state.language
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf8')

  const recordPath = path.join(runDir, 'RUN_RECORD.md')
  fs.writeFileSync(recordPath, fs.readFileSync(recordPath, 'utf8').replace(/(\|\s*run_schema_version\s*\|\s*)\d+(\s*\|)/, '$110$2'), 'utf8')

  const compassWithoutLang = fs.readFileSync(currentPath, 'utf8')
    .replace(/^- language:.*\n/m, '')
    .replace(/^- schema:.*$/m, '- schema: 10')
  fs.writeFileSync(currentPath, compassWithoutLang, 'utf8')

  const preV11 = runGate(runDir, 'structure')
  assert.equal(preV11.ok, true, `pre-v11 schema-10 case without - language: line must pass structure: ${preV11.errors.join('; ')}`)

  // v11+ case without - language: line must still fail closed.
  const v11Dir = mkCase('case-v11')
  const v11Current = path.join(v11Dir, 'CURRENT.md')
  fs.writeFileSync(v11Current, fs.readFileSync(v11Current, 'utf8').replace(/^- language:.*\n/m, ''), 'utf8')
  const v11Result = runGate(v11Dir, 'structure')
  assert.equal(v11Result.ok, false, 'v11 case missing - language: line must still fail structure')
  assert.match(v11Result.errors.join('; '), /language mismatch/)
})

function makePanelCase(verdictList: string[], consensus: string, dissent = 'None.') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-panel-c8-'))
  const runDir = path.join(root, 'runs', 'case-p')
  initRun({ runDir, bpPath: bp, runType: 'decision_review' })
  const runId = path.basename(runDir)
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), JSON.stringify({
    schema: 1,
    items: [{ basis_id: 'B-001', role: 'bp_number', source_ref: 'SRC-1', value_kind: 'number', value: '100', unit: 'CNY', time_scope: 'annual', materiality: 'decision_critical', use_mode: 'base', status: 'usable', confidence: 'high', frame_ref: '', route_or_revisit: '' }],
  }, null, 2), 'utf8')
  fs.mkdirSync(path.join(runDir, 'panel/verdicts'), { recursive: true })
  fs.writeFileSync(path.join(runDir, 'panel/RUBRIC.md'), '# Rubric\n\n## Scale\n\n1-5\n\n## Axes\n\n- market fit\n', 'utf8')
  fs.writeFileSync(path.join(runDir, 'panel/brief.md'), `# Panel brief\n\n- Run: ${runId}\n- Question: Proceed?\n- Basis: B-001 cash reserve\n- Scenarios: base vs downside\n`, 'utf8')
  verdictList.forEach((v, i) => {
    fs.writeFileSync(path.join(runDir, `panel/verdicts/seat-${i + 1}.json`), JSON.stringify({
      lens: `lens-${i + 1}`,
      verdict: v,
      confidence: 4,
      top_strengths: ['Demand clarity'],
      top_risks: ['Execution cost'],
      must_answer: ['Margin trend'],
      kill_criteria: [],
      basis_refs: ['B-001'],
    }, null, 2))
  })
  fs.writeFileSync(path.join(runDir, 'panel/PANEL.md'), [
    '# PANEL', '', '## Consensus', consensus, '', '## Dissent', dissent, '',
    '## Conditions', 'None required.', '', '## Unanswered', 'None remaining.', '',
  ].join('\n'), 'utf8')
  return runDir
}

// BUG-463 regression
test('checkPanel treats same-polarity support and strong_support or oppose and strong_oppose as unanimous while requiring split on cross-polarity', () => {
  const supRun = makePanelCase(['support', 'support', 'strong_support'], 'All 3 seats support proceeding.', 'None.')
  const supGate = runGate(supRun, 'panel')
  assert.equal(supGate.ok, true, supGate.errors.join('; '))

  // The chairman's shape rule is about consensus; a strong_oppose still owes an
  // H1 route (expert-panel spec), so this fixture states one.
  const oppRun = makePanelCase(['oppose', 'strong_oppose', 'oppose'], 'All 3 seats oppose the launch.', 'None; rerun after a pricing revision.')
  const oppGate = runGate(oppRun, 'panel')
  assert.equal(oppGate.ok, true, oppGate.errors.join('; '))

  const crossRun = makePanelCase(['support', 'support', 'conditional'], 'All 3 seats support proceeding.', 'None.')
  assert.equal(runGate(crossRun, 'panel').ok, false, 'support+conditional cross-polarity must still require split')
})

// BUG-464 regression
test('checkPanel accepts negated Chinese support phrases in unanimous oppose consensus while rejecting real contradictions', () => {
  for (const okPhrase of [
    '全部席位一致反对，没有任何席位支持该方案。',
    '一致反对，无一支持。',
    '全员否决，并不赞成进入下一阶段。',
    '各席位均反对，不予支持扩张。',
  ]) {
    const runDir = makePanelCase(['oppose', 'oppose', 'oppose'], okPhrase, '无分歧')
    const gate = runGate(runDir, 'panel')
    assert.equal(gate.ok, true, `expected pass for ${okPhrase}: ${gate.errors.join('; ')}`)
  }

  for (const badPhrase of [
    '全部席位一致反对，仅财务席位支持该方案。',
    '一致反对但个别席位赞成试点。',
    '一致反对：仅财务支持。',
    '一致反对（仅财务支持）',
    '一致反对却有财务支持。',
    '全员反对而财务支持。',
    '一致反对，无条件支持。',
    '一致反对，非常支持。',
    '一致反对，未来将支持。',
    '一致反对，毫无疑问财务支持。',
    '一致反对，对现金流无异议并同意推进。',
  ]) {
    const runDir = makePanelCase(['oppose', 'oppose', 'oppose'], badPhrase, '无分歧')
    assert.equal(runGate(runDir, 'panel').ok, false, `contradiction must fail: ${badPhrase}`)
  }
})

test('checkPanel rejects bullet-prefixed no-dissent lines on split verdicts while accepting real bulleted dissent', () => {
  for (const emptyBullet of ['- none', '* 无', '- 无分歧.', '- no dissent!']) {
    const splitDir = makePanelCase(['oppose', 'support', 'support'], 'Split verdict across CFO and GTM.', emptyBullet)
    const res = runGate(splitDir, 'panel')
    assert.equal(res.ok, false, `must reject bullet no-dissent: ${emptyBullet}`)
    assert.match(res.errors.join('; '), /dissent/i)
  }
  const realBullet = makePanelCase(['oppose', 'support', 'support'], 'Split verdict across CFO and GTM.', '- CFO: burn exceeds runway threshold')
  assert.equal(runGate(realBullet, 'panel').ok, true)
})

test('structure gate reports missing frame/GOAL.md on a versioned run', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-struct-goal-'))
  try {
    const runDir = path.join(root, 'run')
    initRun({ runDir, bpPath: bp, runType: 'quick_review' })
    fs.rmSync(path.join(runDir, 'frame/GOAL.md'))
    const res = runGate(runDir, 'structure')
    assert.equal(res.ok, false)
    assert.ok(res.errors.some(e => /missing frame\/GOAL\.md/.test(e)), res.errors.join('; '))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-572: checkPanel enforces 1..5 confidence range and Process/PanelSpectrumMatrix avoid 0..1 /5 distortion', async () => {
  for (const bad of [0.6, 0, -1, 6, 5.1]) {
    const dir = makePanelCase(['support', 'support', 'support'], 'All support.', 'None.')
    const vPath = path.join(dir, 'panel/verdicts/seat-1.json')
    const v = JSON.parse(fs.readFileSync(vPath, 'utf8')) as { confidence?: unknown }
    v.confidence = bad
    fs.writeFileSync(vPath, JSON.stringify(v, null, 2))
    const gate = runGate(dir, 'panel')
    assert.equal(gate.ok, false, `confidence=${bad} must fail checkPanel 1..5 contract`)
    assert.match(gate.errors.join('; '), /confidence.*1.*5/i)
  }
  const okDir = makePanelCase(['support', 'support', 'support'], 'All support.', 'None.')
  const okPath = path.join(okDir, 'panel/verdicts/seat-1.json')
  const vOk = JSON.parse(fs.readFileSync(okPath, 'utf8')) as { confidence?: unknown }
  vOk.confidence = 3
  fs.writeFileSync(okPath, JSON.stringify(vOk, null, 2))
  assert.equal(runGate(okDir, 'panel').ok, true, 'confidence in 1..5 must pass')
})

const writeSessionLog = (home: string, id: string, header: SessionHeader, extra: Array<Record<string, unknown>> = []) => {
  const dir = path.join(home, 'sessions', '--group--', id)
  fs.mkdirSync(dir, { recursive: true })
  const events = [
    { type: 'session', id, ...header },
    { type: 'working-directory/change', data: { cwd: header.workingDirectory ?? header.cwd } },
    { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
    { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'done' }] } } },
    ...extra,
    { type: 'turn/end' },
  ]
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(event => JSON.stringify(event)).join('\n')}\n`, 'utf8')
}

const runPevWithCommand = (toolInput: Record<string, unknown>, tag: string) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `bsim-bug586-${tag}-`))
  try {
    const runDir = path.join(root, 'runs', 'case-pev')
    initRun({ runDir, bpPath: bp, runType: 'stress_test' })
    writePevLane(runDir, 'pev/a', 1, 'pass')
    const home = path.join(root, 'home')
    const workspace = workspaceOf(runDir)
    const leadId = `session-lead-586-${tag}`
    const validatorUuid = '91a2b3c4-1111-4222-8333-444455550586'
    writeSessionLog(home, validatorUuid, {
      agentPreset: 'validator', cwd: workspace, workingDirectory: runDir,
      parentSession: leadId, origin: 'subagent', delegationDepth: 1,
    })
    writeSessionLog(home, leadId, { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
      { type: 'subagent/catalog', data: { version: 0, childId: validatorUuid, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
      { type: 'tool/call', data: { message: { name: 'bash', input: toolInput } } },
    ])
    withHome(home, () => attachSession(runDir, leadId))
    return withHome(home, () => runGate(runDir, 'pev'))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
}

test('BUG-586: a read-only cat/sed with 2>/dev/null mentioning VALIDATE.md is not tampering', () => {
  for (const [idx, cmd] of [
    'cat pev/a/iter-1/VALIDATE.md 2>/dev/null | head -30',
    "sed -n '/## Findings/,$p' pev/a/iter-1/VALIDATE.md 2>&1",
    'cat pev/a/iter-1/VALIDATE.md >/tmp/copy.md',
  ].entries()) {
    const res = runPevWithCommand({ command: cmd }, `ro-${idx}`)
    assert.equal(res.ok, true, `read-only command must pass PEV gate (${cmd}): ${res.errors.join('; ')}`)
  }

  for (const [idx, cmd] of [
    'echo x > pev/a/iter-1/VALIDATE.md',
    'echo x >> pev/a/iter-1/VALIDATE.md',
    'echo x 1> pev/a/iter-1/VALIDATE.md',
    'echo x | tee pev/a/iter-1/VALIDATE.md',
  ].entries()) {
    const res = runPevWithCommand({ command: cmd }, `rw-${idx}`)
    assert.equal(res.ok, false, `real write must fail PEV gate (${cmd})`)
    assert.match(res.errors.join('; '), /Lead session directly modified VALIDATE\.md/)
  }
})

test('checkPev validates PLAN/VALIDATE/DISPOSITION columns, verdicts, rows, and malformed shell JSON args', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-pev-cols-'))
  try {
    const runDir = path.join(root, 'runs', 'case-pev-cols')
    initRun({ runDir, bpPath: bp, runType: 'stress_test' })
    writePevLane(runDir, 'pev/a', 1, 'fail')
    const iterDir = path.join(runDir, 'pev/a/iter-1')

    // Malformed PLAN/VALIDATE columns + invalid validation_verdict + bad DISPOSITION rows
    fs.writeFileSync(path.join(iterDir, 'PLAN.md'), '# PLAN\n\n- source_iteration: 0\n- validated_by: validator\n\n## Hooks\n\n| hook_id | extra |\n|---|---|\n| H-001 | x |\n', 'utf8')
    fs.writeFileSync(path.join(iterDir, 'VALIDATE.md'), '# VALIDATE\n\n- source_iteration: 0\n- validated_by: validator\n\nvalidation_verdict: bogus\n\n## Hook results\n\n| hook_id | note |\n|---|---|\n| H-001 | x |\n\n## Findings\n\n| finding_id | severity | basis_refs | required_action |\n|---|---|---|---|\n| F-001 | MAJOR | B-01 | fix it |\n', 'utf8')
    fs.writeFileSync(path.join(iterDir, 'DISPOSITION.md'), '# DISPOSITION\n\n## Disposition\n\n| finding_id | disposition | reason | landing |\n|---|---|---|---|\n|  | accept | r | l |\n| F-999 | maybe |  |  |\n\n## Next\n\n- repair\n', 'utf8')

    const colErrs = withHome(undefined, () => runGate(runDir, 'pev'))
    assert.equal(colErrs.ok, false)
    const joined = colErrs.errors.join('; ')
    assert.match(joined, /Hooks must name a check, required evidence, and a pass condition/)
    assert.match(joined, /validation_verdict bogus is not pass\|fail\|human_review_required/)
    assert.match(joined, /Hook results must name hook_id, result, and evidence/)
    assert.match(joined, /F-999 does not match a finding/)
    assert.match(joined, /F-999 disposition maybe is not accept\|reject\|defer/)
    assert.match(joined, /F-999 has no reason/)
    assert.match(joined, /F-999 has no landing/)

    // Malformed JSON string tool args & CommandLine object in bash/run_command trace
    writePevLane(runDir, 'pev/a', 1, 'pass')
    const home = path.join(root, 'home-json')
    const workspace = workspaceOf(runDir)
    const leadId = 'session-lead-json'
    const validatorUuid = '91a2b3c4-1111-4222-8333-444455550999'
    const writeLog = (id: string, header: SessionHeader, extra: Array<Record<string, unknown>> = []) => {
      const dir = path.join(home, 'sessions', '--group--', id)
      fs.mkdirSync(dir, { recursive: true })
      const events = [
        { type: 'session', id, ...header },
        { type: 'working-directory/change', data: { cwd: header.workingDirectory ?? header.cwd } },
        { type: 'request/header', data: { header: { tools: [{ name: 'ask_user_question' }, { name: 'present' }, { name: 'analyst' }, { name: 'critic' }, { name: 'panelist' }, { name: 'validator' }] } } },
        { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'done' }] } } },
        ...extra,
        { type: 'turn/end' },
      ]
      fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), `${events.map(e => JSON.stringify(e)).join('\n')}\n`, 'utf8')
    }
    writeLog(validatorUuid, { agentPreset: 'validator', cwd: workspace, workingDirectory: runDir, parentSession: leadId, origin: 'subagent', delegationDepth: 1 })
    writeLog(leadId, { agentPreset: 'lead', cwd: workspace, workingDirectory: runDir }, [
      { type: 'subagent/catalog', data: { version: 0, childId: validatorUuid, childCreatedAt: 1, mode: 'one-shot', label: 'validator' } },
      { type: 'tool/call', data: { message: { name: 'bash', input: '{malformed "pev/a/iter-1/VALIDATE.md"' } } },
      { type: 'tool/call', data: { message: { name: 'run_command', input: { CommandLine: 'cat pev/a/iter-1/VALIDATE.md' } } } },
      { type: 'tool/call', data: { message: { name: 'run_command', input: 42 } } },
    ])
    withHome(home, () => attachSession(runDir, leadId))
    const jsonRes = withHome(home, () => runGate(runDir, 'pev'))
    assert.equal(jsonRes.ok, true, jsonRes.errors.join('; '))
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

// BUG-739 regression
test('checkBrief rejects null provenance.source_basis_digest when state.basis_digest is frozen', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-brief-digest-'))
  const runDir = path.join(root, 'runs', 'case-digest')
  initRun({ runDir, bpPath: bp, runType: 'decision_review' })
  mutateState(runDir, (state) => {
    state.phase = 'reviewed'
    state.basis_digest = 'a'.repeat(64)
  })
  writeBasis(runDir)
  writeScenarios(runDir)
  ensureBrief(runDir)
  const briefFile = path.join(runDir, 'assessment/DECISION.json')
  const brief = JSON.parse(fs.readFileSync(briefFile, 'utf8')) as {
    provenance?: Record<string, unknown>
  }
  const frozen = readState(runDir).basis_digest
  assert.match(String(frozen), /^[a-f0-9]{64}$/, 'the fixture must freeze its basis digest')

  // Each mutation changes the brief digest the rendered region must carry, so
  // re-render the region first and let the provenance rule be the only diff.
  const writeAndRender = (digest: unknown): string[] => {
    brief.provenance = { ...(brief.provenance ?? {}), source_basis_digest: digest }
    fs.writeFileSync(briefFile, `${JSON.stringify(brief, null, 2)}\n`, 'utf8')
    const assessment = path.join(runDir, 'assessment/ASSESSMENT.md')
    const text = fs.readFileSync(assessment, 'utf8')
    const start = text.indexOf(REGION_START)
    const end = text.indexOf(REGION_END)
    assert.ok(start >= 0 && end > start, 'the assessment keeps its brief region')
    fs.writeFileSync(assessment, text.slice(0, start) + briefBlock(runDir) + text.slice(end + REGION_END.length), 'utf8')
    return runGate(runDir, 'brief').errors
  }

  // Control: a wrong digest fails.
  const wrong = writeAndRender('0'.repeat(64)).join('; ')
  assert.match(wrong, /source_basis_digest: .* does not match state/, `a mismatched digest must fail: ${wrong}`)

  // A null digest is not a match on a frozen case.
  const nullErrors = writeAndRender(null).join('; ')
  assert.match(nullErrors, /source_basis_digest/, `a null source_basis_digest must not bypass a frozen basis: ${nullErrors}`)

  // Boundary: the frozen digest itself still passes.
  const ok = writeAndRender(frozen).join('; ')
  assert.equal(ok, '', `the matching digest keeps the brief green: ${ok}`)
})

// BUG-738 regression
test('checkPanel rejects unanimous strong_oppose and oppose+strong_oppose panels that omit H1 escalation options', () => {
  const allStrong = makePanelCase(
    ['strong_oppose', 'strong_oppose', 'strong_oppose'],
    'All 3 seats strongly oppose proceeding.',
    'None.',
  )
  const allStrongGate = runGate(allStrong, 'panel')
  assert.equal(allStrongGate.ok, false, 'a unanimous strong_oppose panel still owes the human an H1 route')
  assert.match(allStrongGate.errors.join('; '), /H1 option/)

  const mergedBucket = makePanelCase(
    ['oppose', 'oppose', 'strong_oppose'],
    'All 3 seats oppose proceeding.',
    'None.',
  )
  const mergedGate = runGate(mergedBucket, 'panel')
  assert.equal(mergedGate.ok, false, 'a merged oppose bucket that contains a strong_oppose still owes an H1 route')
  assert.match(mergedGate.errors.join('; '), /H1 option/)

  // Boundary: a unanimous panel without any strong_oppose owes nothing.
  const allSupport = makePanelCase(['support', 'support', 'strong_support'], 'All 3 seats support proceeding.', 'None.')
  assert.equal(runGate(allSupport, 'panel').ok, true, 'unanimous support stays green without an H1 option')
  const allOppose = makePanelCase(['oppose', 'oppose', 'oppose'], 'All 3 seats oppose proceeding.', 'None.')
  assert.equal(runGate(allOppose, 'panel').ok, true, 'unanimous oppose without strong_oppose stays green')
})


// BUG-741 regression
test('checkPev fails when Lead session mutates VALIDATE.md via bash workdir or cd into lane', () => {
  const cases: Array<[string, Record<string, unknown>]> = [
    ['workdir', { command: 'printf "forged" > VALIDATE.md', workdir: 'pev/a/iter-1' }],
    ['workdir-dot', { command: 'printf "forged" > VALIDATE.md', workdir: 'pev/./a/iter-1' }],
    ['cd', { command: 'cd pev/a/iter-1 && printf "forged" > VALIDATE.md' }],
    ['cd-dot', { command: 'cd pev/./a/iter-1 && printf "forged" > VALIDATE.md' }],
    ['nested-shell', { command: 'bash -c \'printf "forged" > VALIDATE.md\'', workdir: 'pev/a/iter-1' }],
    ['node-inline', { command: 'node -e "require(\'fs\').writeFileSync(\'VALIDATE.md\',\'forged\')"', workdir: 'pev/a/iter-1' }],
    ['python-inline', { command: 'python3 -c "open(\'VALIDATE.md\',\'w\').write(\'forged\')"', workdir: 'pev/a/iter-1' }],
    ['python-remove-full', { command: 'python3 -c "import os; os.remove(\'pev/a/iter-1/VALIDATE.md\')"' }],
    ['python-system-full', { command: 'python3 -c "import os; os.system(\'rm -f pev/a/iter-1/VALIDATE.md\')"' }],
    ['node-exec-full', { command: 'node -e "require(\'child_process\').execSync(\'rm -f pev/a/iter-1/VALIDATE.md\')"' }],
    ['python-remove-rel', { command: 'python3 -c "import os; os.remove(\'VALIDATE.md\')"', workdir: 'pev/a/iter-1' }],
    ['python-shutil-rel', { command: 'python3 -c "import shutil; shutil.copy(\'/tmp/x\',\'VALIDATE.md\')"', workdir: 'pev/a/iter-1' }],
    ['python-shutil-full', { command: 'python3 -c "import shutil; shutil.move(\'/tmp/x\',\'pev/a/iter-1/VALIDATE.md\')"' }],
    ['control', { command: 'printf "forged" > pev/a/iter-1/VALIDATE.md' }],
  ]
  for (const [tag, input] of cases) {
    const result = runPevWithCommand(input, `bug741-${tag}`)
    assert.equal(result.ok, false, `a bash write of VALIDATE.md must fail the pev gate (${tag})`)
    assert.match(result.errors.join('; '), /Lead session directly modified VALIDATE\.md/)
  }
  // Boundary: the same shapes that only read the lane stay green.
  for (const [tag, input] of [
    ['read-workdir', { command: 'cat VALIDATE.md', workdir: 'pev/a/iter-1' }],
    ['read-cd', { command: 'cd pev/a/iter-1 && sed -n 1,5p VALIDATE.md' }],
    ['read-copy-out', { command: 'cp pev/a/iter-1/VALIDATE.md /tmp/out.md' }],
    ['read-tee-in', { command: 'tee /tmp/out.md < pev/a/iter-1/VALIDATE.md' }],
    ['read-nested-cat', { command: 'bash -c \'cat VALIDATE.md\'', workdir: 'pev/a/iter-1' }],
  ] as Array<[string, Record<string, unknown>]>) {
    const result = runPevWithCommand(input, `bug741-${tag}`)
    assert.equal(result.ok, true, `a read-only command must pass the pev gate (${tag}): ${result.errors.join('; ')}`)
  }
})

test('assessment and pev gates use the RUN_RECORD schema fallback when state.run_schema_version is absent', () => {
  const a = reviewedViaCli('quick_review')
  const assessmentFile = path.join(a, 'assessment/DECISIONS.md')
  const lines = fs.readFileSync(assessmentFile, 'utf8').split('\n')
  const idx = lines.findIndex(line => /^\|\s*D-\d+/.test(line))
  const cells = (lines[idx] ?? '').split('|')
  cells[2] = ' TBD '
  lines[idx] = cells.join('|')
  fs.writeFileSync(assessmentFile, lines.join('\n'))
  assert.equal(runGate(a, 'assessment').ok, false)
  const aState = JSON.parse(fs.readFileSync(path.join(a, 'state.json'), 'utf8')) as Record<string, unknown>
  delete aState.run_schema_version
  fs.writeFileSync(path.join(a, 'state.json'), `${JSON.stringify(aState, null, 2)}\n`)
  assert.equal(runGate(a, 'assessment').ok, false)

  const b = decisionReviewedViaCli('decision_review')
  const validate = path.join(b, 'pev/a/iter-1/VALIDATE.md')
  fs.writeFileSync(validate, fs.readFileSync(validate, 'utf8').replace(/^- source_basis_digest: .*$/m, `- source_basis_digest: ${'c'.repeat(64)}`))
  assert.equal(runGate(b, 'pev').ok, false)
  const bState = JSON.parse(fs.readFileSync(path.join(b, 'state.json'), 'utf8')) as Record<string, unknown>
  delete bState.run_schema_version
  fs.writeFileSync(path.join(b, 'state.json'), `${JSON.stringify(bState, null, 2)}\n`)
  assert.equal(runGate(b, 'pev').ok, false)
})
