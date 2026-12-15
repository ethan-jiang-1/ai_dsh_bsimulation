(() => {
  'use strict';

  const STAGES = ['确认问题', '整理依据', '推演测算', '专家会审', '定案交付'];

  const state = {
    mode: 'v9', // 'v8' | 'v9' | 'diff'
    scenarioId: 'case_forensics',
    theme: 'light',
    rightbarOpen: true,
    rightTab: 'brief', // 'brief' | 'process'
    mainView: 'desk', // 'desk' | 'chat'
    composerDraft: '',
    composerHighlight: false,
    questionCardHidden: false,
    selectedOptIdx: 0,
    submittedAnswer: null,
    h0h2SubMode: 'h2_dossier', // 'h0_intake' | 'h2_dossier'
    intentSubMode: 'guard', // 'guard' | 'receipt'
    livenessSubMode: 'retrying', // 'running' | 'retrying' | 'interrupted'
    viewerSubMode: 'live', // 'live' | 'blank_viewer' | 'cases_preview'
    labCost: 18,
    combAxis1: 'idle',
    combAxis2: 'gate_failed',
    combAxis3: 'answered_unrecorded',
  };

  const SCENARIOS = [
    {
      id: 'case_forensics',
      navLabel: '① 截图真案(包恢复+门禁)',
      caseTitle: '游戏智能体商业模式评估',
      caseSub: 'case-game-agent-park · stress_test · schema v11 · revision 8',
      stageIdx: 3,
      dotTone: 'warn',
      chipV8: ['BizSim 未就绪', 'info'],
      chipV9: ['可原地升级 · 2 门禁待修', 'warn'],
      spec: {
        axes: '轴1 idle(5天) × 轴2 recoverable_pack_drift + gate_failed × 轴3 answered_unrecorded',
        sources: [
          'state.json + compat: agent_pack=0.6.1 → 0.6.5 (v11 在 v7..v12 支持范围)',
          '0.6.5 pev: BUG-750 子串误报已消除；实报 DISPOSITION.md 缺 ## Disposition 标题',
          'brief-core: crux[0].formula_ref="work/cash-model.py" 未命中封闭公式注册表',
          'DECISION.json:273-302: CND-1..3 critical open 必拒 adopt',
        ],
        issueMap: 'Issue 1（bin/bsim.mjs 白名单放行 accept-pack；FEEDBACK.md 进写围栏）+ Issue 2 Slice 1–2（诚实诊断与就地预填）',
      },
    },
    {
      id: 'h0_h2_composer',
      navLabel: '② 立项H0 & 六段案卷拍板',
      caseTitle: '游戏智能体商业模式评估',
      caseSub: 'case-game-agent-park · decision_review · validated · 六段完整案卷',
      stageIdx: 4,
      dotTone: 'warn',
      chipV8: ['推演未就绪 / 推荐被压底', 'warn'],
      chipV9: ['等你拍板 · 底部可直接作答', 'warn'],
      spec: {
        axes: '轴1 idle(等待输入) × 轴2 ready_with_gaps (H2 候选复核完成) × 轴3 awaiting_human',
        sources: [
          'vendor/dsh ConversationContent.tsx:203-204：composerSeat 在 DecisionView 正下方常驻共存',
          'vendor/dsh ui-user-questions：Point X 收起仅为 dismissal=hide，可随时 reveal() 展开',
          'decision-studio.tsx 补全 ValidationConditions / crux.status / crux.falsifier / gaps.impact',
          '术语收口：assessment/DECISION.json 叫「评估结论」，FINAL.md 独占「决策简报」',
        ],
        issueMap: 'Issue 2 Slice 2（六段全周期决策台 + ValidationConditions 等 4 字段 + QuestionComposer/reveal() 协同）+ Slice 3（术语分离）',
      },
    },
    {
      id: 'intent_guard',
      navLabel: '③ 意图四阶梯 & 事前提问守卫',
      caseTitle: '游戏智能体商业模式评估',
      caseSub: 'DSH userQuestions ⋈ DECISIONS.md ⋈ state.json',
      stageIdx: 3,
      dotTone: 'warn',
      chipV8: ['只记 FEEDBACK · 假决定风险', 'danger'],
      chipV9: ['DSH 意图捕获 · 守卫护栏', 'warn'],
      spec: {
        axes: '轴1 idle × 轴2 simulated/blocked × 轴3 answered_unrecorded / 事前守卫拦截',
        sources: [
          'preset.patch.yml:95-99 已启用 tool-ask-user mode: timed (600s → continued)',
          'vendor/dsh interaction/user-questions：userQuestions.{active,settled} 持久存 callId + selected',
          'egress.ts: PROTECTED_WRITE_FILES 纳管 human/FEEDBACK.md；对保留决策 ID 前缀做事前阶段/条件守卫',
          'ledger.ts: bsim decide --call-id 幂等去重，防重试写出重复 DEC-*',
        ],
        issueMap: 'Issue 1 Change 1–2（FEEDBACK 写围栏 + askPhaseGuard + call_id 幂等）+ Issue 2 Slice 1–2（只读 Join 四阶梯回执）',
      },
    },
    {
      id: 'execution_liveness',
      navLabel: '④ 活性/重试/中断(零心跳)',
      caseTitle: '游戏智能体商业模式评估',
      caseSub: 'DSH WebSocket 推送 + 内核 flock session.lock + bizsim_* 工具卡',
      stageIdx: 2,
      dotTone: 'info',
      chipV8: ['正在推进商业推演（盲猜）', 'info'],
      chipV9: ['实时推送 · 零文件心跳', 'info'],
      spec: {
        axes: '轴1 running / retrying / interrupted × 轴2 artifact_incomplete × 轴3 no_pending_ask',
        sources: [
          'vendor/dsh controller.ts & records.ts：useSessionStatus.running、ModelRetryNode、TurnErrorNode',
          'vendor/dsh session-persistence-jsonl/src/lease.ts：OS flock(2) on session.lock（SIGKILL 秒释）',
          'retry-breaker.ts：3 次策略拒绝 / 4 次工具失败熔断',
          'DecisionView 下抑制 GoalBar；对话流注册 bizsim_calc/state/check 工具卡并去重交付尾卡',
        ],
        issueMap: 'Issue 2 Slice 1（DSH 原生推送接入）+ Slice 3（GoalBar 抑制、双交付去重、bizsim_* 工具卡）',
      },
    },
    {
      id: 'adaptive_brief',
      navLabel: '⑤ 自适应 Brief & 历史复盘',
      caseTitle: '游戏智能体商业模式评估',
      caseSub: 'DSH ConversationHeader.hideChrome & DefaultConversationViews',
      stageIdx: 4,
      dotTone: 'success',
      chipV8: ['Brief 与决策台 80% 重复', 'neutral'],
      chipV9: ['按 session.blank 自适应 Brief', 'success'],
      spec: {
        axes: '活跃会话 (!session.blank) 右栏脉冲 vs 空白查看器 (session.blank) & Cases 完整案卷',
        sources: [
          'vendor/dsh ConversationHeader.tsx:15-26：session.blank=true 隐藏顶栏 Tab 与 Chip',
          'vendor/dsh DefaultConversationViews.tsx:32：blank 会话 <Views /> 返回 null，无 DecisionView',
          'brief.tsx:271 onOpenDecision 未被 cockpit-hub 传入，移除死按钮',
          'cases.tsx:91-111 Master-Detail 右侧预览区复用完整只读六段案卷',
        ],
        issueMap: 'Issue 2 Slice 3（自适应 Brief：!session.blank 脉冲 / session.blank 与 Cases 完整只读案卷）',
      },
    },
    {
      id: 'stale_combinator',
      navLabel: '⑥ 读失效冻结 & 三轴组合器',
      caseTitle: '任意案件并发状况组合验证',
      caseSub: 'store.ts 保鲜纠偏 + deriveCaseSituation() 单一派生点',
      stageIdx: 3,
      dotTone: 'warn',
      chipV8: ['多源打架 / 缓存冒充现在', 'danger'],
      chipV9: ['三轴正交组合 · 单一派生源', 'accent'],
      spec: {
        axes: '自由组合 轴1（活性/新鲜度）× 轴2（治理/门禁）× 轴3（决策阶梯）',
        sources: [
          'store.ts:228-247 + format.ts:276-289 修复：view.failure 时标 sync_stale + last_success_at 并冻结操作',
          'store.ts:122-133 补齐 projectionFingerprint（含 refusals/audit）；enhancements.tsx 补 watch 目录',
          '全端共享唯一派生函数 deriveCaseSituation()，根除 R6 / R10 跨面词表分裂',
        ],
        issueMap: 'Issue 2 Slice 1（Store 保鲜、监听补齐与 deriveCaseSituation 单一纯函数）',
      },
    },
  ];

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-visible');
    window.clearTimeout(showToast._t);
    showToast._t = window.setTimeout(() => el.classList.remove('is-visible'), 2400);
  }

  function currentScenario() {
    return SCENARIOS.find(s => s.id === state.scenarioId) || SCENARIOS[0];
  }

  function calcLabValue(cost) {
    const min = 12;
    const max = 25;
    const frac = (cost - min) / (max - min);
    const val = -65.7 + frac * (-143.7 - (-65.7));
    return `${val.toFixed(1)} 万元`;
  }

  function renderAxisStrip(axes) {
    return `<div class="axis-strip">${axes.map(a => `
      <div class="axis-pill">
        <span class="axis-k">${esc(a.k)}</span>
        <div class="axis-v"><span class="dot" data-tone="${esc(a.tone)}"></span><span>${esc(a.v)}</span></div>
        <span class="axis-sub">${esc(a.sub)}</span>
      </div>
    `).join('')}</div>`;
  }

  function renderStageRail(activeIdx) {
    return `<div class="stage-rail" aria-label="五段进度">${STAGES.map((label, idx) => {
      const cls = idx === activeIdx ? ' stage-step--active' : '';
      const tone = idx < activeIdx ? 'success' : idx === activeIdx ? 'info' : 'neutral';
      return `<span class="stage-step${cls}"><span class="dot" data-tone="${tone}"></span>${esc(label)}</span>`;
    }).join('')}</div>`;
  }

  function renderConditionsBlock() {
    return `<div class="cond-list">
      <div class="subhead">前置护栏条件（ValidationConditions · 原 decision-studio.tsx 漏渲染此块）</div>
      <div class="cond-row"><span><strong>CND-1</strong> 6 个月现金峰值 ≤70 万元（原 60 万不可达）</span><span class="tag" data-tone="danger">critical · open</span></div>
      <div class="cond-row"><span><strong>CND-2</strong> 真实团队月成本 ≤12 万元/月（替换 B-16）</span><span class="tag" data-tone="danger">critical · open</span></div>
      <div class="cond-row"><span><strong>CND-3</strong> T+2 月内取得园区书面合同覆盖 ≥50% 或 ≥30 万预付</span><span class="tag" data-tone="danger">critical · open</span></div>
      <div class="cond-row"><span><strong>CND-4/5</strong> 8 周内书面确认合规路径；首期 ≤25 人，6 周上架率 ≥15%</span><span class="tag" data-tone="warn">major · open</span></div>
    </div>`;
  }

  function renderStudioSnapshot({ showLab = true, showConditions = true, allowReco = false, compact = false } = {}) {
    return `<div class="state-card" style="padding:12px 14px;background:var(--bg-sidebar)">
      <div class="state-head">
        <strong style="font-size:12px">${allowReco ? '推演依据与方法测算' : '已有推演内容（not_ready 时完整保留，同时守住 canShowRecommendation 不泄露结论）'}</strong>
        <span class="tag tag--outline">方法：what-if v1</span>
      </div>
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-label">依据条目</div><div class="stat-value">31</div><div class="stat-detail">可用 10 · 有条件 21</div></div>
        <div class="stat-card"><div class="stat-label">公开来源</div><div class="stat-value">4</div><div class="stat-detail">可佐证 1 · 仅参照 3</div></div>
        <div class="stat-card"><div class="stat-label">推演情景</div><div class="stat-value">3</div><div class="stat-detail">base / upside / down</div></div>
        <div class="stat-card"><div class="stat-label">专家评审</div><div class="stat-value">3</div><div class="stat-detail">2 有条件 · 1 反对</div></div>
        <div class="stat-card"><div class="stat-label">研究计划</div><div class="stat-value">1 批</div><div class="stat-detail">DEC-002 已批准</div></div>
      </div>
      ${showLab ? `<div class="lab-card">
        <div class="state-head"><strong style="font-size:12px">What-If 敏感性试算</strong><span class="tag tag--outline">只读内存计算 · 不改 state.json</span></div>
        <div class="lab-body">
          <div>
            <div class="lab-slider-label"><span>团队月成本（驱动因子示例）</span><strong id="lab-cost-label">${state.labCost} 万元/月</strong></div>
            <input type="range" class="lab-slider" id="lab-cost-slider" min="12" max="25" step="1" value="${state.labCost}" />
          </div>
          <div class="lab-output"><span class="value" id="lab-cost-output">${calcLabValue(state.labCost)}</span><span class="note">6 个月现金缺口</span></div>
        </div>
      </div>` : ''}
      ${!compact ? `<div class="issue-block" data-tone="info">
        <p class="subhead">关键假设与反方补齐字段（crux.status / crux.falsifier / gaps.impact）</p>
        <ul class="plain-list">
          <li>• <strong>crux-1</strong> [<code>status: unverified</code>] 单园区月转化 ≥18 家：若 T+2 月实签 &lt;50%（<code>falsifier</code>），现金缺口将跌破硬顶。</li>
          <li>• <strong>gap-1</strong> [<code>impact: high</code>] B-16 租金与人力口径未锁定，导致基础情境与保守情境偏差 ±38 万元。</li>
        </ul>
      </div>` : ''}
      ${showConditions ? renderConditionsBlock() : ''}
    </div>`;
  }

  /* ================= 1. 截图真案 ================= */

  function renderForensicsV8() {
    return `<div class="desk-wrap">
      <div class="state-card">
        <div class="state-head">
          <div class="state-title"><span class="dot" data-tone="info"></span><strong>正在推进商业推演</strong></div>
          <span class="tag" data-tone="info">已模拟</span>
        </div>
        ${renderStageRail(3)}
        <p class="state-lead">当前推演仍在推进中…… 完成以下关键内容后将自动汇总<strong>决策简报</strong>：</p>
        <ul class="plain-list">
          <li>• 关键假设与可证伪条件</li>
        </ul>
        <div><button type="button" class="btn btn-primary" data-jump-chat="请帮我检查当前案件缺少哪些关键输入或步骤，并带我推进下一步。">把问题填进输入框</button></div>
        <details class="details-box"><summary>技术明细（原始缺失字段）</summary><p class="note" style="margin-top:6px"><code>crux[0].formula_ref — crux[0].formula_ref: must be a registered closed formula ID</code></p></details>
      </div>
    </div>`;
  }

  function renderForensicsV9() {
    return `<div class="desk-wrap">
      ${renderAxisStrip([
        { k: '轴1 · 活性与新鲜度', tone: 'neutral', v: '休眠（5 天前）', sub: 'agentAvailable=false · 2026-12-10' },
        { k: '轴2 · 治理与门禁', tone: 'warn', v: '可原地升级 · 2 门禁待修', sub: '0.6.1→0.6.5 (schema v11) · PEV/Brief' },
        { k: '轴3 · 决策阶梯', tone: 'warn', v: '阶段外意向未入账', sub: 'phase=simulated 且 CND-1..3 open' },
      ])}
      <div class="state-card">
        <div class="state-head">
          <div class="state-title"><span class="dot" data-tone="warn"></span><strong>需要确认版本兼容并修复两项校验后，才能进入评审定案</strong></div>
          <span class="tag" data-tone="warn">非用户缺输入</span>
        </div>
        ${renderStageRail(3)}
        <div class="issue-block" data-tone="danger">
          <p class="subhead">确定性诊断（仅来自 state.json + 0.6.5 门禁，绝不采信未校验 Agent 散文）</p>
          <ul class="plain-list">
            <li>1. <strong>智能体包可兼容升级</strong>：案件建于 0.6.1（schema v11，0.6.5 支持 v7..v12）；修复 <code>bin/bsim.mjs</code> 透传白名单后可直接 <code>accept-pack</code> 原地升级。</li>
            <li>2. <strong>PEV 审核待补标题（0.6.5 实报）</strong>：0.6.1 时期的 <code>BUG-750</code> 误报已消除；当前仅因 <code>DISPOSITION.md</code> 缺二级标题导致 <code>pev</code> 门禁未过。</li>
            <li>3. <strong>评估公式引用待修（推演侧）</strong>：<code>crux[0].formula_ref</code> 错填脚本路径 <code>work/cash-model.py</code>，未命中封闭公式注册表。</li>
          </ul>
        </div>
        <details class="details-box">
          <summary>历史记录附注：human/FEEDBACK.md（Agent 手工写入 · 非系统诊断）</summary>
          <ul class="plain-list" style="margin-top:6px">
            <li>• <code>09:54Z BLOCK REQUEST</code>：Agent 当时猜“宿主镜像子会话写入”，经查 <code>session.v4.jsonl.zstd</code> 与 <code>batch.ts:247</code> 证伪。</li>
            <li>• <code>10:35Z HUMAN DECISION</code>：Agent 在 <code>phase=simulated</code> 手写“采纳（≤70 万元）”，与简报 <code>ask</code>（≤60 万）冲突且被 <code>CND-1..3 critical open</code> 阻断，不具 DEC 效力。</li>
          </ul>
        </details>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button type="button" class="btn btn-accent" data-fill-inplace="请对当前案件执行 accept-pack 接受 0.6.5 包兼容，补齐 pev/a/iter-1/DISPOSITION.md 的 ## Disposition 标题，并将 crux[0].formula_ref 修正后重跑 brief 与 pev 校验。">把修复指令填入下方输入框（留在决策台）</button>
          <span class="note">直接预填常驻底部的 DSH InputBar，对照上方证据确认后发送</span>
        </div>
      </div>
      ${renderStudioSnapshot({ showLab: true, showConditions: true, allowReco: false })}
      <details class="details-box">
        <summary>状态凭据与溯源（不占六段）</summary>
        <p class="note" style="margin-top:6px"><code>run_id=case-game-agent-park · revision=8 · pack=0.6.1→0.6.5 · method=what-if@v1 · DEC-001..003</code></p>
      </details>
    </div>`;
  }

  /* ================= 2. 立项 H0 & 六段完整案卷拍板 ================= */

  function renderH0H2V8() {
    return `<div class="desk-wrap">
      <div class="state-card">
        <div class="state-head">
          <div class="state-title"><span class="dot" data-tone="info"></span><strong>v8 现状：评估结论先行堆叠，缺 H0 空态与完整决定记录</strong></div>
          <span class="tag" data-tone="info">v8 风格</span>
        </div>
        <p class="state-lead">• H0 确认阶段仍渲染空洞 0 值表格；<br>• H2 就绪时推荐结论占第一屏，但未展示 <code>ValidationConditions (CND-1..5)</code> 与 H0/Basis/H1 承诺链；<br>• 待决卡在底部，用户点按钮常被切去「对话」Tab。</p>
        <div><button type="button" class="btn btn-primary" data-jump-chat="">去对话确认（离开决策台）</button></div>
      </div>
    </div>`;
  }

  function renderH0H2V9() {
    const isH0 = state.h0h2SubMode === 'h0_intake';
    const hiddenHint = state.questionCardHidden
      ? `<button type="button" class="btn btn-accent" id="reveal-q-btn">重新唤起底部原生问答卡 (reveal)</button>`
      : `<span class="tag" data-tone="accent">↓ 下方 DSH 原生 QuestionComposer 已就位，对照本页直接点击作答</span>`;

    return `<div class="desk-wrap">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn ${isH0 ? 'btn-accent' : 'btn-ghost'}" data-h0h2-sub="h0_intake">阶段 A：H0 确认问题（不画空表 0 值）</button>
        <button type="button" class="btn ${!isH0 ? 'btn-accent' : 'btn-ghost'}" data-h0h2-sub="h2_dossier">阶段 B：H2 全周期六段案卷 + 底部同屏拍板</button>
      </div>

      ${isH0 ? `
        <div class="desk-sec">
          <div class="desk-sec-head"><div class="state-title"><span class="desk-sec-num">1 · 现在</span><strong>等你确认：问题边界与推演配置</strong></div><div>${hiddenHint}</div></div>
          ${renderStageRail(0)}
          <p class="state-lead">尚未开始推演，已提炼商业问题与三项核心未知；确认后即创建受控案件并进入「整理依据」。不渲染任何 0 条依据空表。</p>
        </div>
        <div class="desk-sec">
          <div class="desk-sec-head"><div class="state-title"><span class="desk-sec-num">5 · 你的决定</span><strong>待确认（H0 · 确认问题）</strong></div><span class="tag" data-tone="warn">当前检查点</span></div>
          <p class="note">边界预览：评估单园区试点 + 发行分成 · 深度：<code>decision_review</code> · 依据策略：允许公开基准研究。请在下方原生卡片选择是否开工。</p>
        </div>
      ` : `
        <nav class="desk-nav" aria-label="六段案卷导航">
          <a href="#sec-now">1. 现在</a>
          <a href="#sec-conclusion">2. 结论</a>
          <a href="#sec-evidence">3. 证据</a>
          <a href="#sec-against">4. 反方与缺口</a>
          <a href="#sec-decision">5. 你的决定</a>
          <a href="#sec-delivery">6. 交付</a>
        </nav>

        <section class="desk-sec" id="sec-now">
          <div class="desk-sec-head">
            <div class="state-title"><span class="desk-sec-num">1 · 现在</span><strong>等你拍板：采纳 C1 试点还是转 C2 付费小班</strong></div>
            <div>${hiddenHint}</div>
          </div>
          ${renderAxisStrip([
            { k: '轴1 · 活性', tone: 'neutral', v: '等待输入（idle）', sub: 'DSH timed 模式持续保留' },
            { k: '轴2 · 门禁', tone: 'success', v: '评估结论已通过全部门禁', sub: 'C1 PEV-C 通过 · C2 备选对照' },
            { k: '轴3 · 阶梯', tone: 'warn', v: 'awaiting_human (H2)', sub: 'DSH userQuestions.active 有 1 卡待答' },
          ])}
          ${renderStageRail(4)}
        </section>

        <section class="desk-sec" id="sec-conclusion">
          <div class="desk-sec-head">
            <div class="state-title"><span class="desk-sec-num">2 · 结论</span><strong>建议有条件推进 C1（评估结论 · 非终稿简报）</strong></div>
            <span class="tag" data-tone="warn">conditional_go · 置信度中</span>
          </div>
          <p class="state-lead">以单个园区 6 个月轻资产试点验证“培训 + 发行分成”闭环；仅当 <code>CND-1..3</code> 硬顶与预付条件锁死后启动，否则先缩容为 8–12 人小班。<strong>方法</strong>：<code>what-if v1</code>。</p>
        </section>

        <section class="desk-sec" id="sec-evidence">
          <div class="desk-sec-head"><div class="state-title"><span class="desk-sec-num">3 · 证据</span><strong>依据、来源可信度、情景、专家与试算</strong></div><span class="tag" data-tone="success">31 依据 · 4 来源</span></div>
          ${renderStudioSnapshot({ showLab: true, showConditions: false, allowReco: true, compact: true })}
        </section>

        <section class="desk-sec" id="sec-against">
          <div class="desk-sec-head"><div class="state-title"><span class="desk-sec-num">4 · 反方与缺口</span><strong>红队反方、关键假说、影响缺口与护栏条件</strong></div><span class="tag" data-tone="danger">3 critical open 条件</span></div>
          <ul class="plain-list">
            <li>• <strong>怀疑者反对（oppose）</strong>：园区 B 端回款周期常超过 4 个月，按原团队成本假设 6 个月现金缺口会突破 −140 万元。</li>
            <li>• <strong>crux-1 / gap-1</strong>：月转化率未验证（<code>status: unverified</code>），<code>falsifier</code>：T+2 月合同低于 50%。</li>
          </ul>
          ${renderConditionsBlock()}
        </section>

        <section class="desk-sec" id="sec-decision">
          <div class="desk-sec-head"><div class="state-title"><span class="desk-sec-num">5 · 你的决定</span><strong>承诺记录链与候选对比（底部原生卡片直答）</strong></div><span class="tag" data-tone="warn">待回答 H2</span></div>
          <div class="cond-row"><span><strong>候选 C1：单园区 6 个月试点（附条件）</strong> · 缺口 −49~−143 万 · PEV-C 通过</span><span class="tag" data-tone="success">PEV-C 通过</span></div>
          <div class="cond-row"><span><strong>候选 C2：8–12 人付费小班</strong> · 现金峰值 ≤15 万 · 6 周验证付费意愿</span><span class="tag" data-tone="warn">备选路线</span></div>
          <ul class="plain-list">
            <li>• <code>DEC-001</code> [已生效] 确认商业问题与 <code>decision_review</code> 边界</li>
            <li>• <code>DEC-002</code> [已生效] 批准第 1 批公开基准研究计划</li>
            <li>• <code>DEC-003</code> [已生效] 授权推演依据与可证伪红线</li>
          </ul>
        </section>

        <section class="desk-sec" id="sec-delivery">
          <div class="desk-sec-head"><div class="state-title"><span class="desk-sec-num">6 · 交付</span><strong>决策简报（FINAL.md）尚未定案生成</strong></div><span class="tag tag--outline">H2 拍板后产出</span></div>
          <p class="note">区分词表：上方第 2 段为<code>评估结论（assessment/DECISION.json）</code>；正式<code>决策简报（deliverables/FINAL.md）</code>仅在你在下方提交最终采纳决定后生成并走 <code>present</code> 发布。</p>
        </section>

        <details class="details-box">
          <summary>状态凭据与溯源（页脚附件 · 不占六段）</summary>
          <p class="note" style="margin-top:6px"><code>revision=14 · observed_at=刚刚 · method=what-if@v1 · iteration=1 · pack=0.6.5 · PEV-C=pass</code></p>
        </details>
      `}
    </div>`;
  }

  /* ================= 3. 意图四阶梯 & 事前提问守卫 ================= */

  function renderIntentV8() {
    return `<div class="desk-wrap">
      <div class="state-card">
        <div class="state-head">
          <div class="state-title"><span class="dot" data-tone="danger"></span><strong>v8 现状：Phase 错位提问不拦截，且依赖脆弱文本行</strong></div>
          <span class="tag" data-tone="danger">无事前守卫</span>
        </div>
        <ul class="plain-list">
          <li>• Lead 在 <code>phase=simulated</code> 也能直接弹出「采纳，附条件推进（Recommended）」卡片；</li>
          <li>• 用户点击确认后 CLI 落账失败，Lead 绕过写围栏把「HUMAN DECISION」写进 <code>FEEDBACK.md</code>；</li>
          <li>• 客户端全无感知，继续显示「未就绪」或互相矛盾的提示。</li>
        </ul>
      </div>
    </div>`;
  }

  function renderIntentV9() {
    const isGuard = state.intentSubMode === 'guard';
    const ans = state.submittedAnswer;
    const step2State = ans ? 'done' : (isGuard ? 'blocked' : 'warn');
    const step2Sub = ans ? `DSH userQuestions.settled (${ans.callId})` : (isGuard ? '已由 egress 事前拦截' : '请在下方原生卡点击作答试试');
    return `<div class="desk-wrap">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn ${isGuard ? 'btn-accent' : 'btn-ghost'}" data-intent-sub="guard">场景 A：阶段外 H2 事前拦截 (askPhaseGuard)</button>
        <button type="button" class="btn ${!isGuard ? 'btn-accent' : 'btn-ghost'}" data-intent-sub="receipt">场景 B：合法提问已答 · DSH 四阶梯只读回执</button>
      </div>
      ${isGuard ? `
        <div class="guard-terminal">
          <strong style="color:var(--tone-danger)">[ctx.tools.guard · 事前拦截] BIZSIM_ASK_OUT_OF_PHASE</strong>
          <div>拦截工具：<code>ask_user_question</code> · 保留检查点前缀 <code>question.id = "h2_disposition"</code></div>
          <div>拒绝原因：当前 <code>phase = "simulated"</code>（H2 仅允许在 <code>reviewed | validated</code>），且 <code>CND-1..3</code> 为 <code>critical open</code>（<code>adoptionGuardsOpen</code> 未闭环）。</div>
          <div>处置指令：先完成 <code>advance --to reviewed</code> 或先问 <code>h1_review_route</code>；普通澄清提问（非保留前缀）零负担放行，不破坏自然对话。</div>
        </div>
        <div class="callout-box">
          <div class="callout-head"><span class="callout-badge">Issue 1 · Change 2</span><span>把错消弭在工具边界，同时锁死 human/FEEDBACK.md 写围栏</span></div>
          <p><code>human/FEEDBACK.md</code> 纳入 <code>PROTECTED_WRITE_FILES</code> 后，Lead 不再可能用 <code>cat >></code> 伪造人类决定；普通澄清提问无需填写任何额外表单字段。</p>
        </div>
      ` : `
        <div class="state-card">
          <div class="state-head">
            <div class="state-title"><span class="dot" data-tone="warn"></span><strong>人类决策四阶梯（只读 Join：DSH userQuestions ⋈ DECISIONS.md ⋈ state.json）</strong></div>
            <span class="tag" data-tone="accent">零写盘 · 不可伪造</span>
          </div>
          <div class="ladder">
            <div class="ladder-step" data-state="done"><strong>1. 已提问</strong><span>tool/call · h1_review_route</span><span>call_00_YgO0Z</span></div>
            <div class="ladder-step" data-state="${step2State}"><strong>2. DSH 已捕获回答</strong><span>userQuestions.settled</span><span>${esc(step2Sub)}</span></div>
            <div class="ladder-step" data-state="warn"><strong>3. 待落账 DEC</strong><span>DECISIONS.md 尚无此项</span><span>bsim decide --call-id 幂等写入</span></div>
            <div class="ladder-step" data-state="neutral"><strong>4. 待生效</strong><span>state.revision 仍为 8</span><span>等待 advance</span></div>
          </div>
          <p class="note">${ans ? `实时演示：你刚才选择了「${esc(ans.label)}」，DSH 投影已立刻锁存该意向（不写 FEEDBACK.md）；即便页面刷新或超时也不会丢失，直到 Lead 用同一个 <code>--call-id</code> 落账 DEC。` : '请在下方 DSH 原生问答卡选中任意一项并提交回答，体验不写任何案例文件即锁存不可伪造意图回执。'}</p>
        </div>
      `}
    </div>`;
  }

  /* ================= 4. 活性/重试/中断（零心跳）+ 对话工具卡 ================= */

  function renderLivenessV8() {
    return `<div class="desk-wrap">
      <div class="state-card">
        <div class="state-head">
          <div class="state-title"><span class="dot" data-tone="info"></span><strong>v8 现状：只看 phase !== 'closed'，无重试与断点表达</strong></div>
          <span class="tag" data-tone="info">假进行中</span>
        </div>
        <p class="state-lead">无论进程正在跑、模型限流重试、还是已强杀崩溃 3 天，一律渲染「正在推进商业推演」；聊天区 <code>bizsim_calc / bizsim_state / bizsim_check</code> 暴露裸英文工具名与原始 JSON。</p>
      </div>
    </div>`;
  }

  function renderLivenessV9() {
    const sub = state.livenessSubMode;
    const axis = sub === 'running'
      ? { tone: 'info', v: 'DSH 实时推演中', sub: 'useSessionStatus.running=true · 2 子代理并发中' }
      : sub === 'retrying'
        ? { tone: 'warn', v: '模型/工具重试中 (2/3)', sub: 'DSH ModelRetryNode + retry-breaker=2/4' }
        : { tone: 'danger', v: '异常中断 (interrupted)', sub: '内核 flock 已释放 · conversationContinuation 就绪' };
    return `<div class="desk-wrap">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn ${sub === 'running' ? 'btn-accent' : 'btn-ghost'}" data-live-sub="running">推演运行中</button>
        <button type="button" class="btn ${sub === 'retrying' ? 'btn-accent' : 'btn-ghost'}" data-live-sub="retrying">重试中 (2/3)</button>
        <button type="button" class="btn ${sub === 'interrupted' ? 'btn-accent' : 'btn-ghost'}" data-live-sub="interrupted">崩溃/中断断点</button>
      </div>
      ${renderAxisStrip([
        { k: '轴1 · DSH 原生遥测', ...axis },
        { k: '轴2 · 写租约与状态', tone: 'success', v: sub === 'interrupted' ? 'session.lock 已由内核释放' : 'flock 写锁正常持有', sub: 'state.revision=14 · 已提交依据完好' },
        { k: '轴3 · 决策阶梯', tone: 'neutral', v: '无需人类操作', sub: sub === 'interrupted' ? '可从断点续跑' : '达到重试上限前不打扰' },
      ])}
      <div class="state-card">
        <div class="state-head">
          <div class="state-title"><span class="dot" data-tone="${axis.tone}"></span><strong>${esc(axis.v)}（零新状态文件 · 100% 源自 DSH 原生能力）</strong></div>
          <span class="tag" data-tone="accent">遵守 R-019</span>
        </div>
        <ul class="plain-list">
          <li>• <strong>实时活性</strong>：Gateway WebSocket 推送 <code>useSessionStatus.running</code> + <code>SessionSummary.agentAvailable</code>。</li>
          <li>• <strong>重试与熔断</strong>：<code>ModelRetryNode</code> 读 <code>llm/retry</code>（第 2/3 次、退避倒计时）+ 宿主 <code>retry-breaker.ts</code>（3 次策略拒 / 4 次工具失败熔断）。</li>
          <li>• <strong>崩溃/强杀</strong>：<code>SessionWriteLease</code> 用 OS <code>flock(2)</code> 锁 <code>session.lock</code>，<code>SIGKILL</code> 后秒级释放；冷读通过 <code>conversationContinuation</code> 从最近安全检查点续跑。</li>
        </ul>
        ${sub === 'interrupted' ? `<div><button type="button" class="btn btn-accent" data-fill-inplace="上次运行在专家会审步骤意外中断，请从最近检查点继续未完成步骤，不要重做已提交的依据与模型。">从断点继续（原地填入底部输入框）</button></div>` : ''}
      </div>
      <div class="state-card" style="background:var(--bg-sidebar)">
        <div class="state-head"><strong style="font-size:12px">切换顶部「对话」Tab 可见：bizsim_* 原生 tool.call.toolview 商业卡（Slice 3）</strong><span class="tag tag--outline">不再裸露 JSON</span></div>
        <div class="tool-cards">
          <div class="tool-card"><strong>商业试算 (bizsim_calc)</strong><span>参数：团队成本 18 万/月</span><span class="tag" data-tone="success">6 个月缺口 −101.7 万</span></div>
          <div class="tool-card"><strong>案件状态 (bizsim_state)</strong><span>读取：phase=reviewed · rev=14</span><span class="tag" data-tone="info">无阻塞 · 已同步</span></div>
          <div class="tool-card"><strong>门禁检查 (bizsim_check)</strong><span>对象：brief + pev 全门禁</span><span class="tag" data-tone="warn">2 项待修（点开明细）</span></div>
        </div>
      </div>
    </div>`;
  }

  /* ================= 5. 自适应 Brief & 历史复盘 ================= */

  function renderAdaptiveBriefV8() {
    return `<div class="desk-wrap">
      <div class="state-card">
        <div class="state-head">
          <div class="state-title"><span class="dot" data-tone="neutral"></span><strong>v8 现状：右栏 Brief 与决策台 80% 重复，但死按钮跳不过去</strong></div>
          <span class="tag tag--outline">结构冗余</span>
        </div>
        <ul class="plain-list">
          <li>• <code>brief.tsx</code> 与 <code>decision-studio.tsx</code> 重复渲染推荐、关键假设、反方与缺口；</li>
          <li>• <code>brief.tsx:271</code> 的 <code>onOpenDecision</code> 回调从未被 <code>cockpit-hub.tsx</code> 传入，是死按钮；</li>
          <li>• 反之，<code>decision-studio.tsx</code> 还比 <code>brief.tsx</code> 少渲染了 <code>ValidationConditions</code>、<code>crux.status</code> 等关键字段！</li>
        </ul>
      </div>
    </div>`;
  }

  function renderAdaptiveBriefV9() {
    const sub = state.viewerSubMode;
    return `<div class="desk-wrap">
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn ${sub === 'live' ? 'btn-accent' : 'btn-ghost'}" data-viewer-sub="live">形态 A：活跃绑定会话（右栏自动瘦成脉冲）</button>
        <button type="button" class="btn ${sub === 'blank_viewer' ? 'btn-accent' : 'btn-ghost'}" data-viewer-sub="blank_viewer">形态 B：空白历史只读查看器（DSH 隐藏 Tab → 右栏保完整）</button>
        <button type="button" class="btn ${sub === 'cases_preview' ? 'btn-accent' : 'btn-ghost'}" data-viewer-sub="cases_preview">形态 C：Cases 主从详情预览窗（完整只读案卷）</button>
      </div>
      ${sub === 'blank_viewer' ? `
        <div class="callout-box">
          <div class="callout-head"><span class="callout-badge">DSH 真实行为</span><span>当前为 session.blank = true（空白只读查看器）</span></div>
          <p>看上方：DSH <code>ConversationHeader.tsx:15-26</code> 设置 <code>hideChrome=true</code> 隐藏顶栏 Tab，<code>DefaultConversationViews.tsx:32</code> 让主画布返回 <code>null</code>。因此 <strong>UX v9 让右栏 Brief 在此模式下自动切换回完整六段只读案卷</strong>（见最右侧 315px 边栏）——历史复盘零失明。</p>
        </div>
        <div class="state-card">
          <strong style="font-size:13px">DSH 空白会话主画布（无决策台 Tab · 历史只读）</strong>
          <p class="note">因为不修改 vendor/dsh，主画布保留引导占位；完整结论、护栏条件、依据与决定记录由右侧栏 Brief 与 Cases 详情窗稳定呈现。</p>
        </div>
      ` : sub === 'cases_preview' ? `
        <div class="cases-grid">
          <div class="cases-card-list">
            <div class="cases-card-item is-active">
              <div class="state-head"><strong style="font-size:12px">游戏智能体商业模式评估</strong><span class="tag" data-tone="warn">待修门禁</span></div>
              <div class="note">stress_test · 5 天前 · v11</div>
            </div>
            <div class="cases-card-item">
              <div class="state-head"><strong style="font-size:12px">撰写 500 万融资 BP</strong><span class="tag" data-tone="success">已就绪</span></div>
              <div class="note">decision_review · 3 天前</div>
            </div>
          </div>
          <div class="cases-detail-pane">
            <div class="state-head">
              <strong style="font-size:13px">Cases Master-Detail 右侧只读预览</strong>
              <span class="tag" data-tone="accent">直接读全量只读案卷</span>
            </div>
            <p class="note">在 Cases 中浏览已结/历史案件时，无需依赖新建会话或切换 Tab，右侧预览窗直接完整展示评估结论、CND 条件、方法试算摘要与决定记录。</p>
            ${renderStudioSnapshot({ showLab: false, showConditions: true, allowReco: true })}
          </div>
        </div>
      ` : `
        <div class="callout-box">
          <div class="callout-head"><span class="callout-badge">活跃会话自适应</span><span>看最右侧「DSH 右栏 Brief」——已自动瘦身为零滚动随行脉冲</span></div>
          <p>因为顶栏确有 <code>对话 | 决策台</code>，右栏不再重复渲染 80% 表格，只保留 10 秒抬头脉冲；同时这里的主画布决策台已补回原 <code>decision-studio.tsx</code> 漏渲染的四项关键字段。</p>
        </div>
        ${renderStudioSnapshot({ showLab: true, showConditions: true, allowReco: true })}
      `}
    </div>`;
  }

  /* ================= 6. 读失效冻结 & 三轴组合器 ================= */

  function deriveSituationFromAxes(a1, a2, a3) {
    const chipMap = {
      sync_stale: ['同步中断（缓存冻结）', 'warn'],
      running: ['推演中', 'info'],
      retrying: ['重试中', 'warn'],
      interrupted: ['已中断', 'warn'],
      idle: a2 === 'ready' ? ['有条件推进', 'success'] : a2 === 'ready_with_gaps' ? ['有条件可用', 'warn'] : a2 === 'blocked' ? ['已阻塞', 'danger'] : a2 === 'gate_failed' ? ['待修门禁', 'warn'] : ['待继续', 'neutral'],
      unknown: ['状态未知', 'neutral'],
    };
    const frozen = a1 === 'sync_stale';
    let primaryAction = '无主操作（等待推演或只读浏览）';
    if (frozen) primaryAction = '冻结所有引导与拍板动作，仅保留历史快照只读对照与重试同步';
    else if (a2 === 'unrecoverable_compat') primaryAction = '禁止写入：仅可查看只读证据或新开兼容案件';
    else if (a2 === 'recoverable_pack_drift') primaryAction = '底部输入框原地预填 accept-pack 兼容升级指令';
    else if (a2 === 'blocked') primaryAction = '依据确定性门禁原因去处置阻塞（不展示未校验手记）';
    else if (a3 === 'awaiting_human') primaryAction = '直接在决策台正下方 DSH 原生 QuestionComposer 拍板';
    else if (a3 === 'answered_unrecorded') primaryAction = '展示 DSH 不可伪造 4 阶梯回执 + 引导 Lead 用同一 call_id 落账 DEC';
    else if (a2 === 'gate_failed') primaryAction = '底部输入框原地预填修复门禁指令（定位推演侧待修项）';
    else if (a1 === 'interrupted') primaryAction = '从 DSH conversationContinuation 断点继续（不重做已完成步骤）';
    return {
      chip: chipMap[a1] || ['—', 'neutral'],
      primaryAction,
      canShowReco: !frozen && (a2 === 'ready' || a2 === 'ready_with_gaps'),
      frozen,
    };
  }

  function renderCombinator() {
    const derived = deriveSituationFromAxes(state.combAxis1, state.combAxis2, state.combAxis3);
    return `<div class="desk-wrap">
      ${derived.frozen ? `<div class="sync-banner">
        <div><strong>同步中断：最后成功读取于 3 分钟前（revision 8）</strong><div class="note">已修正 store.ts / format.ts 静音掩盖故障的盲区：保留上次快照供参考，但冻结所有拍板与草稿按钮。</div></div>
        <button type="button" class="btn btn-ghost" id="retry-sync-btn">重试同步</button>
      </div>` : ''}
      <div class="combinator-controls">
        <label>轴 1 · 活性与新鲜度（DSH 推送 + Store）
          <select id="comb-a1">
            <option value="idle"${state.combAxis1 === 'idle' ? ' selected' : ''}>idle · 休眠</option>
            <option value="running"${state.combAxis1 === 'running' ? ' selected' : ''}>running · 运行中</option>
            <option value="retrying"${state.combAxis1 === 'retrying' ? ' selected' : ''}>retrying · 重试 2/3</option>
            <option value="interrupted"${state.combAxis1 === 'interrupted' ? ' selected' : ''}>interrupted · 异常中断</option>
            <option value="sync_stale"${state.combAxis1 === 'sync_stale' ? ' selected' : ''}>sync_stale · 读失效冻结</option>
            <option value="unknown"${state.combAxis1 === 'unknown' ? ' selected' : ''}>unknown · 历史日志不可达</option>
          </select>
        </label>
        <label>轴 2 · 治理与门禁（state + gates）
          <select id="comb-a2">
            <option value="gate_failed"${state.combAxis2 === 'gate_failed' ? ' selected' : ''}>gate_failed · 产物校验未过</option>
            <option value="recoverable_pack_drift"${state.combAxis2 === 'recoverable_pack_drift' ? ' selected' : ''}>recoverable_pack_drift · 可原地升级</option>
            <option value="blocked"${state.combAxis2 === 'blocked' ? ' selected' : ''}>blocked · 确定性阻塞</option>
            <option value="unrecoverable_compat"${state.combAxis2 === 'unrecoverable_compat' ? ' selected' : ''}>unrecoverable · 不支持旧 schema</option>
            <option value="ready_with_gaps"${state.combAxis2 === 'ready_with_gaps' ? ' selected' : ''}>ready_with_gaps · 有缺口可用</option>
            <option value="ready"${state.combAxis2 === 'ready' ? ' selected' : ''}>ready · 完全就绪</option>
          </select>
        </label>
        <label>轴 3 · 决策四阶梯（DSH ⋈ DEC）
          <select id="comb-a3">
            <option value="answered_unrecorded"${state.combAxis3 === 'answered_unrecorded' ? ' selected' : ''}>answered_unrecorded · DSH 已答待落账</option>
            <option value="awaiting_human"${state.combAxis3 === 'awaiting_human' ? ' selected' : ''}>awaiting_human · 原生卡待答</option>
            <option value="recorded_pending_advance"${state.combAxis3 === 'recorded_pending_advance' ? ' selected' : ''}>recorded_pending · DEC 已记待推进</option>
            <option value="applied"${state.combAxis3 === 'applied' ? ' selected' : ''}>applied · 已生效</option>
            <option value="no_pending_ask"${state.combAxis3 === 'no_pending_ask' ? ' selected' : ''}>no_pending_ask · 无待决</option>
          </select>
        </label>
      </div>
      <div class="state-card">
        <div class="state-head">
          <div class="state-title"><span class="dot" data-tone="${derived.chip[1]}"></span><strong>单一纯函数 deriveCaseSituation() 跨面同源输出</strong></div>
          <span class="tag" data-tone="${derived.chip[1]}">${esc(derived.chip[0])}</span>
        </div>
        <ul class="plain-list">
          <li>• <strong>顶栏 Chip / Cases 圆点 / Dock</strong>：统一输出 <code>${esc(derived.chip[0])}</code></li>
          <li>• <strong>评估结论推荐开放开关 (<code>canShowRecommendation</code>)</strong>：<code>${derived.canShowReco ? 'true（允许展示评估推荐与置信度）' : 'false（强制屏蔽评估推荐，防止泄露未校验或过期结论）'}</code></li>
          <li>• <strong>唯一主操作去向</strong>：<strong>${esc(derived.primaryAction)}</strong></li>
        </ul>
      </div>
    </div>`;
  }

  function renderV8For(sc) {
    if (sc.id === 'case_forensics') return renderForensicsV8();
    if (sc.id === 'h0_h2_composer') return renderH0H2V8();
    if (sc.id === 'intent_guard') return renderIntentV8();
    if (sc.id === 'execution_liveness') return renderLivenessV8();
    if (sc.id === 'adaptive_brief') return renderAdaptiveBriefV8();
    return renderForensicsV8();
  }

  function renderV9For(sc) {
    if (sc.id === 'case_forensics') return renderForensicsV9();
    if (sc.id === 'h0_h2_composer') return renderH0H2V9();
    if (sc.id === 'intent_guard') return renderIntentV9();
    if (sc.id === 'execution_liveness') return renderLivenessV9();
    if (sc.id === 'adaptive_brief') return renderAdaptiveBriefV9();
    return renderCombinator();
  }

  function renderMainContent(sc) {
    if (state.mainView === 'chat') {
      return `<div class="desk-wrap">
        <div class="state-card">
          <strong style="font-size:13px">对话视图（按时间顺序工作）</strong>
          <p class="note">在此视图下按时间顺序呈现对话记录、<code>bizsim_calc / bizsim_state / bizsim_check</code> 专用商业工具卡，以及去重后的单张 <code>FINAL.md</code> 交付卡。</p>
          ${state.composerDraft ? `<div class="callout-box"><div class="callout-head"><span class="callout-badge">已填充草稿</span></div><p>${esc(state.composerDraft)}</p></div>` : ''}
        </div>
      </div>`;
    }

    if (state.mode === 'diff') {
      if (sc.id === 'stale_combinator') return renderCombinator();
      return `<div class="diff-columns">
        <div class="diff-col diff-col--v8">
          <div class="diff-col-head"><span>v8 现状（拆补前）</span><span class="tag" data-tone="${sc.chipV8[1]}">${esc(sc.chipV8[0])}</span></div>
          ${renderV8For(sc)}
        </div>
        <div class="diff-col diff-col--v9">
          <div class="diff-col-head"><span>UX v9 定稿方案</span><span class="tag" data-tone="${sc.chipV9[1]}">${esc(sc.chipV9[0])}</span></div>
          ${renderV9For(sc)}
        </div>
      </div>`;
    }

    return state.mode === 'v8' ? renderV8For(sc) : renderV9For(sc);
  }

  function renderComposerSeat(sc) {
    const showQuestionCard = !state.questionCardHidden && state.mode !== 'v8' && (
      sc.id === 'h0_h2_composer' ||
      (sc.id === 'intent_guard' && state.intentSubMode === 'receipt')
    );
    const showGoalBar = sc.id === 'execution_liveness';
    const frozen = sc.id === 'stale_combinator' && state.combAxis1 === 'sync_stale';

    const opts = sc.id === 'intent_guard'
      ? [
        { label: '路线 finalize · 按当前评估结论进入定案', hint: '进入 H2 最终采纳/停止选择（需先满足前置审核）。' },
        { label: '路线 stop · 停止当前试点路线', hint: '留在 reviewed 并停止后续交付。' },
      ]
      : sc.id === 'h0_h2_composer' && state.h0h2SubMode === 'h0_intake'
        ? [
          { label: '确认开工 · 建立正式推演案件', hint: '按当前边界、decision_review 深度与公开基准研究建案。' },
          { label: '暂不开工 · 先补充缺口材料', hint: '留在沟通阶段，不创建案件。' },
        ]
        : [
          { label: '采纳 C1 · 单园区 6 个月试点（附条件）', hint: '仅当 CND-1..3 硬顶与预付条件锁死后启动。' },
          { label: '转投 C2 · 8–12 人付费小班', hint: '先以 ≤15 万元验证市场支付意愿。' },
        ];

    const cardHeader = sc.id === 'intent_guard'
      ? '确认评审路线（h1_review_route）'
      : sc.id === 'h0_h2_composer' && state.h0h2SubMode === 'h0_intake'
        ? '确认立项边界（h0_frame）'
        : '最终去留拍板（h2_disposition）';

    return `<div class="dsh-composer-seat">
      <div class="seat-badge-row">
        <span><span class="seat-badge">DSH 粘性底栏 composerSeat</span>（切换「对话 ↔ 决策台」始终常驻页面正下方）</span>
        <span>${state.mainView === 'desk' ? 'CaseProgressDock 已在决策台自动收起' : 'CaseProgressDock 显示中'}</span>
      </div>
      ${showGoalBar ? `<div class="dsh-goal-bar">
        <span><strong>DSH ui-goal · GoalBar</strong>：<code>active</code> · 完成 BizSim 推演与交付</span>
        <span class="tag" data-tone="accent">${state.mode === 'v8' ? 'v8：在决策台依然滞留占用高度' : 'v9：DecisionView 下收拢且停轮交由门禁'}</span>
      </div>` : ''}
      ${state.mainView === 'chat' ? `<div class="dsh-dock-bar">
        <span><strong>CaseProgressDock</strong> · ${esc(sc.chipV9[0])}</span>
        <span class="note">5 段：确认 · 依据 · 推演 · 会审 · 交付</span>
      </div>` : ''}
      ${showQuestionCard ? `<div class="dsh-question-card">
        <div class="dsh-question-head">
          <div class="dsh-q-title"><span class="tag" data-tone="warn">DSH 原生 QuestionComposer</span><span>${esc(cardHeader)}</span></div>
          <button type="button" class="btn btn-ghost" id="hide-q-btn" title="DSH dismissal='hide'，收起不丢请求">✕ 收起</button>
        </div>
        <div class="dsh-q-opts">${opts.map((o, i) => `
          <button type="button" class="dsh-q-opt${state.selectedOptIdx === i ? ' is-chosen' : ''}" data-q-opt="${i}">
            <div><strong>${esc(o.label)}</strong><span>${esc(o.hint)}</span></div>
            <span class="tag ${state.selectedOptIdx === i ? '' : 'tag--outline'}" data-tone="${state.selectedOptIdx === i ? 'info' : 'neutral'}">${state.selectedOptIdx === i ? '已选' : '选择'}</span>
          </button>
        `).join('')}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span class="note">mode: timed (600s → continued) · 自动记录进 DSH userQuestions 投影</span>
          <button type="button" class="btn btn-primary" id="submit-q-btn">提交回答（写入 DSH 投影）</button>
        </div>
      </div>` : `
        <div class="dsh-input-box${state.composerHighlight ? ' is-highlighted' : ''}">
          <textarea id="composer-input" ${frozen ? 'disabled' : ''} placeholder="${frozen ? '同步中断：为防止基于过期数据误决策，已冻结发送…' : 'DSH 原生 InputBar（可留在决策台直接发送修复/续跑指令）…'}">${esc(state.composerDraft)}</textarea>
          <button type="button" class="btn btn-primary" id="send-btn" ${frozen ? 'disabled' : ''}>发送</button>
        </div>
      `}
    </div>`;
  }

  function renderRightbar(sc) {
    const rb = document.getElementById('app-rightbar');
    if (!rb) return;
    rb.classList.toggle('is-hidden', !state.rightbarOpen);
    if (!state.rightbarOpen) return;

    const isBlank = sc.id === 'adaptive_brief' && state.viewerSubMode === 'blank_viewer' && state.mode !== 'v8';
    const content = state.rightTab === 'process'
      ? `<div class="pulse-card">
          <div class="state-head"><strong style="font-size:12px">Process · 审计时间线</strong><span class="tag tag--outline">不重复 Brief 内容</span></div>
          <p class="note">• 8 阶段进度轨（含异常置顶）<br>• 折叠技术门禁明细（<code>logs/checks.md</code>）<br>• 专家席位独立结论与 PEV-C 摘要<br>• <code>DEC-*</code> 历史账本与子代理树链接</p>
        </div>`
      : isBlank
        ? `<div class="pulse-card" style="border-color:var(--accent-border)">
            <div class="state-head"><strong style="font-size:12px">自适应 Brief：完整只读案卷</strong><span class="tag" data-tone="accent">session.blank 回退</span></div>
            <p class="note">空白历史查看器下主画布无「决策台」Tab，右栏自动恢复完整评估结论、护栏条件、反方与缺口：</p>
            <div class="cond-row"><span><strong>结论</strong>：有条件推进（置信度中）</span><span class="tag" data-tone="warn">conditional_go</span></div>
            <div class="cond-row"><span><strong>CND-1..3</strong>：关键条件 3 项未闭环</span><span class="tag" data-tone="danger">open</span></div>
            <div class="cond-row"><span><strong>反方</strong>：怀疑者建议先做 8–12 人小班</span></div>
            <div class="cond-row"><span><strong>依据/来源</strong>：31 依据 · 4 来源 · 3 情景</span></div>
          </div>`
        : `<div class="pulse-card" style="border-color:var(--accent-border)">
            <div class="state-head"><strong style="font-size:12px">${state.mode === 'v8' ? 'v8：完整重绘 Brief（重复）' : '随行脉冲（Executive Pulse）'}</strong><span class="tag" data-tone="accent">${state.mode === 'v8' ? '与决策台重叠 80%' : '零滚动抬头信号'}</span></div>
            <p class="note">${state.mode === 'v8' ? '旧版在右栏完整渲染结论/假说/反方/问答题，另有死按钮 onOpenDecision。' : '当前活会话顶栏已有「决策台」Tab，右栏收敛为 10 秒脉冲：'}</p>
            <div class="pulse-kpis">
              <div class="pulse-kpi"><span>当前处境</span><strong>${esc(sc.chipV9[0])}</strong></div>
              <div class="pulse-kpi"><span>头号硬顶</span><strong>−65.7~−143.7 万</strong></div>
            </div>
            <div class="cond-row"><span>深度依据、敏感性试算与全部护栏条件见主画布「决策台」Tab</span></div>
          </div>`;

    rb.innerHTML = `<div class="rb-head">
      <div class="rb-seg">
        <button type="button" class="rb-tab${state.rightTab === 'brief' ? ' is-active' : ''}" data-rb-tab="brief">简报 (Brief)</button>
        <button type="button" class="rb-tab${state.rightTab === 'process' ? ' is-active' : ''}" data-rb-tab="process">过程 (Process)</button>
      </div>
      <span class="note">315px</span>
    </div>
    <div class="rb-body">${content}</div>`;
  }

  function renderMain(sc) {
    const main = document.getElementById('app-main');
    if (!main) return;
    const isBlankChromeHidden = sc.id === 'adaptive_brief' && state.viewerSubMode === 'blank_viewer' && state.mode !== 'v8';
    const chip = state.mode === 'v8' ? sc.chipV8 : sc.chipV9;

    main.innerHTML = `
      <header class="app-head${isBlankChromeHidden ? ' is-blank-hidden' : ''}">
        <div class="app-title">${esc(sc.caseTitle)}<span class="app-sub">${esc(sc.caseSub)}</span></div>
        <div class="app-head-right">
          ${isBlankChromeHidden
            ? '<span class="tag" data-tone="danger">DSH hideChrome=true（空白查看器无 Header Chip）</span>'
            : `<span class="head-chip"><span class="dot" data-tone="${esc(chip[1])}"></span><strong>BizSim</strong><span>${esc(chip[0])}</span></span>`}
        </div>
      </header>
      ${isBlankChromeHidden
        ? `<div class="app-tabs"><span class="note" style="color:var(--tone-danger);font-weight:600">ConversationHeader.tsx:15-26 — 空白只读会话下，DSH 整条隐藏「对话 | 决策台」Tab 栏</span></div>`
        : `<nav class="app-tabs" aria-label="DSH conversation.view">
            <div class="app-tabs-left">
              <button type="button" class="app-tab${state.mainView === 'chat' ? ' is-active' : ''}" data-main-tab="chat">对话</button>
              <button type="button" class="app-tab${state.mainView === 'desk' ? ' is-active' : ''}" data-main-tab="desk">决策台 (DecisionView)</button>
            </div>
            <span class="tabs-meta">当前模式：${state.mode === 'v8' ? 'v8 现状' : state.mode === 'diff' ? 'v8 / v9 并排对照' : 'UX v9 定稿方案'}</span>
          </nav>`}
      <div class="app-scrollport" id="app-scrollport">
        <div class="app-views">${renderMainContent(sc)}</div>
        ${renderComposerSeat(sc)}
      </div>
    `;
  }

  function renderNotes(sc) {
    const notes = document.getElementById('notes-body');
    if (!notes) return;
    notes.innerHTML = `
      <section class="note-block note-block--accent">
        <p class="note-title" style="color:var(--accent-ink)">三轴状态坐标（deriveCaseSituation）</p>
        <p class="note-text">${esc(sc.spec.axes)}</p>
      </section>
      <section class="note-block">
        <p class="note-title">真实源码 / DSH 机制与取证依据</p>
        <ul class="code-list">${sc.spec.sources.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      </section>
      <section class="note-block">
        <p class="note-title">晋升 Issue 与变更切片映射</p>
        <p class="note-text">${esc(sc.spec.issueMap)}</p>
      </section>
    `;
  }

  function renderControls() {
    for (const btn of document.querySelectorAll('#mode-bar .seg-btn')) {
      btn.classList.toggle('is-active', btn.dataset.mode === state.mode);
    }
    const bar = document.getElementById('scenario-bar');
    if (bar) {
      bar.innerHTML = SCENARIOS.map(s =>
        `<button type="button" class="scenario-btn${s.id === state.scenarioId ? ' is-active' : ''}" data-scenario="${esc(s.id)}">${esc(s.navLabel)}</button>`
      ).join('');
    }
    const rbBtn = document.getElementById('rightbar-toggle');
    if (rbBtn) {
      rbBtn.textContent = state.rightbarOpen ? '右栏 Brief: 开' : '右栏 Brief: 关';
      rbBtn.classList.toggle('is-on', state.rightbarOpen);
    }
    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) themeBtn.textContent = state.theme === 'light' ? '切换暗色' : '切换亮色';
    const dot = document.getElementById('case-dot');
    if (dot) dot.dataset.tone = currentScenario().dotTone;
  }

  function renderAll() {
    const sc = currentScenario();
    document.body.dataset.mode = state.mode;
    document.body.dataset.theme = state.theme;
    renderControls();
    renderMain(sc);
    renderRightbar(sc);
    renderNotes(sc);
  }

  document.addEventListener('click', (event) => {
    const modeBtn = event.target.closest('#mode-bar [data-mode]');
    if (modeBtn) {
      state.mode = modeBtn.dataset.mode;
      renderAll();
      return;
    }
    const scBtn = event.target.closest('#scenario-bar [data-scenario]');
    if (scBtn) {
      state.scenarioId = scBtn.dataset.scenario;
      state.mainView = 'desk';
      state.composerHighlight = false;
      state.questionCardHidden = false;
      renderAll();
      return;
    }
    if (event.target.closest('#rightbar-toggle')) {
      state.rightbarOpen = !state.rightbarOpen;
      renderAll();
      return;
    }
    if (event.target.closest('#theme-toggle')) {
      state.theme = state.theme === 'light' ? 'dark' : 'light';
      renderAll();
      return;
    }
    const mainTab = event.target.closest('[data-main-tab]');
    if (mainTab) {
      state.mainView = mainTab.dataset.mainTab;
      renderAll();
      return;
    }
    const rbTab = event.target.closest('[data-rb-tab]');
    if (rbTab) {
      state.rightTab = rbTab.dataset.rbTab;
      renderAll();
      return;
    }
    const fillInplace = event.target.closest('[data-fill-inplace]');
    if (fillInplace) {
      state.composerDraft = fillInplace.dataset.fillInplace;
      state.composerHighlight = true;
      state.questionCardHidden = true;
      renderAll();
      showToast('UX v9：已就地预填下方 DSH InputBar（保留决策台阅读上下文）');
      return;
    }
    const jumpChat = event.target.closest('[data-jump-chat]');
    if (jumpChat) {
      if (jumpChat.dataset.jumpChat) state.composerDraft = jumpChat.dataset.jumpChat;
      state.mainView = 'chat';
      renderAll();
      showToast('v8 行为：强制切离决策台跳去了对话 Tab');
      return;
    }
    if (event.target.closest('#hide-q-btn')) {
      state.questionCardHidden = true;
      renderAll();
      showToast('DSH dismissal="hide"：问答卡已收起，请求持续保留');
      return;
    }
    if (event.target.closest('#reveal-q-btn')) {
      state.questionCardHidden = false;
      renderAll();
      showToast('调用 ctx.userQuestionPanels.reveal()：在底部原地重新展开');
      return;
    }
    const qOpt = event.target.closest('[data-q-opt]');
    if (qOpt) {
      state.selectedOptIdx = Number(qOpt.dataset.qOpt);
      renderAll();
      return;
    }
    if (event.target.closest('#submit-q-btn')) {
      state.submittedAnswer = {
        callId: 'call_00_YgO0Z',
        label: state.selectedOptIdx === 0 ? '确认/采纳首选路线' : '改选备选/停止',
      };
      state.questionCardHidden = true;
      renderAll();
      showToast('回答已锁存进 DSH userQuestions.settled，意图四阶梯已更新');
      return;
    }
    const h0h2Sub = event.target.closest('[data-h0h2-sub]');
    if (h0h2Sub) {
      state.h0h2SubMode = h0h2Sub.dataset.h0h2Sub;
      state.questionCardHidden = false;
      renderAll();
      return;
    }
    const intentSub = event.target.closest('[data-intent-sub]');
    if (intentSub) {
      state.intentSubMode = intentSub.dataset.intentSub;
      state.questionCardHidden = false;
      renderAll();
      return;
    }
    const liveSub = event.target.closest('[data-live-sub]');
    if (liveSub) {
      state.livenessSubMode = liveSub.dataset.liveSub;
      renderAll();
      return;
    }
    const viewerSub = event.target.closest('[data-viewer-sub]');
    if (viewerSub) {
      state.viewerSubMode = viewerSub.dataset.viewerSub;
      renderAll();
      return;
    }
    if (event.target.closest('#nav-cases-btn')) {
      state.scenarioId = 'adaptive_brief';
      state.viewerSubMode = 'cases_preview';
      state.mainView = 'desk';
      renderAll();
      showToast('已切换至 Cases 主从预览模式');
      return;
    }
    if (event.target.closest('#nav-new-session')) {
      state.scenarioId = 'h0_h2_composer';
      state.h0h2SubMode = 'h0_intake';
      state.mainView = 'desk';
      renderAll();
      showToast('已模拟新建案件 · H0 确认问题形态');
      return;
    }
    if (event.target.closest('#retry-sync-btn')) {
      state.combAxis1 = 'idle';
      renderAll();
      showToast('同步已恢复 · 解除操作冻结');
      return;
    }
    if (event.target.closest('#send-btn')) {
      showToast('UX v9 定稿原型：仅演示去向，不写入案件或调用模型');
    }
  });

  document.addEventListener('input', (event) => {
    if (event.target.id === 'lab-cost-slider') {
      state.labCost = Number(event.target.value);
      const label = document.getElementById('lab-cost-label');
      const out = document.getElementById('lab-cost-output');
      if (label) label.textContent = `${state.labCost} 万元/月`;
      if (out) out.textContent = calcLabValue(state.labCost);
    }
    if (event.target.id === 'composer-input') {
      state.composerDraft = event.target.value;
    }
  });

  document.addEventListener('change', (event) => {
    if (event.target.id === 'comb-a1') { state.combAxis1 = event.target.value; renderAll(); }
    if (event.target.id === 'comb-a2') { state.combAxis2 = event.target.value; renderAll(); }
    if (event.target.id === 'comb-a3') { state.combAxis3 = event.target.value; renderAll(); }
  });

  renderAll();
})();
