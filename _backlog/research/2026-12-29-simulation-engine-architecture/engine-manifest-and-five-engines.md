---
topic: 2026-12-29-simulation-engine-architecture
intent: 定义「显性引擎 ID + 类 SKILL frontmatter」自说明规范、解决 R-015 预算约束的两种 DSH 发现路线（S1 vs S2）、H0 到模拟前的动态选型与改选流程，以及 5 大中小老板引擎的数学内核与正交边界。
---

# 显性引擎 ID、SKILL-Frontmatter 自说明规范与 5 大 SMB 引擎设计

---

## 1. 显性引擎 ID + 类 SKILL Frontmatter：单一事实源设计

你提出的直觉——**“每个推演引擎定义一个显性 ID，带上类似 SKILL 的 frontmatter，里面包含适用条件与流程，方便智能体选对并按步执行”**——经核查与 `vendor/dsh` 的 `ctx.skills` 体系及 Anthropic 三层渐进披露架构高度同构。

### 1.1 目录与单一事实源形态（兼容 `vitest` / `cli.mjs` / `tsc -b` / 浏览器包）
每个推演引擎以**显性稳定 kebab-case ID** 为身份，配一份人工可读的 `ENGINE.md`（YAML frontmatter + Markdown 建模流程），由拟新增于 `tools/build/` 的确定性生成器 `method-manifests.ts`（`--check` 接入 `checks/gates/pack.ts`，并纳入 `tools/build/pack.ts:collectPackInputFiles`）生成**两份受跟踪标准 `.ts` 文件**与 1 份 Lead 聚合路由 Skill，零运行时文件扫描、零浏览器 SOP 膨胀、Host/CLI/`vitest` 直跑全一致：

```text
packages/bizsim-pack/
  presets/lead/skills/sim-engines/SKILL.md   # Lead 专属静态聚合路由 Skill（由生成器校验防漂移，守 R-014/R-015）
  src/
    methods-specs/<engine-id>/ENGINE.md      # 人工维护的单一事实源（YAML frontmatter + 建模流程正文）
    shared/methods/
      primitives.ts                          # 共享单位（速率 vs 时长分离）/roundHalfAway/ceilExact/payback_kind
      manifests.generated.ts                 # [自动生成] 轻量同构路由元数据（供 Host/CLI/浏览器共用，无长 SOP）
      types.ts · registry.ts                 # SharedSimulationMethod v2 + hasStudioModelData()
      what-if.ts · multi-period-cashflow.ts
      funnel-cohort.ts · inventory-working-capital.ts · pricing-channel-mix.ts
    lib/methods/
      guides.generated.ts                    # [自动生成] Node 专属完整 ENGINE.md 流程与最小过检 JSON 骨架
      method-kit.ts                          # 共享 Basis 锚点/多策略/EPSILON 验算/MD 渲染基座
      types.ts                               # NodeSimulationMethod v2（封堵全部 20 处泄漏）
      <engine-id>.ts                         # 各引擎薄适配器 + minimalExampleJson()
```

### 1.2 `ENGINE.md` 标准 Frontmatter + 流程正文样例（以 `funnel-cohort` 为例）

