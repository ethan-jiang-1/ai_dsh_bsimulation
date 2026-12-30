/* BizSim 5-Gate Hardcore Pipeline Interactive Anatomy (v4)
 * Exact deterministic monthly causal evaluators matching bundled specimens (model.json + FINAL.md).
 */
(function () {
  'use strict'

  // ==================== Exact Causal Evaluators ====================
  function evalHardtech(params, scenarioId) {
    var outsource = scenarioId === 'outsource_first'
    var demand = params.monthly_demand
    var yieldRate = params.yield_rate
    var fixedOpex = params.line_fixed_opex
    var bomLow = outsource ? 245 : 215
    var bomMid = outsource ? 225 : 185
    var capex = outsource ? {} : { 1: 3000000, 2: 2500000 }
    var cash = 8000000, billedHist = [], months = [], minCash = Infinity, troughMonth = 1

    for (var m = 1; m <= 18; m++) {
      var active = m >= 4 ? demand : 0
      var good = active * yieldRate
      var billed = good * 340
      billedHist.push(billed)
      var collected = m >= 3 ? billedHist[m - 3] : 0
      var unitBom = active <= 4000 ? bomLow : (active <= 8000 ? bomMid : 165)
      var bomTotal = active * unitBom
      var cap = capex[m] || 0
      var netCf = collected - bomTotal - fixedOpex - cap
      cash += netCf
      if (cash < minCash) { minCash = cash; troughMonth = m }
      months.push({
        m: m, cash: cash, netCf: netCf,
        ledger: [
          { name: '本月投产原料件数', expr: m >= 4 ? '稳态月订单需求（暂估 B-03）' : '前 3 月调试停机 = 0', val: Math.round(active).toLocaleString('zh-CN') + ' 件', src: '暂估 B-03', tone: 'conditional' },
          { name: '本月实际回款（滞后 2 月）', expr: m >= 6 ? '2 个月前合格品 × 340 元' : '2 个月账期未到，实际回款为 0', val: formatWan(collected), neg: false, src: '程序滞后', tone: 'verified' },
          { name: '本月原料 + 固定 + 建线支出', expr: '投料 ' + formatWan(-bomTotal) + ' · 固定 ' + formatWan(-fixedOpex) + (cap ? ' · 建线 ' + formatWan(-cap) : ''), val: formatWan(-(bomTotal + fixedOpex + cap)), neg: true, src: '计划书 B-02/10', tone: 'verified' },
          { name: '第 ' + m + ' 月末账上现金', expr: '上月末现金 + 本月净现金变动（' + formatWan(netCf) + '）', val: formatWan(cash), neg: cash < 0, pos: cash > 0, danger: cash < 0, src: '程序滚算', tone: 'verified' }
        ]
      })
    }
    return { horizon: 18, months: months, minCash: minCash, troughMonth: troughMonth, endLabel: '第 18 月末账面', endVal: formatWan(cash), endNote: cash > 0 && minCash < 0 ? '终点看着赚，第 ' + troughMonth + ' 月已断流' : '全周期现金充裕' }
  }

  function evalSaas(params, scenarioId) {
    var ent = scenarioId === 'enterprise_pivot'
    var newPerMo = params.new_cust_per_mo
    var arpu = params.arpu
    var churn = ent ? 0.02 : 0.05
    var aiCost = ent ? 1100 : 620
    var cash = 6000000, active = 0, months = [], minCash = Infinity, troughMonth = 1, lastMrr = 0, beMo = null

    for (var m = 1; m <= 24; m++) {
      var prev = active
      var grossNew = m >= 7 ? newPerMo : 0
      active = Math.max(0, prev + grossNew - prev * churn)
      var mrr = active * arpu
      lastMrr = mrr
      var aiTotal = active * aiCost
      var teamOpex = active <= 40 ? 360000 : (active <= 120 ? 520000 : 760000)
      var tier = active <= 40 ? '≤40 客 · 36 万' : (active <= 120 ? '≤120 客 · 52 万' : '>120 客 · 76 万')
      var netCf = (mrr - aiTotal) - teamOpex
      if (beMo === null && netCf >= 0) beMo = m
      cash += netCf
      if (cash < minCash) { minCash = cash; troughMonth = m }
      months.push({
        m: m, cash: cash, netCf: netCf,
        ledger: [
          { name: '月末在网客户数', expr: m < 7 ? '前 6 月纯研发零上线' : '上月 ' + prev.toFixed(0) + ' + 新增 ' + grossNew + ' − 流失', val: active.toFixed(1) + ' 家', src: '暂估 B-03..04', tone: 'conditional' },
          { name: '月经常性收入（MRR）', expr: '在网客户 × 客单价 ' + Math.round(arpu) + ' 元', val: formatWan(mrr), pos: mrr > 0, src: '暂估 B-05', tone: 'conditional' },
          { name: '算力成本 + 阶梯团队费', expr: '算力 ' + formatWan(-aiTotal) + ' · 触发档位（' + tier + '）', val: formatWan(-(aiTotal + teamOpex)), neg: true, src: '计划书 B-06..09', tone: 'verified' },
          { name: '第 ' + m + ' 月末账上现金', expr: '上月末现金 + 本月净现金变动（' + formatWan(netCf) + '）', val: formatWan(cash), neg: cash < 0, pos: cash > 0, danger: cash < 0, src: '程序滚算', tone: 'verified' }
        ]
      })
    }
    return { horizon: 24, months: months, minCash: minCash, troughMonth: troughMonth, endLabel: '第 24 月 MRR', endVal: formatWan(lastMrr), endNote: beMo ? '第 ' + beMo + ' 个月单月转正' : 'MRR 在涨，24 月从未转正' }
  }

  function evalChain(params, scenarioId) {
    var pilot = scenarioId === 'staged_pilot'
    var schedule = pilot ? { 1: 2, 2: 1, 10: 2, 11: 2 } : { 1: 2, 2: 2, 3: 2, 4: 1 }
    var matureRev = params.mature_rev_per_store
    var capexPerStore = params.capex_per_store
    var cash = 4500000, totalStores = 3, matureStores = 3, months = [], minCash = Infinity, troughMonth = 1

    for (var m = 1; m <= 24; m++) {
      var opened = schedule[m] || 0
      totalStores += opened
      matureStores += m >= 3 ? (schedule[m - 2] || 0) : 0
      var ramping = totalStores - matureStores
      var eff = matureStores + ramping * 0.45
      var rev = eff * matureRev
      var gp = rev * 0.62
      var opNet = gp - totalStores * 82000 - 90000
      var cap = opened * capexPerStore
      var netCf = opNet - cap
      cash += netCf
      if (cash < minCash) { minCash = cash; troughMonth = m }
      months.push({
        m: m, cash: cash, netCf: netCf,
        ledger: [
          { name: '有效产出店数', expr: '成熟 ' + matureStores + ' 店 + 爬坡 ' + ramping + ' 店 × 45%', val: eff.toFixed(1) + ' 店', src: '暂估 B-09', tone: 'conditional' },
          { name: '月门店毛利额', expr: '有效店数 × ' + (matureRev / 10000).toFixed(1) + ' 万 × 62% 毛利', val: formatWan(gp), pos: true, src: '暂估 B-05', tone: 'conditional' },
          { name: '房租人工总部 + 新店装修', expr: totalStores + ' 店固定费 + 总部 9 万' + (cap ? ' + 新开 ' + opened + ' 店装修' : ''), val: formatWan(-(totalStores * 82000 + 90000 + cap)), neg: true, src: '计划书 B-04/07', tone: 'verified' },
          { name: '第 ' + m + ' 月末账上现金', expr: '上月末现金 + 本月净现金变动（' + formatWan(netCf) + '）', val: formatWan(cash), neg: cash < 0, pos: cash > 0, danger: cash < 0, src: '程序滚算', tone: 'verified' }
        ]
      })
    }
    return { horizon: 24, months: months, minCash: minCash, troughMonth: troughMonth, endLabel: '第 24 月末账面', endVal: formatWan(cash), endNote: cash > 0 && minCash < 0 ? '终点赚 632 万，第 4 月先穿底' : '全周期现金守住红线' }
  }

  // ==================== 3 Real Case Datasets ====================
  var CASES = {
    hardtech: {
      ribbonTitle: '硬科技智能产线投资（800 万资本金 · 18 个月）',
      question: '决策问题：800 万资本金，良率还没稳，应重投 550 万自建产线，还是先外包试产？',
      digest: 'f8e30234b25d…（依据冻结版本 v14 · 后续引擎与专家严格只读）',
      counts: { verified: 8, conditional: 2, missing: 2 },
      basisRows: [
        { id: 'B-01', name: '项目可用资本金', val: '800 万元', cls: 'verified', tag: '已核实 · 计划书原文' },
        { id: 'B-02', name: '自建线设备资本支出', val: '550 万元（第 1–2 月支付）', cls: 'verified', tag: '已核实 · 设备报价单' },
        { id: 'B-03', name: '稳态月订单需求量', val: '6,200 件（3,400–9,000 区间）', cls: 'conditional', tag: '暂估黄牌 · 参与波动模拟' },
        { id: 'B-05', name: '新产线良品率', val: '86%（66%–95% 区间）', cls: 'conditional', tag: '暂估黄牌 · 参与波动模拟' },
        { id: 'B-11', name: '头部客户验收付款书面条款', val: '未提供', cls: 'missing', tag: '🔒 缺失硬锁 · 禁入正向算账' },
        { id: 'B-12', name: '外包代工厂产能锁定报价', val: '未提供', cls: 'missing', tag: '🔒 缺失硬锁 · 禁入正向算账' }
      ],
      evaluate: evalHardtech,
      scenarios: [
        { id: 'base', name: '原计划：自建产线', mc: '0.0%', mcNote: '2,000 次波动全部断流', altId: 'outsource_first', defaults: { yield_rate: 0.86, monthly_demand: 6200, line_fixed_opex: 260000 } },
        { id: 'outsource_first', name: '替代：先外包试产', mc: '99.0%', mcNote: '省去 550 万重投，守住现金垫', altId: 'base', defaults: { yield_rate: 0.92, monthly_demand: 6200, line_fixed_opex: 110000 } }
      ],
      challenge: '<strong>亲手验证一下：</strong>把右边「产线良品率」一路拉满到 <strong>100%</strong>，你会亲眼看到第 5 个月依然卡在 <strong>−109.4 万</strong>——再看下方第 5 月算式里的「实际回款 = 0.0 万」，瞬间懂为什么物理无解。',
      levers: [
        { id: 'yield_rate', label: '产线良品率（暂估）', min: 0.62, max: 1.0, step: 0.01, fmt: fmtPct, tip: '自建拉满 100% 仍断流！' },
        { id: 'monthly_demand', label: '稳态月订单需求（暂估）', min: 3000, max: 9500, step: 200, fmt: function (v) { return Math.round(v).toLocaleString('zh-CN') + ' 件' }, tip: '订单越大前期垫料越猛' }
      ],
      goalSeek: { status: 'unachievable', title: '反向求解结果 · 物理无解', text: '就算良率拉到 100%，第 5 个月仍缺 −109.4 万（2 个月账期还没回款，550 万设备钱已经花出去了）。' },
      redteam: {
        title: '事前验尸：为什么“抓良率自建产线”会在第 5 个月结构性断流？',
        summary: '前 3 个月设备调试零产出 + 第 4/5 月投料垫资 + 2 个月回款滞后 + 550 万建线重投四重叠加，导致还没等到首笔回款，现金就在第 5 个月击穿 0 元。属于典型的“第 18 月账面赚 418 万、第 5 月先死掉”。',
        attackDesc: '反方压力参数：良率卡在 72% + 订单放量垫料（8,600 件）+ 固定费涨至 32 万/月',
        attackParams: { yield_rate: 0.72, monthly_demand: 8600, line_fixed_opex: 320000 },
        priorityTag: '头号风险来源：订单垫资与账期（占 85.5%）',
        tornado: [
          { name: '稳态月订单需求量（B-03）', swing: '上下差 148.4 万', pct: 100 },
          { name: '产线良品率（B-05）', swing: '上下差 130.1 万', pct: 88 },
          { name: '厂房折旧与固定人工（B-10）', swing: '上下差 80.0 万', pct: 54 }
        ],
        kill: '未拿到客户预付款书面条款或 >= 200 万过桥资金前，严禁支付 300 万元首批设备定金。'
      },
      panel: [
        { seat: '财务席', stance: '坚决反对自建', tone: 'no', text: '2,000 次波动不断流把握为 0.0%，800 万资本金扛不住 550 万定金叠加 2 个月账期。', resolve: '改为先外包试产保现金，或先拿到客户大额预付款书面条款。' },
        { seat: '运营席', stance: '有条件支持外包', tone: 'cond', text: '用成熟代工厂 92% 良率跑通首批工艺和交付最稳妥，但不掌握核心产线时需防交期风险。', resolve: '30 天内取得两家代工厂书面产能锁定与阶梯加工报价（B-12）。' },
        { seat: '市场席', stance: '支持外包抢跑订单', tone: 'yes', text: '当前最值钱的是尽快交付拿到大客户正式 PO 订单，而不是先砸重资产建厂。', resolve: '连续 2 季度稳定 PO >= 6,000 件再启动自建线评估。' }
      ],
      gaps: ['头部客户验收付款书面条款（B-11）— 账期再多 1 个月缺口立刻放大。', '外包代工厂产能锁定报价（B-12）— 决定试产阶段真实毛利。'],
      brief: {
        callTitle: '建议否决立即自建 550 万产线，改道「先外包试产」',
        rec: '建议改道 · 高确信度',
        claims: [
          { id: 'D-001', text: '自建产线第 5 月最低现金 −109.4 万，不断流把握 0.0%，良率反算至 100% 仍无解', chain: ['判断 D-001', 'What-If 程序实算（goal_seek=无解）', '冻结依据 B-01 / B-02 / B-05', '计划书原文 SRC-1'] },
          { id: 'D-002', text: '改为先外包试产可将最低现金抬升至 +466.0 万，18 月末现金达 +1,030.7 万', chain: ['判断 D-002', 'What-If 替代情景 outsource_first', '冻结依据 B-08 / B-10', '外包试产约束 B-12'] },
          { id: 'D-003', text: '客户付款条款（B-11）与代工报价（B-12）缺失，签约前必须补齐书面文件', chain: ['判断 D-003', '第 1 关缺失硬锁清单', '隔离反方止损红线', '三席会诊共识'] }
        ],
        actions: [
          '第 1–30 天：暂停 300 万设备首付，向 2 家代工厂取得正式书面产能与加工报价（B-12）。',
          '第 31–60 天：与头部客户书面敲定验收标准与预付款 / 回款账期（B-11）。',
          '第 61–90 天：以外包试产拿到首批真实回款后再重算自建回报，不提前押重注。'
        ],
        decQuestion: '是否否决立即重投 550 万自建产线，改为先轻资产外包试产跑通订单？',
        options: [
          { title: 'A · 改为先外包试产（推荐）', desc: '最低现金升至 +466.0 万，存活把握 99%，可逆试错。' },
          { title: 'B · 仍坚持立即自建产线', desc: '须自行承担第 5 月结构性断流风险（0% 把握），需先补过桥资金。' }
        ]
      }
    },

    saas: {
      ribbonTitle: 'AI / B2B SaaS 0→1 立项（600 万预算 · 24 个月）',
      question: '决策问题：600 万预算且前 6 月纯研发零收入，走自助获客 PLG 还是高客单大客户路线？',
      digest: '356f4f1f737a…（依据冻结版本 v14 · 后续引擎与专家严格只读）',
      counts: { verified: 7, conditional: 3, missing: 2 },
      basisRows: [
        { id: 'B-01', name: '立项可用预算资金', val: '600 万元', cls: 'verified', tag: '已核实 · 立项预算' },
        { id: 'B-07..09', name: '阶梯式团队固定开销', val: '≤40客 36万 / ≤120客 52万 / >120客 76万', cls: 'verified', tag: '已核实 · 编制计划' },
        { id: 'B-03', name: '上线后月新增付费客户', val: '16 家/月（7–26 区间）', cls: 'conditional', tag: '暂估黄牌 · 参与波动模拟' },
        { id: 'B-05', name: '单客户月订阅客单价', val: '3,600 元（2,200–5,400 区间）', cls: 'conditional', tag: '暂估黄牌 · 参与波动模拟' },
        { id: 'B-11', name: '真实付费转化率试点数据', val: '未提供', cls: 'missing', tag: '🔒 缺失硬锁 · 禁入正向算账' },
        { id: 'B-12', name: '大客户年度签约周期实测', val: '未提供', cls: 'missing', tag: '🔒 缺失硬锁 · 禁入正向算账' }
      ],
      evaluate: evalSaas,
      scenarios: [
        { id: 'base', name: '原计划：自助获客 PLG', mc: '24.0%', mcNote: '2,000 次波动仅 24% 不断流', altId: 'enterprise_pivot', defaults: { new_cust_per_mo: 16, arpu: 3600 } },
        { id: 'enterprise_pivot', name: '替代：高客单大客户', mc: '安全缓冲', mcNote: '最低现金稳在 +224.3 万', altId: 'base', defaults: { new_cust_per_mo: 6, arpu: 9200 } }
      ],
      challenge: '<strong>亲手验证一下：</strong>把「月新增付费客户」拖到 <strong>22 家/月</strong>，看看要卖多猛才能扛住跨过 40/120 客门槛后的团队费跃升；再点右上切「高客单大客户」看反差。',
      levers: [
        { id: 'new_cust_per_mo', label: '上线后月新增付费客户（暂估）', min: 4, max: 28, step: 1, fmt: function (v) { return Math.round(v) + ' 家/月' }, tip: 'PLG 保底红线 21.1 家/月' },
        { id: 'arpu', label: '单客户月订阅客单价（暂估）', min: 1800, max: 10000, step: 200, fmt: function (v) { return Math.round(v).toLocaleString('zh-CN') + ' 元' }, tip: '头号敏感杠杆（占风险 86%）' }
      ],
      goalSeek: { status: 'solved', title: '反向保底求解 · 获客生死线', text: '自助路线每月至少新增 21.1 家付费客户才不断流（计划书只假设了 16 家，且 24 个月从未单月转正）。' },
      redteam: {
        title: '事前验尸：为什么 MRR 一路涨到 69 万，现金却越卖越亏？',
        summary: '早期 AI 工具尝鲜月流失偏高，同时客户数跨过 40 / 120 家门槛时团队固定费阶梯跳涨（36→52→76 万/月），把新增毛利吃得一干二净，造成“收入在涨、现金穿底 −111.7 万”的增长陷阱。',
        attackDesc: '反方压力参数：首季月增腰斩至 10 家 + 定价被迫打折至 2,600 元',
        attackParams: { new_cust_per_mo: 10, arpu: 2600 },
        priorityTag: '头号风险来源：客单价定价权（占 86.4%）',
        tornado: [
          { name: '单客户月订阅客单价（B-05）', swing: '上下差 759.2 万', pct: 100 },
          { name: '上线后月新增付费客户（B-03）', swing: '上下差 334.3 万', pct: 44 },
          { name: '单客户月算力成本（B-06）', swing: '上下差 188.6 万', pct: 25 }
        ],
        kill: '上线 90 天内月流失率 > 7% 或付费转化支撑不了月增 >= 15 家时，立即冻结扩招并转向高客单试点。'
      },
      panel: [
        { seat: '财务席', stance: '反对按 PLG 提前扩招', tone: 'no', text: '不断流把握仅 24.0%，未验证自然转化前严禁跨档扩编，必须先守住 600 万现金垫。', resolve: '以种子大客户签约收入作为扩招门槛。' },
        { seat: '运营席', stance: '有条件支持大客户', tone: 'cond', text: '高客单路线现金流稳得多，但要同步盯紧定制交付人力与单客户算力成本。', resolve: '上线前测清 10 家目标客户真实算力消耗与实施边界。' },
        { seat: '市场席', stance: '支持先验 5 家种子大客', tone: 'yes', text: '0→1 阶段靠自然漏斗风险太大，先用 90 天拿下 5 家年付种子大客户最划算。', resolve: '实测大客户采购审批周期 <= 90 天（B-12）。' }
      ],
      gaps: ['真实付费转化率试点数据（B-11）— 直接决定能否摸到 21.1 家保底线。', '大客户年度签约周期实测（B-12）— 采购审批过长会拉长研发后空窗。'],
      brief: {
        callTitle: '暂缓 PLG 扩招节奏，先验证 5 家高客单种子大客户',
        rec: '有条件推进 · 中确信度',
        claims: [
          { id: 'D-001', text: 'PLG 路线因 40/120 客阶梯团队费跃升，最低现金 −111.7 万、不断流把握仅 24.0%', chain: ['判断 D-001', 'What-If 程序实算（step_tier 跃升）', '冻结依据 B-01 / B-03 / B-07..09', '计划书原文 SRC-1'] },
          { id: 'D-002', text: '高客单大客户路线将现金谷底稳在 +224.3 万，第 18 个月实现单月现金转正', chain: ['判断 D-002', 'What-If 替代情景 enterprise_pivot', '冻结依据 B-04 / B-05 / B-06', '算式链复算验证'] },
          { id: 'D-003', text: '付费转化率（B-11）与大客采购周期（B-12）缺失，定主路线前必须先低成本补测', chain: ['判断 D-003', '第 1 关缺失硬锁清单', '反方止损红线', '三席会诊共识'] }
        ],
        actions: [
          '第 1–30 天：冻结第 7 月扩招计划，上线 MVP 付费预约页实测转化率（B-11）。',
          '第 31–60 天：深度访谈 10 家目标大客户核实采购周期（B-12）与可承受月费。',
          '第 61–90 天：拿真实算力账单与首批合同回填引擎，再定 PLG 与大客投入比。'
        ],
        decQuestion: '是否暂缓 PLG 满编扩招，先用 90 天验证 5 家高客单种子大客户？',
        options: [
          { title: 'A · 先验证高客单种子路线（推荐）', desc: '守住 600 万安全垫（谷底 +224.3 万），避开阶梯人力陷阱。' },
          { title: 'B · 按原 PLG 路线满编推进', desc: '承担 24.0% 不断流把握与 24 个月未转正风险。' }
        ]
      }
    },

    chain: {
      ribbonTitle: '新消费连锁跨城扩张（450 万家底 · 24 个月）',
      question: '决策问题：450 万家底、已有 3 家成熟店，4 个月铺满 10 店，还是先试 3 家跑稳再扩？',
      digest: '6bb99692aee9…（依据冻结版本 v14 · 后续引擎与专家严格只读）',
      counts: { verified: 7, conditional: 2, missing: 2 },
      basisRows: [
        { id: 'B-01', name: '期初账上可用资金', val: '450 万元', cls: 'verified', tag: '已核实 · 账面资金' },
        { id: 'B-04', name: '单店装修与设备投入', val: '68 万元/店（56–88 万区间）', cls: 'verified', tag: '已核实 · 老店基准' },
        { id: 'B-05', name: '成熟单店月营收', val: '20.0 万元（14–25 万区间）', cls: 'conditional', tag: '暂估黄牌 · 参照本地老店' },
        { id: 'B-09', name: '新店前 2 月爬坡折算', val: '45%（新店头两月客流爬坡）', cls: 'conditional', tag: '暂估黄牌 · 爬坡滞后' },
        { id: 'B-10', name: '跨城选址人流实测', val: '未提供', cls: 'missing', tag: '🔒 缺失硬锁 · 禁入正向算账' },
        { id: 'B-11', name: '异地冷链供应链正式报价', val: '未提供', cls: 'missing', tag: '🔒 缺失硬锁 · 禁入正向算账' }
      ],
      evaluate: evalChain,
      scenarios: [
        { id: 'base', name: '原计划：4 个月铺 10 店', mc: '16.7%', mcNote: '2,000 次波动仅 16.7% 不断流', altId: 'staged_pilot', defaults: { mature_rev_per_store: 200000, capex_per_store: 680000 } },
        { id: 'staged_pilot', name: '替代：先试 3 家再扩', mc: '安全缓冲', mcNote: '最低现金稳在 +91.4 万', altId: 'base', defaults: { mature_rev_per_store: 200000, capex_per_store: 680000 } }
      ],
      challenge: '<strong>亲手验证一下：</strong>把「成熟单店月营收」往右拖过 <strong>21.4 万保底线</strong>，或直接切右上「先试 3 家再扩」，看第 4 个月的红色穿底点什么时候翻绿。',
      levers: [
        { id: 'mature_rev_per_store', label: '成熟单店月营收（暂估）', min: 130000, max: 260000, step: 5000, fmt: function (v) { return (v / 10000).toFixed(1) + ' 万' }, tip: '保底红线 21.4 万/月' },
        { id: 'capex_per_store', label: '单店装修与设备投入', min: 520000, max: 880000, step: 20000, fmt: function (v) { return (v / 10000).toFixed(0) + ' 万' }, tip: '异地常超支 15%–25%' }
      ],
      goalSeek: { status: 'solved', title: '反向保底求解 · 单店生死线', text: '若坚持 4 个月铺 10 店，单店月营收至少要做到 21.4 万才不断流（计划书按老店只写了 20 万）。' },
      redteam: {
        title: '事前验尸：为什么第 24 月账面赚 632 万，却会在第 4 个月先穿底？',
        summary: '4 个月集中连开 7 家新店，单店 68 万装修款密集流出，正好撞上新店 2 个月爬坡延迟（前期只出 45% 营收）；叠加异地装修超支 15%–25% 与新城市客流打折，不断流把握只有 16.7%。',
        attackDesc: '反方压力参数：新城市客流打 82 折（16.5 万）+ 异地装修超支至 80 万/店',
        attackParams: { mature_rev_per_store: 165000, capex_per_store: 800000 },
        priorityTag: '头号风险来源：装修总包超支（占 55.1%）',
        tornado: [
          { name: '成熟单店月营收（B-05）', swing: '上下差 404.7 万', pct: 100 },
          { name: '单店装修与设备投入（B-04）', swing: '上下差 252.0 万', pct: 62 },
          { name: '单店月固定房租人工（B-07）', swing: '上下差 99.2 万', pct: 25 }
        ],
        kill: '任一试点店装修超支 > 15% 或连续 2 个月成熟营收 < 17 万元时，立即冻结二期 4 店签租。'
      },
      panel: [
        { seat: '财务席', stance: '反对激进铺 10 店', tone: 'no', text: '单点即穿底 −20.5 万、波动不断流把握仅 16.7%，不能拿全公司现金赌点位。', resolve: '改走先试 3 家方案，并锁死装修总包价与冷链报价。' },
        { seat: '运营席', stance: '有条件支持分批试点', tone: 'cond', text: '先开 3 家让首批新店度过 2 个月爬坡并跑出正现金流，再扩后 4 家节奏才健康。', resolve: '试点满 6 个月验证爬坡周期与单店人效。' },
        { seat: '市场席', stance: '看好空间但需补测', tone: 'yes', text: '跨城品牌势能有机会，但不能直接拿本地老店流水套新城市。', resolve: '签约前完成目标商圈工作日与周末实测（B-10）。' }
      ],
      gaps: ['跨城选址人流实测（B-10）— 无法判断是否达标 21.4 万保底线。', '异地冷链供应链正式报价（B-11）— 运费吃掉 3–5% 毛利即压穿缓冲。'],
      brief: {
        callTitle: '暂缓 4 个月激进铺 10 店，先试点 3 家验证后再扩二期',
        rec: '有条件推进 · 中确信度',
        claims: [
          { id: 'D-001', text: '激进 4 个月铺开第 4 月即穿底 −20.5 万，2,000 次波动不断流把握仅 16.7%', chain: ['判断 D-001', 'What-If 程序实算（含 2 月爬坡滞后）', '冻结依据 B-01 / B-03 / B-04 / B-09', '计划书原文 SRC-1'] },
          { id: 'D-002', text: '改先试点 3 家可将最低现金抬升至 +91.4 万，单店保底线约 21.4 万/月', chain: ['判断 D-002', 'What-If 替代情景 staged_pilot', '保底反算 goal_seek=213,836', '冻结依据 B-05..07'] },
          { id: 'D-003', text: '跨城人流实测（B-10）与冷链报价（B-11）缺失，补齐前严禁签二期 4 店租约', chain: ['判断 D-003', '第 1 关缺失硬锁清单', '反方止损红线', '三席会诊共识'] }
        ],
        actions: [
          '第 1–30 天：暂停二期签租，先完成首批 3 家试点店的装修总包锁定与选址踩点（B-10）。',
          '第 31–60 天：取得异地冷链书面阶梯报价（B-11）并跟踪试点店爬坡实绩。',
          '第 61–90 天：用真实非促销流水回填引擎，确认稳过 21.4 万后再放行二期。'
        ],
        decQuestion: '是否放弃 4 个月铺满 10 店，改先试点 3 家并在验证客流与冷链后再开二期？',
        options: [
          { title: 'A · 改为先试点 3 家再扩（推荐）', desc: '最低现金升至 +91.4 万，用低成本验证新城市客流与毛利。' },
          { title: 'B · 维持 4 个月激进铺开', desc: '承担仅 16.7% 不断流把握与第 4 月资金穿底风险。' }
        ]
      }
    }
  }

  // ==================== State ====================
  var state = {
    view: 'pipeline',
    spec: 'hardtech',
    gate: 1,
    scenario: { hardtech: 'base', saas: 'base', chain: 'base' },
    levers: {
      hardtech: { yield_rate: 0.86, monthly_demand: 6200, line_fixed_opex: 260000 },
      saas: { new_cust_per_mo: 16, arpu: 3600 },
      chain: { mature_rev_per_store: 200000, capex_per_store: 680000 }
    },
    month: { hardtech: 5, saas: 24, chain: 4 },
    attacked: { hardtech: false, saas: false, chain: false },
    activeClaimIdx: 0,
    chosenOpt: { hardtech: -1, saas: -1, chain: -1 }
  }

  // ==================== Helpers ====================
  function $(id) { return document.getElementById(id) }
  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)) }
  function fmtPct(v) { return Math.round(v * 100) + '%' }
  function formatWan(v) {
    if (v === null || v === undefined || !isFinite(v)) return '—'
    return (v < 0 ? '−' : (v > 0 ? '+' : '')) + (Math.abs(v) / 10000).toFixed(1) + ' 万'
  }
  function closestBtn(t) { return (t instanceof Element) ? t.closest('button:not(:disabled)') : null }

  var toastTimer = 0
  function showToast(msg) {
    var t = $('toast')
    t.textContent = msg; t.classList.add('is-on')
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(function () { t.classList.remove('is-on') }, 2500)
  }

  // ==================== Render All Gates ====================
  function renderAll() {
    var c = CASES[state.spec]
    $('ribbonTitle').textContent = c.ribbonTitle
    all('[data-spec]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-spec') === state.spec ? 'true' : 'false')
    })
    all('[data-gate]').forEach(function (b) {
      b.setAttribute('aria-selected', Number(b.getAttribute('data-gate')) === state.gate ? 'true' : 'false')
    })
    all('[data-stage-panel]').forEach(function (p) {
      p.hidden = Number(p.getAttribute('data-stage-panel')) !== state.gate
    })

    renderGate1(c)
    renderGate2(c)
    renderGate3(c)
    renderGate4(c)
    renderGate5(c)
  }

  function renderGate1(c) {
    $('g1Question').textContent = c.question
    $('g1Counts').innerHTML =
      '<span class="b-badge b-badge--verified">● 已核实 ' + c.counts.verified + '</span>' +
      '<span class="b-badge b-badge--conditional">● 暂估黄牌 ' + c.counts.conditional + '</span>' +
      '<span class="b-badge b-badge--missing">● 缺失硬锁 ' + c.counts.missing + '</span>'
    $('g1Body').innerHTML = c.basisRows.map(function (r) {
      var trCls = r.cls === 'missing' ? 'is-missing' : (r.cls === 'conditional' ? 'is-cond' : '')
      var badgeCls = 'b-badge b-badge--' + r.cls
      return '<tr class="' + trCls + '">' +
        '<td class="b-id">' + r.id + '</td>' +
        '<td><strong>' + r.name + '</strong></td>' +
        '<td class="b-val">' + r.val + '</td>' +
        '<td><span class="' + badgeCls + '">' + r.tag + '</span></td>' +
      '</tr>'
    }).join('')
    $('g1Digest').textContent = '指纹：' + c.digest
  }

  function renderGate2(c) {
    var scId = state.scenario[state.spec]
    var scObj = c.scenarios.find(function (s) { return s.id === scId }) || c.scenarios[0]
    var params = state.levers[state.spec]
    var res = c.evaluate(params, scId)
    var altSc = c.scenarios.find(function (s) { return s.id === scObj.altId }) || c.scenarios[1]
    var altRes = c.evaluate(altSc.defaults, altSc.id)
    var mIdx = Math.min(res.horizon, Math.max(1, state.month[state.spec] || res.troughMonth))
    state.month[state.spec] = mIdx

    $('g2Headline').textContent = c.ribbonTitle
    $('g2Challenge').innerHTML = c.challenge

    // Scenario buttons
    var scBox = $('g2ScSwitch')
    scBox.textContent = ''
    c.scenarios.forEach(function (s) {
      var b = document.createElement('button')
      b.type = 'button'
      b.setAttribute('data-g2-sc', s.id)
      b.setAttribute('aria-pressed', s.id === scId ? 'true' : 'false')
      b.textContent = s.name
      scBox.appendChild(b)
    })

    // KPIs
    var danger = res.minCash < 0
    $('g2KpiMain').setAttribute('data-tone', danger ? 'danger' : 'safe')
    $('g2MinVal').textContent = formatWan(res.minCash)
    $('g2MinNote').textContent = danger
      ? (state.spec === 'hardtech' && scId === 'base' && params.yield_rate >= 0.99 ? '已拉满 100%，第 5 月依然断流！' : '第 ' + res.troughMonth + ' 月跌破 0 元红线')
      : '第 ' + res.troughMonth + ' 月触底，守住安全垫'
    $('g2EndLabel').textContent = res.endLabel
    $('g2EndVal').textContent = res.endVal
    $('g2EndNote').textContent = res.endNote
    $('g2McVal').textContent = scObj.mc
    $('g2McNote').textContent = scObj.mcNote

    // Levers
    var levBox = $('g2Levers')
    levBox.textContent = ''
    c.levers.forEach(function (l) {
      var val = params[l.id]
      var wrap = document.createElement('label')
      wrap.className = 'g2-lev'
      wrap.innerHTML =
        '<span class="g2-lev-h"><span>' + l.label + '</span><strong id="g2lv-' + l.id + '">' + l.fmt(val) + '</strong></span>' +
        '<input type="range" data-g2-lev="' + l.id + '" min="' + l.min + '" max="' + l.max + '" step="' + l.step + '" value="' + val + '">' +
        '<span class="g2-lev-s"><span>' + l.fmt(l.min) + '</span><em>' + l.tip + '</em><span>' + l.fmt(l.max) + '</span></span>'
      levBox.appendChild(wrap)
    })

    // Goal-seek box
    var gs = $('g2GoalSeek')
    gs.setAttribute('data-status', c.goalSeek.status)
    gs.innerHTML = '<strong>' + c.goalSeek.title + '</strong>' + c.goalSeek.text

    // SVG Chart
    renderMiniChart(res, altRes, mIdx)

    // Ledger rows for selected month
    var mObj = res.months[mIdx - 1]
    $('g2MonthLabel').textContent = '第 ' + mObj.m + ' 月' + (mObj.m === res.troughMonth ? '（最低谷底）' : '')
    $('g2LedgerRows').innerHTML = mObj.ledger.map(function (r) {
      return '<div class="g2-lrow' + (r.danger ? ' is-danger' : '') + '">' +
        '<span>' + r.name + '</span>' +
        '<span class="lr-expr">' + r.expr + '</span>' +
        '<span class="lr-val' + (r.neg ? ' neg' : (r.pos ? ' pos' : '')) + '">' + r.val + '</span>' +
        '<span class="b-badge b-badge--' + r.tone + '">' + r.src + '</span>' +
      '</div>'
    }).join('')
  }

  function renderMiniChart(res, altRes, selM) {
    var W = 380, H = 166, padL = 48, padR = 12, padT = 14, padB = 22, n = res.horizon
    var cur = res.months.map(function (x) { return x.cash })
    var alt = altRes.months.map(function (x) { return x.cash })
    var allV = [0].concat(cur, alt)
    var minV = Math.min.apply(null, allV), maxV = Math.max.apply(null, allV)
    var pad = Math.max(200000, (maxV - minV) * 0.1)
    minV -= pad; maxV += pad
    var span = Math.max(1, maxV - minV)
    function xFor(i) { return padL + (i / (n - 1)) * (W - padL - padR) }
    function yFor(v) { return padT + ((maxV - v) / span) * (H - padT - padB) }
    var y0 = yFor(0)
    var curPath = cur.map(function (v, i) { return (i === 0 ? 'M' : 'L') + xFor(i).toFixed(1) + ',' + yFor(v).toFixed(1) }).join(' ')
    var altPath = alt.map(function (v, i) { return (i === 0 ? 'M' : 'L') + xFor(i).toFixed(1) + ',' + yFor(v).toFixed(1) }).join(' ')

    var hits = ''
    for (var i = 0; i < n; i++) {
      var cx = xFor(i), cy = yFor(cur[i]), isSel = (i + 1) === selM
      hits += '<g class="chart-hit" data-g2-month="' + (i + 1) + '">' +
        '<rect x="' + (cx - 9).toFixed(1) + '" y="' + padT + '" width="18" height="' + (H - padT - padB) + '" fill="transparent" />' +
        (isSel ? '<line x1="' + cx.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y1="' + padT + '" y2="' + (H - padB) + '" stroke="#94a3b8" stroke-dasharray="3 3" />' : '') +
        '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (isSel ? 5 : 2.6) + '" fill="' + (cur[i] < 0 ? '#be123c' : '#1d4ed8') + '" stroke="#fff" stroke-width="1.2" />' +
      '</g>'
    }

    $('g2ChartWrap').innerHTML =
      '<svg class="cash-svg" viewBox="0 0 ' + W + ' ' + H + '">' +
        '<rect x="' + padL + '" y="' + y0.toFixed(1) + '" width="' + (W - padL - padR) + '" height="' + Math.max(0, (H - padB) - y0).toFixed(1) + '" fill="#fff1f2" opacity="0.7" />' +
        '<line x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y0.toFixed(1) + '" y2="' + y0.toFixed(1) + '" stroke="#be123c" stroke-width="1.3" stroke-dasharray="4 3" />' +
        '<text x="' + (padL - 5) + '" y="' + (y0 + 3).toFixed(1) + '" text-anchor="end" font-size="9.5" font-weight="700" fill="#be123c">0 元</text>' +
        '<text x="' + (padL - 5) + '" y="' + (padT + 4) + '" text-anchor="end" font-size="9" fill="#64748b">' + formatWan(maxV) + '</text>' +
        '<text x="' + (padL - 5) + '" y="' + (H - padB) + '" text-anchor="end" font-size="9" fill="#64748b">' + formatWan(minV) + '</text>' +
        '<path d="' + altPath + '" fill="none" stroke="#10b981" stroke-width="1.8" stroke-dasharray="4 3" />' +
        '<path d="' + curPath + '" fill="none" stroke="' + (res.minCash < 0 ? '#1d4ed8' : '#047857') + '" stroke-width="2.2" />' +
        hits +
        '<text x="' + padL + '" y="' + (H - 5) + '" font-size="9.5" fill="#64748b">第 1 月</text>' +
        '<text x="' + (W - padR) + '" y="' + (H - 5) + '" text-anchor="end" font-size="9.5" fill="#64748b">第 ' + n + ' 月</text>' +
      '</svg>'
  }

  function renderGate3(c) {
    var rt = c.redteam
    $('g3Title').textContent = rt.title
    $('g3Summary').textContent = rt.summary
    $('g3AttackDesc').textContent = rt.attackDesc
    $('g3PriorityTag').textContent = rt.priorityTag
    $('g3Kill').textContent = rt.kill

    var baseRes = c.evaluate(c.scenarios[0].defaults, 'base')
    var isHit = state.attacked[state.spec]
    var btn = $('g3RunAttack')
    btn.setAttribute('aria-pressed', isHit ? 'true' : 'false')
    btn.textContent = isHit ? '↺ 撤销反方施压（回看基准）' : '⚡ 立即回灌引擎施压'

    var rBox = $('g3AttackResult')
    rBox.classList.toggle('is-hit', isHit)
    if (isHit) {
      var atkRes = c.evaluate(rt.attackParams, 'base')
      rBox.innerHTML =
        '<span>回灌反方最坏参数后，第 ' + atkRes.troughMonth + ' 个月最低现金从 <b>' + formatWan(baseRes.minCash) + '</b> 被砸穿至：</span>' +
        '<strong>' + formatWan(atkRes.minCash) + '</strong>'
    } else {
      rBox.innerHTML =
        '<span>基准态最低现金：<b>' + formatWan(baseRes.minCash) + '</b>（点右上按钮，真把反方质疑塞回 What-If 引擎重算）</span>' +
        '<span>待施压</span>'
    }

    $('g3Tornado').innerHTML = rt.tornado.map(function (t) {
      return '<div class="t-row"><div class="t-head"><strong>' + t.name + '</strong><span>' + t.swing + '</span></div><div class="t-track"><div class="t-bar" style="width:' + t.pct + '%"></div></div></div>'
    }).join('')
  }

  function renderGate4(c) {
    $('g4PanelCards').innerHTML = c.panel.map(function (p) {
      return '<div class="p-card">' +
        '<div class="p-card-head"><span class="p-seat">' + p.seat + '</span><span class="p-stance p-stance--' + p.tone + '">' + p.stance + '</span></div>' +
        '<p>' + p.text + '</p>' +
        '<div class="p-resolve"><strong>怎么才改主意：</strong>' + p.resolve + '</div>' +
      '</div>'
    }).join('')
    $('g4Gaps').innerHTML = c.gaps.map(function (g) { return '<li>' + g + '</li>' }).join('')
  }

  function renderGate5(c) {
    var b = c.brief
    $('g5CallTitle').textContent = b.callTitle
    $('g5RecPill').textContent = b.rec

    var idx = Math.min(b.claims.length - 1, Math.max(0, state.activeClaimIdx))
    $('g5Claims').innerHTML = b.claims.map(function (cl, i) {
      return '<button type="button" class="g5-claim" data-claim-idx="' + i + '" aria-pressed="' + (i === idx ? 'true' : 'false') + '">' +
        '<span><strong>' + cl.id + '</strong>：' + cl.text + '</span>' +
        '<span class="trace-btn">' + (i === idx ? '正在溯源 ✓' : '追查证据链 🔍') + '</span>' +
      '</button>'
    }).join('')

    var active = b.claims[idx]
    $('g5TraceBox').innerHTML =
      '<strong>全链路证据溯源（' + active.id + '）— 每一步皆可点击复核，零黑盒：</strong>' +
      '<div class="g5-trace-chain">' + active.chain.map(function (step) { return '<span class="tc-pill">' + step + '</span>' }).join('<span>←</span>') + '</div>'

    $('g5Actions').innerHTML = b.actions.map(function (a) { return '<li>' + a + '</li>' }).join('')
    $('g5DecQuestion').textContent = b.decQuestion

    var chosen = state.chosenOpt[state.spec]
    $('g5Options').innerHTML = b.options.map(function (o, i) {
      return '<button type="button" class="g5-opt' + (chosen === i ? ' is-chosen' : '') + '" data-dec-opt="' + i + '">' +
        '<strong>' + o.title + (chosen === i ? '（已模拟落锤 ✓）' : '') + '</strong>' +
        '<span>' + o.desc + '</span>' +
      '</button>'
    }).join('')
  }

  // ==================== View switching & Events ====================
  function showView(v) {
    state.view = v
    $('view-pipeline').hidden = v !== 'pipeline'
    $('view-conversation').hidden = v !== 'conversation'
    all('[data-lab-view]').forEach(function (b) { b.classList.toggle('is-current', b.getAttribute('data-lab-view') === v) })
    $('mainPanel').scrollTop = 0
  }

  document.addEventListener('click', function (e) {
    if (e.target instanceof Element) {
      var hit = e.target.closest('[data-g2-month]')
      if (hit) {
        state.month[state.spec] = Number(hit.getAttribute('data-g2-month'))
        renderGate2(CASES[state.spec])
        return
      }
    }
    var btn = closestBtn(e.target)
    if (!btn) return

    var lv = btn.getAttribute('data-lab-view')
    if (lv) { showView(lv); return }

    var sp = btn.getAttribute('data-spec')
    if (sp && CASES[sp]) {
      state.spec = sp; state.activeClaimIdx = 0
      renderAll(); return
    }

    var g = btn.getAttribute('data-gate') || btn.getAttribute('data-goto-gate')
    if (g) {
      state.gate = Number(g)
      renderAll()
      $('gateStage').scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      return
    }

    var scId = btn.getAttribute('data-g2-sc')
    if (scId) {
      var sc = CASES[state.spec].scenarios.find(function (s) { return s.id === scId })
      state.scenario[state.spec] = scId
      if (sc) state.levers[state.spec] = Object.assign({}, sc.defaults)
      renderGate2(CASES[state.spec]); return
    }

    if (btn.id === 'g3RunAttack') {
      state.attacked[state.spec] = !state.attacked[state.spec]
      renderGate3(CASES[state.spec]); return
    }

    var cIdx = btn.getAttribute('data-claim-idx')
    if (cIdx !== null) {
      state.activeClaimIdx = Number(cIdx)
      renderGate5(CASES[state.spec]); return
    }

    var optIdx = btn.getAttribute('data-dec-opt')
    if (optIdx !== null) {
      state.chosenOpt[state.spec] = Number(optIdx)
      renderGate5(CASES[state.spec])
      showToast('示意：真实案件里，你的拍板会被写入不可篡改的决策留痕。')
      return
    }

    if (btn.id === 'resetPrototype') {
      state.spec = 'hardtech'; state.gate = 1; state.activeClaimIdx = 0
      state.scenario = { hardtech: 'base', saas: 'base', chain: 'base' }
      state.levers = {
        hardtech: Object.assign({}, CASES.hardtech.scenarios[0].defaults),
        saas: Object.assign({}, CASES.saas.scenarios[0].defaults),
        chain: Object.assign({}, CASES.chain.scenarios[0].defaults)
      }
      state.attacked = { hardtech: false, saas: false, chain: false }
      state.chosenOpt = { hardtech: -1, saas: -1, chain: -1 }
      renderAll(); showView('pipeline'); return
    }

    if (btn.id === 'toggleNotes') {
      var d = $('notesDrawer')
      d.hidden = !d.hidden
      btn.setAttribute('aria-expanded', d.hidden ? 'false' : 'true')
      return
    }
    if (btn.id === 'closeNotes') {
      $('notesDrawer').hidden = true
      $('toggleNotes').setAttribute('aria-expanded', 'false')
      return
    }

    switch (btn.getAttribute('data-action')) {
      case 'go-pipeline': showView('pipeline'); return
      case 'go-conversation': showView('conversation'); showToast('原型：回到原对话（默认空间与你的 DSH 默认模型已就绪）。'); return
      case 'mock-cases': showToast('原型：案件库保留原样。'); return
    }
  })

  document.addEventListener('input', function (e) {
    if (!(e.target instanceof HTMLInputElement)) return
    var levId = e.target.getAttribute('data-g2-lev')
    if (!levId) return
    state.levers[state.spec][levId] = Number(e.target.value)
    renderGate2(CASES[state.spec])
  })

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('notesDrawer').hidden) {
      $('notesDrawer').hidden = true
      $('toggleNotes').setAttribute('aria-expanded', 'false')
    }
  })

  renderAll()
  showView('pipeline')
})()
