import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  isExecutiveBriefExportMode,
  renderExecutiveBriefExport,
  resolveExportMode,
  sanitizeExportProse,
  type ExecutiveBriefExportInput,
} from '../../../packages/bizsim-pack/src/shared/executive-brief-export.ts'
import { ROOT } from '../../helpers/paths.ts'

const DIGEST_A = 'a'.repeat(64)
const DIGEST_B = 'b'.repeat(64)

function sampleBrief(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    schema: 'decision-brief/1',
    call: {
      recommendation: 'conditional_go',
      confidence: 'medium',
      confidence_reason: '四项公式通过 <!-- bizsim:brief:start --> 校验，但复购率缺失',
      owner: '创始人',
      clock: '2026-12-31',
      reversibility: 'two_way',
      review_date: '试点满 60 天',
      trigger: '非促销日均 >= 272 杯且完成 stop_and_verify 复核',
    },
    criteria: {
      used: ['FC-1', 'DP-1'],
      risk_posture: 'balanced',
      opposite_branch: '若拿到书面报价且稳定超过 272 杯则提前扩店',
    },
    crux: [
      {
        id: 'K1',
        claim: '240 杯回本需 18.97 个月',
        why: `依据 ${DIGEST_A} 核验仍超 14 个月`,
        status: 'verified',
        falsifier: '非促销日均 >= 272 杯',
      },
      {
        id: 'K2',
        claim: '150 杯月亏 120 元',
        why: '固定成本 75,000 元',
        status: 'verified',
        falsifier: '固定成本低于 74,880 元',
      },
      {
        id: 'K3',
        claim: '复购率决定稳态销量',
        why: '尚无会员队列数据',
        status: 'not_verified',
        falsifier: '60 天复购低于基线',
      },
      {
        id: 'K4',
        claim: '第四条仅 board_memo 与 full_pack 展示',
        why: '批量折扣未拿到书面报价',
        status: 'rejected',
        falsifier: '取得书面阶梯报价单',
      },
    ],
    change: [
      {
        variable: '日均杯数（B-02）',
        current: 240,
        threshold: '>= 272',
        effect: 44808,
        effect_kind: 'level',
        unit: 'CNY/month',
        period: 'monthly',
        source: 'B-02',
      },
    ],
    against: {
      dissent: [
        {
          lens: 'cfo',
          claim: '缺少周转金前反对一次开 10 家',
          what_would_resolve: '补齐 3 个月现金垫',
        },
        {
          lens: 'outside_director',
          claim: '二号反对观点仅完整稿展示',
          what_would_resolve: '拿到独立客流抽样',
        },
      ],
      red_team: [
        {
          failure_mode: '促销期虚高掩盖真实需求',
          kill_criterion: '连续 30 个非促销日低于 151 杯',
        },
      ],
    },
    gaps: [
      { gap: '缺少 60 天复购率', impact: '销量持续性不明', critical: true, owner: '运营负责人', due: '第 60 天' },
      { gap: '缺少开业周转金', impact: '爬坡现金敞口不明', critical: true, owner: '财务负责人', due: '签约前' },
      { gap: '缺少批量采购报价', impact: '折扣不可计入', critical: false, owner: '采购负责人', due: '签约前' },
      { gap: '第四项缺口仅 board_memo 与 full_pack 展示', impact: '次要影响', critical: false, owner: '法务', due: '下月' },
    ],
    ask: {
      question: '是否改为先试点 3 家并保留 stop_and_verify 机制？',
      options: [
        { label: '先试点 3 家再复评', protocol_option: 'revise', consequence: '控制敞口 (protocol: revise)' },
        { label: '维持 10 家同步开', protocol_option: 'adopt', consequence: '放大亏损风险 (protocol: adopt)' },
      ],
      recommended: 0,
    },
    instrument: {
      inputs: 'B-01..B-09',
      analysis: 'what-if',
      not_done: `未计入税费与融资成本 <!-- hidden --> ${DIGEST_B}`,
      panel: { nature: 'illustrative', confidence: 3, scale: '1-5' },
      validation: { assessment: 'pass', candidate: 'not_run', conditions: [] },
    },
    provenance: {
      as_of: '2026-12-26T00:00:00.000Z',
      decisions_recorded: ['DEC-001'],
      source_iteration: 1,
      source_basis_digest: DIGEST_B,
      brief_digest: DIGEST_A,
    },
    ...overrides,
  }
}