```markdown
---
id: funnel-cohort
version: 1
skill_name: sim-funnel-cohort
status: core
title_zh: 投流获客与复购留存
title_en: Ad Funnel & Cohort Repurchase
boss_question_zh: 投流扣完退货到底赚不赚钱？靠复购第几个月能回本？
boss_question_en: After returns and fees, is paid acquisition truly profitable and when do cohorts pay back?
artifact_file: scenarios/funnel-cohort.json
schema_tag: bizsim-funnel-cohort/1
specimen_id: douyin-apparel-funnel
use_when:
  - 涉及抖音/小红书/美团/直通车等付费投流获客，且存在高退货率或平台扣点
  - 核心争论是“首单亏损靠后续复购/私域留存回本”是否成立（辨别虚胖 GMV vs 真利润）
avoid_when:
  - 静态单店保本或无按月留存衰减（改用 what-if）
  - 核心瓶颈是扩店 CapEx、房租人工或 3-60 期企业总现金断流（改用 multi-period-cashflow）
  - 核心瓶颈是起订量 MOQ、采购提前期与压货清仓（改用 inventory-working-capital）
required_anchors:
  - 客单价 AOV (货币/单)
  - 标称毛利率 gross_margin (0..1)
  - 退货率 return_rate (0..0.95)
  - 投流预算与获客口径 (CPC+CVR 或毛 CAC)
  - 分月留存率序列 retention_rates[]
key_formulas:
  - fc.true_net_cac.v1
  - fc.first_order_net_roas.v1
  - fc.first_order_net_profit.v1
  - fc.cac_payback_month.v1
  - fc.ltv_cac_ratio.v1
  - fc.breakeven_repeat_orders_per_buyer.v1
  - fc.cumulative_marketing_cash.v1
---

# 投流获客与复购留存推演流程（`funnel-cohort`）

## 1. 开算前依据核对（Basis 锚点）
1. 冻结统一币种与基准量级（严禁混用“万元”与“元”，遵循 `R-033`）。
2. 明确每条渠道走 `(cpc + click_to_order_cvr)` 或 `gross_cac` 二选一，缺失项写入缺口不得猜数。

## 2. 编写 `scenarios/funnel-cohort.json` 与 `scenarios/SCENARIOS.md`
- 至少包含 `base` 与 1 个对比策略（如 `high_return_stress` 或 `private_domain_lift`）；
- `SCENARIOS.md` 的 `## Scenario Matrix` 须与策略 `id` 1-to-1 对齐并写明 `trigger` 与 `human_owner`。
- 最小过检骨架由 `bizsim_methods({ action: "describe", method: "funnel-cohort" })` 实时提供。

## 3. 执行验算与门禁
- 调用 `bizsim_calc({ write: true })` 或 `./bin/bsim calc <run> --project`，禁止手抄衍生数字。
- 推进前必跑 `bizsim_check({ gate: "scenario" })` 与 `structure`；`DECISION.json` 引用 `fc.*.v1`。
```

> **架构红利**：构建时做严格静态校验——`ENGINE.md` 的 `id` / `version` / `artifact_file` / `key_formulas` / `specimen_id` 必须与 `SharedSimulationMethod`、`NodeSimulationMethod`、真实样例目录 100% 字节级一致，彻底杜绝文档与代码两张皮（呼应全局工程护栏 #2）。

---

## 2. DSH 原生暴露方式：对抗审计后锁定「强化版 S1」（附与 S2 对比）

> **对抗审计关键发现（A-06）**：在宿主 `src/index.ts` 中调用 `ctx.skills.registerProvider` 会注册进全局层（`SkillProvider.list` 不带 `scope`），导致引擎 Skill 泄漏给全部 4 个子代理（违背 `R-014`），且逃逸 `tools/evidence/surface.ts` 的 `R-015` 字节计量！因此**正式弃用宿主全局 `registerProvider`**，改用 Lead 专属静态目录 + 构建生成器防漂移：

| 对比项 | **强化版 S1（推荐定案）：1 份 Lead 静态路由 Skill + 第 8 工具 `bizsim_methods`** | **S2（备选）：5 份 Lead 静态引擎 Skill** |
|---|---|---|
| **DSH 暴露形态** | 退役旧 `presets/lead/skills/multi-period-cashflow/SKILL.md`（-179 B），在 `presets/lead/skills/` 放 1 份由 `method-manifests.ts` 同步校验的 Lead 专属静态 `sim-engines` Skill（~200 B，`description` 以 `"Use "` 开头且无未引号冒号）；配 **第 8 个只读进程内工具 `bizsim_methods({ action: 'list' \| 'describe', method })`**（预建案与案中均仅对 Lead 可见，+17 B 远在 64 B 余量内）+ `bsim methods` CLI | 在 `presets/lead/skills/` 下由生成器同步生成 5 份 `sim-<id>/SKILL.md`（每份 ~140 B），Lead 直接在 `<available_skills>` 见 5 卡并调 `skill(name="sim-funnel-cohort")` |
| **对 `R-014` / `R-015` 诚实计量** | **100% 隔离给 Lead，100% 纳入 `surface.ts` 计量**；`skillCatalogBytes` 净增仅 **+21 B**（1,874 / 2,200 B），未来扩到 10+ 引擎也不膨胀 | **100% 隔离与计量**，但净增 ~520 B（总计 ~2,373 / 2,200 B），需同步压缩现有 7 份 Skill 描述 ~200 B 或正式评审放宽上限 |
| **对 `T-034`（零读源码）效果** | 极佳：`bizsim_methods(describe)` 零子进程 1 步拿到完整流程、守恒律与最小过检 JSON 骨架，且稳定不破 KV-cache | 极佳；仍需保留 `bsim methods` 供 CLI/UI 共享 |

---

## 3. 动态选型与全生命周期流程（破解 H0 锁死与审批绕过漏洞）

```text
[工作区推演设置 _run-settings.json (保持 v: 1，simulation_method 独立于 SETTINGS_FIELDS/POSTURE_FIELDS)]
  simulation_method: "auto" (默认) | "<已注册 engine-id>"   # 去掉无意义的 "custom"
          │
          ▼
[阶段 1：Pre-Case 口袋账单问数 + H0 确认问题（start）]
  1. 实质立项先调 create_goal -> 缺核心数时走 <=3 问口袋账单问数（start Step 2）
  2. Lead 调 bizsim_methods(list)（预建案可用）按材料匹配 1 个推荐引擎并白话说明理由
  3. 用户确认 H0 -> bsim init --method <id>（若省略则读 _run-settings.json）写入【暂定】state.json#simulation
          │
          ▼
[阶段 2：整理依据（basis）—— 模拟前可纠偏 + 防偷换硬锁]
  4. 抽取 basis/basis.json 时若发现更贴合另一引擎，Lead 在【现有 basis_authorize 确认卡】一并披露改选建议（不增第 5 张卡片，守 R-017）
  5. 人类批准后严格按顺序执行（关闭审批后偷换漏洞）：
     ① 先跑 bsim method set <run> --method <new-id> --reason "<理由>"（亦暴露为 bizsim_case.method_set；
        强守卫：phase∈{intake,framed,basis} && basis_digest===null && !checkAuthorize(runDir).ok；不耗 ask_receipt）
     ② 再跑 bsim decide <run> --type basis_authorize --option approve --digest <64-hex> --note "method=<new-id>"（消耗 1 张 v14 ask_receipt）
          │
          ▼
[阶段 3：推演测算（advance --to simulated）—— 引擎正式冻结，RUN_SCHEMA_VERSION 稳守 v14]
  6. 冻结 state.json#simulation；[BizSim Case Anchor]（<=250 B）高优先级保留 method=<id> 防长 slug 截断
  7. Lead 调 bizsim_methods(describe) 拿精准流程与最小骨架 -> 写 scenarios/<artifact>.json + SCENARIOS.md
  8. 跑 bizsim_calc({ write: true }) -> bizsim_check(scenario/structure，透传 methodId 生成精准纠错提示) -> PEV / Panel / Brief