function sampleInput(overrides: Partial<ExecutiveBriefExportInput> = {}): ExecutiveBriefExportInput {
  return {
    language: 'zh',
    runId: 'case-cafe',
    runType: 'stress_test',
    schemaVersion: 12,
    asOf: '2026-12-26T00:00:00.000Z',
    question: '是否先试点 3 家？',
    finalPath: 'deliverables/FINAL.md',
    brief: sampleBrief(),
    hasDeterministicCalc: true,
    appendix: {
      basis: { total: 9, usable: 6, conditional: 1, missing: 2, conflicting: 0 },
      sources: ['SRC-1'],
      scenarioSource: 'scenarios/SCENARIOS.md',
      scenarioRows: ['| base | 44808 |'],
      panelVerdicts: [
        { lens: 'cfo', verdict: 'oppose', confidence: 4, dissentNote: '现金垫不足' },
        { lens: 'cmo', verdict: 'support', confidence: 3, dissentNote: '' },
        { lens: 'ops', verdict: 'conditional', confidence: 3, dissentNote: '' },
      ],
      validationLanes: [{ dir: 'pev/a', iteration: 'iter-1', verdict: 'pass' }],
    },
    ...overrides,
  }
}

test('executive-brief-export has zero node:* imports', () => {
  const file = path.join(ROOT, 'packages/bizsim-pack/src/shared/executive-brief-export.ts')
  const source = fs.readFileSync(file, 'utf8')
  assert.doesNotMatch(source, /from\s+['"]node:/, 'shared module must stay zero-Node')
  assert.doesNotMatch(source, /require\(['"]node:/, 'shared module must stay zero-Node')
})

test('resolveExportMode maps posture.output cleanly and validates modes', () => {
  assert.equal(isExecutiveBriefExportMode('one_pager'), true)
  assert.equal(isExecutiveBriefExportMode('board_memo'), true)
  assert.equal(isExecutiveBriefExportMode('full_pack'), true)
  assert.equal(isExecutiveBriefExportMode('brief'), false)
  assert.equal(isExecutiveBriefExportMode('unknown'), false)

  assert.equal(resolveExportMode('one_pager'), 'one_pager')
  assert.equal(resolveExportMode('brief'), 'one_pager')
  assert.equal(resolveExportMode('board_memo'), 'board_memo')
  assert.equal(resolveExportMode('full_pack'), 'full_pack')
  assert.equal(resolveExportMode('auto'), 'one_pager')
  assert.equal(resolveExportMode('custom'), 'one_pager')
  assert.equal(resolveExportMode(''), 'one_pager')
  assert.equal(resolveExportMode(null), 'one_pager')
  assert.equal(resolveExportMode(undefined), 'one_pager')
  assert.equal(resolveExportMode('nonsense'), 'one_pager')
})

test('one_pager strips comments, 64-hex digests, protocol tags, and raw enums while appending 4-item footer', () => {
  const zh = renderExecutiveBriefExport(sampleInput({ mode: 'one_pager', language: 'zh' }))
  assert.equal(zh.mode, 'one_pager')
  assert.doesNotMatch(zh.markdown, /<!--|-->/)
  assert.doesNotMatch(zh.markdown, /[a-f0-9]{64}/i)
  assert.doesNotMatch(zh.markdown, /\bconditional_go\b|\bstop_and_verify\b|\btwo_way\b|\bnot_verified\b|\boutside_director\b/)
  assert.doesNotMatch(zh.markdown, /\(protocol:\s*revise\)|\(protocol:\s*adopt\)/i)
  assert.match(zh.markdown, /有条件进入/)
  assert.match(zh.markdown, /暂停并先核验/)
  assert.match(zh.markdown, /可逆（双向门）/)
  assert.match(zh.markdown, /财务席（CFO）/)
  assert.doesNotMatch(zh.markdown, /第四条仅 board_memo/)
  assert.doesNotMatch(zh.markdown, /## 附录/)
  for (const item of ['确定性公式重算', '3 席独立评审', '2 项分歧', '2 项显式缺失', '推演边界', '未计入税费与融资成本']) {
    assert.ok(zh.markdown.includes(item), `zh one_pager missing footer marker: ${item}`)
  }

  const en = renderExecutiveBriefExport(sampleInput({ mode: 'one_pager', language: 'en' }))
  assert.doesNotMatch(en.markdown, /<!--|-->/)
  assert.doesNotMatch(en.markdown, /[a-f0-9]{64}/i)
  assert.doesNotMatch(en.markdown, /\bconditional_go\b|\bstop_and_verify\b|\btwo_way\b|\(protocol:/i)
  assert.match(en.markdown, /Conditional go/)
  assert.match(en.markdown, /Pause and verify/)
  assert.match(en.markdown, /Reversible \(two-way\)/)
  assert.match(en.markdown, /Finance \(CFO\)/)
  for (const item of ['Deterministic formula calculation', '3 independent panel seat', '2 dissent', '2 explicit missing', 'Scope boundary']) {
    assert.ok(en.markdown.includes(item), `en one_pager missing footer marker: ${item}`)
  }
})

test('board_memo includes full crux, sensitivity, all dissent/gaps, and compact panel summary without raw tokens', () => {
  const md = renderExecutiveBriefExport(sampleInput({ mode: 'board_memo', language: 'zh' })).markdown
  assert.match(md, /董事会备忘录/)
  assert.match(md, /第四条仅 board_memo/)
  assert.match(md, /二号反对观点仅完整稿展示/)
  assert.match(md, /第四项缺口仅 board_memo/)
  assert.match(md, /日均杯数（B-02）/)
  assert.match(md, /外部董事/)
  assert.match(md, /营销席（CMO）/)
  assert.match(md, /运营席/)
  assert.doesNotMatch(md, /<!--|-->|[a-f0-9]{64}|\bconditional_go\b|\boppose\b|\bsupport\b|\bconditional\b|\bpev\/a\b/)
  assert.match(md, /2 项显式缺失/)
})

test('full_pack clean mode localizes appendix lanes and verdicts and keeps zero hashes or comments', () => {
  const md = renderExecutiveBriefExport(sampleInput({ mode: 'full_pack', language: 'zh' })).markdown
  assert.match(md, /决策包/)
  assert.match(md, /附录/)
  assert.match(md, /SRC-1/)
  assert.match(md, /财务席（CFO）/)
  assert.match(md, /评估校验（第 1 轮）：通过/)
  assert.doesNotMatch(md, /<!--|-->|[a-f0-9]{64}|指纹|\bpass\b|\boppose\b|\bpev\/a\b/)
  assert.match(md, /推演边界/)

  const en = renderExecutiveBriefExport(sampleInput({ mode: 'full_pack', language: 'en' })).markdown
  assert.match(en, /Assessment validation \(round 1\): Pass/)
  assert.doesNotMatch(en, /<!--|-->|[a-f0-9]{64}|\bDigest:|pev\/a/)
})

test('4-item verification footer stays honest across qualitative, quick_review, zero-missing, and absent-basis cases', () => {
  const qualitative = renderExecutiveBriefExport(sampleInput({
    hasDeterministicCalc: false,
    runType: 'quick_review',
    brief: sampleBrief({ against: { dissent: [], red_team: [] }, instrument: {} }),
    appendix: {
      basis: { total: 4, usable: 4, conditional: 0, missing: 0, conflicting: 0 },
      panelVerdicts: [],
    },
  })).markdown
  assert.match(qualitative, /定性估算/)
  assert.match(qualitative, /快速复核不含独立专家评审/)
  assert.match(qualitative, /0 项显式缺失（共 4 项证据）/)
  assert.match(qualitative, /推演边界（未做事项）：未提供/)

  const missingBasis = renderExecutiveBriefExport(sampleInput({
    hasDeterministicCalc: null,
    appendix: { basis: null, panelVerdicts: [{ lens: 'cfo', verdict: 'oppose' }, { lens: 'ceo', verdict: 'strong_oppose' }] },
    brief: sampleBrief({ against: { dissent: [], red_team: [] } }),
  })).markdown
  assert.doesNotMatch(missingBasis, /\bstrong_oppose\b|\bstrong_support\b/)
  assert.match(sanitizeExportProse('verdict: strong_support / strong_oppose', 'zh'), /强烈支持/)
  assert.match(sanitizeExportProse('verdict: strong_support / strong_oppose', 'zh'), /强烈反对/)
  assert.match(missingBasis, /未声明确定性重算状态/)
  assert.match(missingBasis, /2 席独立评审，保留 2 项分歧/)
  assert.match(missingBasis, /缺失证据数未提供/)

  const legacy = renderExecutiveBriefExport(sampleInput({ schemaVersion: 8, language: 'en' })).markdown
  assert.match(legacy, /Legacy \(schema < 9\)/)
  assert.match(legacy, /Scope boundary \(not done\)/)

  const notReady = renderExecutiveBriefExport(sampleInput({ brief: null, language: 'zh' })).markdown
  assert.match(notReady, /未就绪/)
  assert.match(notReady, /推演边界/)
})

test('sanitizeExportProse keeps business IDs, dates, comparison signs, and normal English words intact', () => {
  const raw = `B-001 DEC-004 SRC-1 2026-12-26 >50% of cases go to market with low churn; conditional_go <!-- x --> ${DIGEST_A} (protocol: revise)`
  const en = sanitizeExportProse(raw, 'en')
  assert.ok(en.includes('B-001 DEC-004 SRC-1 2026-12-26 >50% of cases go to market with low churn'))
  assert.ok(en.includes('Conditional go'))
  assert.doesNotMatch(en, /<!--|-->|conditional_go|protocol:|[a-f0-9]{64}/i)
})