```

### 复合生意处理原则（一主多辅，杜绝双账本脑裂）
- **一个案件严格只挂 1 个主推演引擎**（对应一份 `scenarios/<artifact>.json` 与一套决定生死的交互沙盘），彻底避免两个权威账本打架（`simple-reliable-control.md`、`R-019`）。
- **次要经营维度走“辅视角”**：例如抖音电商以 `funnel-cohort` 为主引擎，备货压款风险由 `analyst(ops)` 与 `critic` 在 `work/` 中拆解并写入 `DECISION.json` 的 `kill_criteria` / `must_answer`；若老板想对次要维度单独做深度沙盘推演，在同一项目工作区新开兄弟案件（`T-006`）。
- **远期演进预留**：`funnel-cohort` 与 `inventory-working-capital` 均产出按期对齐的净贡献/现金流出序列，若未来真实 L4 案件证实单引擎不足，可平滑扩展为“主轴输出喂给现金流桥接器”。

---

## 4. 5 大中小老板引擎数学边界与防重叠矩阵

### 4.1 正交边界总表

| # | 显性 ID | 场景文件 & Schema | 老板最关心的一句话 | 独特数学轴 | 严格不做的事（防重叠红线） |
|---|---|---|---|---|---|
| **1** | `what-if` | `scenarios/model.json` (`what-if/1`) | 正常跑起来，每天卖多少单保本？静态多久回本？ | 单期稳态封闭公式 + 驱动滑块 | 不做多期爬坡、不做队列留存、不做采购提前期、不做渠道分流 |
| **2** | `multi-period-cashflow` | `scenarios/timeseries.json` (`bizsim-timeseries/1`) | 扩店/爬坡未来 3–60 期现金最低跌到哪？会不会中途断流？总投入 TCO 多少？ | 分期 P&L + CapEx + 总账 AR/AP 滞后 → 期末现金守恒 | 不拆解广告漏斗/退货率、不做 SKU MOQ/账龄、不做促销分流 |
| **3** | `funnel-cohort` | `scenarios/funnel-cohort.json` (`bizsim-funnel-cohort/1`) | 抖音/小红书/美团投流扣完退货真实 CAC 多少？靠复购第几个月回本？是不是虚胖 GMV？ | **毛→净退货漏斗 × 二维月度队列留存矩阵 `C(m, a)`** | 不算门店房租/CapEx/总资金链、不算工厂备货提前期 |
| **4** | `inventory-working-capital` | `scenarios/inventory-wc.json` (`bizsim-inventory-wc/1`) | 旺季备货 MOQ + 预付 + 交期 + 卖不掉清仓，最多压死多少资金？GMROI 划不划算？ | **实物库存守恒（期初+到货-正价-清仓=期末）+ FIFO 账龄 + 预付/尾款/应收净压款** | 不算投流转化留存、不算企业级固定开支与多店 CapEx |
| **5** | `pricing-channel-mix` | `scenarios/pricing-mix.json` (`bizsim-pricing-mix/1`) | 上美团/抖音团购抽佣 + 满减 + 老客被洗，销量得涨多少才保平不倒贴？ | **归一化单期 `SKU × 渠道` 净到手价瀑布 + 零和老客分流矩阵 + 保本增量倍数** | 不做多期资金曲线、不做留存队列、不做备货交期 |

### 4.2 新增三大引擎核心内核与会计守恒律（经对抗数学验算加固）

#### 引擎 #3：`funnel-cohort`（投流获客与复购留存）
- **核心痛点**：国内电商/直播/教培最致命幻觉——只看表面 ROAS 和 GMV，忽略 30%–55% 退货率导致**真实净 CAC 翻倍**、叠加退货逆向运费与不可二次销售货损，首单大幅失血却幻想靠复购回本。
- **关键方程（支持 `mode: "cohort_forward" | "reverse_breakeven"`，允许 `gross_margin XOR unit_cogs`）**：
  - 获客期 `m` 渠道 `c`：`gross_orders_new = (spend / cpc) * cvr`（或 `spend / gross_cac`，二选一互斥，`spend === 0` 时安全返回 `null` 获客指标）；`net_orders_new = gross_orders_new * (1 - return_rate)`；`returned_orders_new = gross_orders_new * return_rate`；**`true_net_cac = spend / net_orders_new`**；不可回收退货货损 `unit_unrecovered_cogs = (1 - return_cogs_recovery_rate) * aov * (1 - gross_margin)`（默认 `recovery = 1`）。
  - 首单净贡献：`cm_first = net_orders_new * [aov * (gross_margin - platform_fee_rate) - fulfillment_per_order] - returned_orders_new * (return_loss_per_return + unit_unrecovered_cogs)`；首单真实净利 `first_order_net_profit = cm_first - spend`。
  - 复购队列（严格要求 `retention_rates` 长度 `H` 且 `retention_rates[0] === 1`，`a ∈ [1..H-m]` 落日历月 `t = m + a`）：`repeat_gross = net_orders_new * retention_rates[a] * repeat_orders_per_active`、`repeat_net = repeat_gross * (1 - repeat_return_rate)`、`repeat_ret = repeat_gross * repeat_return_rate`，以**完全对称的毛/净退货方程**算 `cm_repeat`（严禁截断负利润复购）。
  - **严格拆清双轴**：① **单位队列轴**（参考满周期队列 `m=1`，避免右截断偏差）：输出 `cohort_ltv_horizon`、`ltv_cac_ratio`、`cac_payback_month` 与统一 `payback_kind: 'positive_from_start' | 'recovered' | 'unrecovered'`（仅 `recovered` 且后续不再跌破时 `cac_payback_month` 非空）；② **日历营销现金轴（`t=1..H`）**：输出 `cumulative_marketing_cash`、`peak_marketing_cash_dip`、`blended_mer`。
  - **倒推保本指标（无上界单数，兼容快消高频复购）**：`breakeven_repeat_orders_per_buyer = max(0, true_net_cac - cm_per_net_buyer_first) / cm_per_net_repeat_order`（若 `cm_per_net_repeat_order <= 0` 则诚实返 `null` 标不可保本）。
- **门禁守恒律（`EPSILON = 0.01`，消除多渠道辛普森悖论）**：① 日历总净 GMV == 全队列 `(m,a,c)` 净 GMV 之和；② **单格 `(m,c)`** 校验 `net_roas == gross_roas * (1 - r)` 与 `true_net_cac == gross_cac / (1 - r)`，**组合层**分别校验订单加权退货率与 GMV 加权退货率的和之比；③ 累计营销净现金 == 各期 `(cm_first + cm_repeat - spend)` 之和；④ 仅 `recovered` 时 `cac_payback_month` 非空。
- **公式 ID（`fc.*.v1`）**：`fc.true_net_cac.v1`、`fc.first_order_net_roas.v1`、`fc.blended_mer.v1`、`fc.first_order_net_profit.v1`、`fc.cac_payback_month.v1`、`fc.ltv_cac_ratio.v1`、`fc.breakeven_repeat_orders_per_buyer.v1`、`fc.cumulative_marketing_cash.v1`、`fc.peak_marketing_cash_dip.v1`。
- **浏览器只读滑块**：退货率波动（±20pp）、获客成本倍率（50%–200%）、每客复购预期单数（0–2.0 单）、毛利率/客单价微调。

#### 引擎 #4：`inventory-working-capital`（备货周转与压款）
- **核心痛点**：贸易/批零/电商/工厂老板常说“账面赚了 50 万，兜里一分没有，全压在仓库和供应商预付款里”，一旦旺季少卖三成就滞销清仓亏掉全年利润。
- **关键方程（按周 `D=7` 或月 `D=30`，`3..52` 期，全 FIFO 批次队列）**：
  - 采购下单校验精确 MOQ 守卫：`order_units === 0 || (order_units >= moq_units && (order_units - moq_units) % order_multiple_units === 0)`；当期付 `prepay_out(t)`，`t + L` 到货入 FIFO 队列尾（初始 `opening_lots: [{ units, unit_cost, initial_age_periods }]`），`t + L + K` 付尾款 `tail_out`。
  - 履约按 FIFO 队头顺序扣减 `normal_sold` 与 `clearance_sold`，精确累计每批成本得 `cogs_normal`、`cogs_clearance` 与期末存货价值 `V_inv(t)`；断货损失 `stockout_lost_margin` 仅作备忘 KPI（不冲减会计利润）。
  - **多期精确滞后应收（周粒度永不爆炸，且 `ar_days <= D` 时与 `multi-period-cashflow.ts` 逐比特一致）**：令 $q = \lfloor \text{ar\_days} / D \rfloor, f = (\text{ar\_days} \bmod D) / D$，$\text{AR}(t) = \sum_{k=0}^{q-1}\text{Rev}(t-k) + f \cdot \text{Rev}(t-q)$。
  - **逐期供应商资产负债递推**（兼容期初 `AP_0` / `Prepay_0`、$L=0$、$K=0$ 与延期滑块）：$\text{Prepay}_t = \text{Prepay}_{t-1} + \text{prepay\_out}_t - \text{prepay\_applied}_t$；$\text{AP}_t = \text{AP}_{t-1} + (R^{\text{val}}_t - \text{prepay\_applied}_t) - \text{tail\_out}_t$。
  - **带符号净流动资金占用（严禁把账期占优的负压款截断成 0）**：`net_working_capital_tied(t) = V_inv(t) + Prepay(t) + AR(t) - AP(t)`；同时输出带符号峰值 `peak_working_capital_tied` 与实际筹资缺口 `peak_capital_funding_need = max(0, peak)`；主周转指标为 **周期 GMROI（Horizon GMROI = `horizon_gross_margin / midpoint_avg_inv`）**，严禁对季节品乘 2 虚夸年化，分母为 0 严返 `null`。
- **门禁守恒律**：① 逐期实物守恒 `opening + received - normal_sold - clearance_sold === ending`；② **逐期 FIFO 价值守恒** `V_inv(t-1) + received_value(t) - cogs_normal(t) - cogs_clearance(t) === V_inv(t)`；③ 供应商付款周期守恒 `Σ prepay + Σ tail + (AP_H - AP_0) - (Prepay_H - Prepay_0) === Σ received_value`；④ 精确 MOQ 守卫与带符号净压款恒等式闭合。
- **公式 ID（`inv.*.v1`）**：`inv.peak_working_capital_tied.v1`、`inv.peak_capital_funding_need.v1`、`inv.horizon_gmroi.v1`、`inv.dio_days.v1`、`inv.ccc_days.v1`、`inv.stockout_lost_margin.v1`、`inv.ending_slow_moving_value.v1`、`inv.net_merchandise_profit.v1`。
- **浏览器只读滑块**：需求达成率（40%–120%）、预付比例（10%–70%）、交期延迟（+0..+3 期）、尾货清仓折扣（25%–75%）、可用资金红线。

#### 引擎 #5：`pricing-channel-mix`（定价促销与渠道抽佣）
- **核心痛点**：餐饮/美业/零售老板上美团 18%–22% 抽佣（含保底抽佣）或抖音 9.9 引流券时，最容易忽略**正价老客被洗到低毛利团购（分流侵蚀）**，结果订单暴涨反而白忙甚至倒贴。
- **关键方程（单期 `SKU × 渠道` 矩阵，所有比例字段统一 `*_ratio` 杜绝 100 倍量级坑）**：
  - 有向迁移边 `migrations: [{ from_sku, from_channel, to_sku, to_channel, units }]` + 防负销量守卫 `volume_lift_ratio >= -1` 且 `migrated_out <= base_units * (1 + min(0, volume_lift_ratio))`。
  - 单格净到手价瀑布（支持 `commission_base: 'pocket' | 'list'`、`min_commission_per_order` 保底抽佣、区分商家券 `merchant_coupon_per_unit` 与平台补贴）：`gross_list_rev -> -discount_leakage -> pocket_rev -> -channel_fees -> -cogs_total -> net_contribution`。
  - 有向分流侵蚀额 `cannibalization_drag = Σ q_e * (m_base(from_e) - m_post(to_e))`（正数为侵蚀损失，负数为老客升级高毛利增益）。
  - **统一精确闭式保本增量涨幅**（彻底修复原混合循环公式偏差，兼顾单品团购、原渠道涨抽佣与多 SKU 组合）：
    - 迁移后增客前缺口 $\text{Shortfall} = \text{CM}_{\text{base}} - \sum (Q_{\text{base}} + M_{\text{in}} - M_{\text{out}}) m_{\text{post}}$；
    - 增量组合单均贡献 $m_{\text{inc}} = \sum \alpha_{s,c} m_{\text{post}}(s,c)$；
    - `Shortfall <= 0` → `breakeven_status = 'already_accretive'`（`0`）；`m_inc <= 0` → `breakeven_status = 'unachievable_negative_margin'`（`null`，**越卖越亏红警**）；否则精确解 **`breakeven_volume_lift_ratio = Shortfall / (m_inc * Σ Q_base)`**（如 75 折+18% 抽佣+45% 老客分流下精确解为 **`+78.6%`**，不随用户猜的拉新率漂移）。
- **门禁守恒律**：① 单格与全盘瀑布精确守恒 `gross_list_rev - discount_leakage - channel_fees - cogs_total === net_contribution`；② 有向迁移零和且每格 `units >= 0`；③ 负边际贡献严禁输出伪保本数。
- **公式 ID（`pm.*.v1`）**：`pm.blended_net_margin.v1`、`pm.total_net_contribution.v1`、`pm.channel_fee_ratio.v1`、`pm.discount_leakage.v1`、`pm.cannibalization_drag.v1`、`pm.breakeven_volume_lift_ratio.v1`、`pm.contribution_delta_vs_base.v1`、`pm.negative_margin_cell_count.v1`。
- **浏览器只读滑块**：促销折扣力度、渠道抽佣、老客分流比例、真实拉新销量增幅。

---

## 5. 先封堵全部 20 处泄漏：真开闭 `NodeSimulationMethod` v2 接口

为确保新增引擎 #3、#4、#5 以及未来引擎 #6（如 `capacity-step-cost`、`deal-waterfall`）**零改动核心管线文件**，将以下方法统一收敛到 `NodeSimulationMethod`（由拟新增于 `packages/bizsim-pack/src/lib/methods/` 的 `method-kit.ts` 提供默认实现，全量 20 处泄漏台账见 [adversarial-audit-and-hardening.md](adversarial-audit-and-hardening.md) §4）：

| 拟新增接口方法 / 共享能力 | 消灭的硬编码泄漏 |
|---|---|
| `manifest`（`manifests.generated.ts`）+ `guides.generated.ts` | 消灭 `start/SKILL.md`、`simulate/SKILL.md`、`navigation.ts:139` 手写说明，纳入 `pack.ts` 新鲜度哈希 |
| `minimalExampleJson()` | 供给 `bizsim_methods` / `bsim methods`，根治 `T-034`（BUG-710 读源码猜格式） |
| `preflightMarkdownProjection` + `projectToMarkdown` + `renderSummaryTable` | 彻底删除 `scenario-render.ts:335, 375, 424` 的 `if (method === ...)` |
| `loadBriefLedger(runDir, state)`（支持非币种/非期数单位） | 彻底删除 `brief-crosscheck.ts:137-297` 封闭 `WhatIfLedger \| CashflowLedger` 联合类型 |
| `summarizeForPanel(runDir)` · `extractIterationMetrics(runDir, iter)` · `hasComputedOutputs(runDir)` | 彻底删除 `panel-render.ts:90`、`iteration-diff.ts:94-126`、`pack.ts:212-243` 双文件硬编码，并放宽 `IterationMetricChange.source` 支持跨引擎重跑 |
| `referencedBasisIds(runDir)` + 同构 `hasStudioModelData(studio)` + 泛化 `MethodStudioModel.conditionalRefs` | 彻底修复 `cockpit/studio.ts:220,575,740`、`cockpit/specimen.ts:146`（报 400）与 `client/contract/specimen-store.ts:38` |
| `gateHints(errors)` + `deriveGateHints(..., { methodId })` | 为 `gate-hints.ts:351` 透传 `methodId`，1 轮定位引擎字段错误 |
| `shared/methods/primitives.ts`（速率 vs 时长分离、扩充计数词表、`roundHalfAway`/`ceilExact`） | 解决 `what-if.ts:317-348` 拦死 `click/return/buyer/份` 与 `ar_days(days)` 冲突 |
