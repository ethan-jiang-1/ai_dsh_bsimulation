---
status: 待落地
opened: 2026-12-29
type: Feature
---

# Issue: 投流获客与复购留存引擎（funnel-cohort）与少数据口袋账单问数（Phase 1）

> 来源研究：[2026-12-29-simulation-engine-architecture](../research/2026-12-29-simulation-engine-architecture/README.md)（[引擎规范与五引擎设计](../research/2026-12-29-simulation-engine-architecture/engine-manifest-and-five-engines.md) · [少数据口袋账单问数与降级](../research/2026-12-29-simulation-engine-architecture/missing-data-elicitation.md) · [三路独立对抗审计台账](../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md)）

## 问题与期望结果

国内中小老板（抖音/小红书/直通车投流 + 私域/会员/教培复购）面临两大高频痛点：
1. **“表面 ROAS 很好看，高退货后首单直亏、复购能否救回来算不清”**：现有 `what-if` 无法按月叠加老客复购队列，`multi-period-cashflow` 的营收靠手填而非由「投放→点击→转化→退货损耗→月度留存复购」机械推演；同时原设计存在多渠道辛普森悖论、复购退货基数错位、右截断队列偏差与复购率 `>100%` 误判等财务数学暗雷；
2. **“老板手头没精细报表，一问留存/CAC 就把人问跑”**：现有开案直接要求齐备的精细数值，缺少把行业黑话翻译成微信/抖音后台“口袋账单”的引导问数、缺数据时的“倒推保本红线”模式，以及红/黄/绿灯优雅降级梯子。

**期望结果（Phase 1 首个新引擎闭环 + 少数据问数体系）**：
1. **验证“零改动核心管线即插新引擎”并落地引擎 #3 `funnel-cohort`（`bizsim-funnel-cohort/1`）**：
   - 复用 Phase 0A 的 `method-kit.ts` 与 `primitives.ts`，实现共享纯数学内核与 Node 计算/门禁，工件为 `scenarios/funnel.json` + `scenarios/SCENARIOS.md`；
   - **双轴严格分离**：① 单位队列轴（以参考队列 `m=1` 追踪完整生命周期 `0..H-1`，消灭右截断偏差；统一 `payback_kind: 'recovered' | 'positive_from_start' | 'unrecovered'`，非 `recovered` 时严格 `cac_payback_month === null`）；② 日历营销现金轴（逐月累加全部活跃队列的真实营销现金流入与投放支出）；
   - **多渠道双层守恒（防辛普森悖论）**：单格 `(m, c)` 校验精确单渠道恒等式，组合汇总按“和之比”显式区分订单退货率 `blended_order_return_rate`（对应 `true_net_cac`）与 GMV 退货率 `blended_gmv_return_rate`（对应 `first_order_net_roas`）；
   - **精确复购退货与货损**：拆清 `repeat_gross` → `repeat_net` / `repeat_ret`，显式纳入 `return_cogs_recovery_rate ∈ [0,1]`，支持 `fc.first_order_net_profit.v1` 与无上界倒推指标 `fc.breakeven_repeat_orders_per_buyer.v1`（每净客需复购净单数，支持 `mode: 'reverse_breakeven'` + 元数据指针 `solved_for_basis_ref` 校验目标 `B-*` 确为 `missing`，绝不把 `missing`/`blocked` 项塞进 `eligibleBasisForCalc`）；
   - 产出 `ENGINE.md`（同步重跑生成器）、过全量 14 道门禁的真样例 `douyin-apparel-funnel`，并基于 `chart-kit.tsx` 与 `bizsim.studio.lab` 交付 ~220 行双语 `FunnelCohortLab`（表面 GMV→真利润瀑布 + 单客累计贡献 vs 净 CAC 交叉回本线 + 留存热力条 + 倒推红线徽章）。
2. **落地少数据「口袋账单问数 + 倒推保本 + 红黄绿灯降级」协议**：
   - 在 `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` Step 2（`create_goal` 之后、H0 之前）落地 ≤3 问口袋账单 Pre-Case Triage；严格遵循 DSH `QuestionComposer` 单选自动跳题机制，单选选项仅放非输入项（如「先按行业保守档暂估（标黄牌）」/「我真不知道 → 直接倒推保本红线」），粗数与流水引导用户在内置 `InlineAnswerRow` 自由填写；
   - 合法接入既有 `gates/basis.ts:123` 与 `gates/sources.ts:55`：`route_or_revisit` 使用 `human_now: verify against reverse_breakeven threshold`（`## Coverage` 保持 `human_now`）；行业保守暂估登记独立 `SRC-N`（`kind: 'model_inference' | 'human_statement'`、`readiness: 'reference_only'`、`sha256: 'not_available'`）并沿公式输入 DAG 精准透传 `conditional_refs`；倒推场景在 `DECISION.json#gaps[]` 标记 `critical: true`（`ready_with_gaps` 合法过 `checkBrief`），`change[].current` 使用 `"unknown (missing in basis)"` 避开占位符拦截；
   - 明确绿灯（实数齐备→全量模拟）/ 黄灯（缺 1–2 个后验项→`reverse_breakeven` 倒推或标黄暂估）/ 红灯（核心底座全缺→退回 `what-if` 最小保本账或明确停损补数）三级降级策略。

## 当前情况

- 本卡依赖 Phase 0A（[2026-12-29-engine-open-closed-spine-and-discovery](2026-12-29-engine-open-closed-spine-and-discovery.md)）与 Phase 0B（[2026-12-29-ux-v10-engine-showcase-and-settings](2026-12-29-ux-v10-engine-showcase-and-settings.md)）先行落地。
- 全部财务公式与边界用例（含 `M-02`、`M-03`、`P-01`、`P-02`、`P-05`、`P-06`）已在 [adversarial-audit-and-hardening.md](../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md) 与 `ux/app.js` 中完成 Node 确定性数值验算（首单净利 `-35,789.51`、真实净 CAC `141.38`、所需每净客复购 `0.497` 单、`payback_kind: 'unrecovered'`、`payback_month: null`）。

## 未决问题

无阻塞性未决问题。若需在落地后做真模型选型/问数轨迹实证（`T-034`），需具备有效模型凭证执行 `probe:trajectory`；无凭证环境严守规则诚实标注 `BLOCKED` 而绝不凭静态测试推断模型行为。

## 下一步

1. 待 Phase 0A/0B 归档后，按 `## Change map` 依次开启并归档 2 个 OpenSpec Change：
   - `1/2`：`funnel-cohort-engine-and-lab`（`artifacts/scenarios` + `cockpit/decision-ui`）
   - `2/2`：`low-data-pocket-elicitation-and-fallback`（`artifacts/basis` + `agent/orchestration`）
2. Change `2/2` 归档时同步关闭本卡，随后进入 Phase 2（[2026-12-29-inventory-and-pricing-mix-engines](2026-12-29-inventory-and-pricing-mix-engines.md)）。

## 方案与取舍

核查 `openspec/rejected/`（`artifacts.md`、`agent.md`、`cockpit.md`）与 `openspec/triggers.md`：
- **严守 `R-032`（`BASIS.md` 只存原始事实，不混入推演公式或概率）**：倒推保本公式与 `reverse_breakeven` 模式全部留在情景引擎与 `scenarios/funnel.json` 内，仅用只读元数据指针 `solved_for_basis_ref` 关联 `status: missing` 的 `B-*` 项，不污染 `BASIS.md`。
- **严守 `R-033`（严禁静默单位换算与量级混淆）**：全部比率字段采用 `*_ratio` / `[0,1]`，复购倒推指标明确为无上界的“每净客需复购净单数”（`orders/buyer`），彻底消除与百分比的语义混淆。
- **严守 `R-017`（受控交互卡与 `create_goal` 窗口）**：口袋账单问数落于 `start` Step 2（`create_goal` 之后、H0 之前），不在 `basis` 阶段违规插入额外问询卡；`basis` 期仍存在的缺口统一收敛到唯一 `basis_authorize` 卡。
- **严守 `R-015`（字节预算）与 `T-034`**：口袋账单问数规则精简落地于 `start` / `basis` 既有 Skill 并受字节门禁锁定；引擎完整 JSON 骨架通过 `bizsim_methods(describe)` 按需读取，避免 Agent 去读包源码。

## OpenSpec 落点

- capability: `openspec/specs/artifacts/scenarios`, `openspec/specs/cockpit/decision-ui`, `openspec/specs/artifacts/basis`, `openspec/specs/agent/orchestration`
- 入口: `bsim init --method funnel-cohort`、`bsim calc`、`bsim check --gate scenario` / `basis` / `brief`、Guide 体验台与 Decision Studio `FunnelCohortLab`、Lead Pre-Case Triage 口袋账单问数
- 看到: 不改核心管线即可挂载第 3 引擎 `funnel-cohort`，算清多渠道退货损耗、双轴回本与无上界倒推复购单数；`douyin-apparel-funnel` 真样例立即可在 UX v10 体验台实时拉动试算；少数据场景下 Lead 用 ≤3 个口袋账单问题引导老板并合法落盘 `human_now` 倒推或 `SRC-N reference_only` 标黄暂估，绝不把 `missing` 项塞进数值输入或触发 `QuestionComposer` 误跳题
- 反例: 新增 `funnel-cohort` 时被迫修改 `navigation.ts`/`scenario-render.ts`/`brief-crosscheck.ts`/`panel-render.ts`/`pack.ts`；多渠道不同 AOV 时守恒门禁因辛普森悖论误报 FAIL；`payback_kind !== 'recovered'` 时 `cac_payback_month` 非 `null`；`missing` `B-*` 被放进 `eligibleBasisForCalc`；`route_or_revisit` 违反 `gates/basis.ts:123` 正则；`QuestionComposer` 单选把“填数字”做成选项导致点击误跳
- 证据面: `tests/lib/method/simulation-methods.spec.ts`、`tests/lib/method/basis-admission.e2e.ts`、`tests/lib/gates/basis-v13.e2e.ts`、`tests/lib/cockpit/specimen.spec.ts`、`tests/contracts/cockpit-studio.spec.ts`、`tests/contracts/cockpit-client.spec.ts`、`tests/contracts/carrier-consistency.spec.ts`、`tests/contracts/preset-instruction-truth.spec.ts`、`pnpm test:client:whole`、`pnpm test:mutants`、`pnpm verify:closeout`
- 明确不做: 不修改 `vendor/dsh/`；不实现蒙特卡洛概率分布（仍挂起于 `T-003`）；不在本卡实现引擎 #4/#5（归 Phase 2）；不把 `missing`/`blocked` `B-*` 静默当成 0 参与算账

## Change map

- change_count: 2
- changes: funnel-cohort-engine-and-lab, low-data-pocket-elicitation-and-fallback
- why_this_many: `checks/gates/openspec.ts` 硬限单 Change `MAX_DELTA_CAPABILITIES = 2`；Phase 1 包含「新引擎数学内核与前端沙盘（`artifacts/scenarios` + `cockpit/decision-ui`）」和「少数据口袋账单问数、暂估溯源与倒推落盘协议（`artifacts/basis` + `agent/orchestration`）」两个正交契约边界，拆为 2 个 Change 严格满足 `<= 2` capability 门禁并独立验收。
- not_split_because: 引擎 #3 的共享计算、门禁、样例与 `FunnelCohortLab` 共用同一 `bizsim-funnel-cohort/1` 数据契约；少数据问数与 Basis 倒推/暂估落盘规则共用同一缺失项生命周期，各自合为单 Change 最精炼。
- landing_order: 1. `funnel-cohort-engine-and-lab`（`artifacts/scenarios` + `cockpit/decision-ui`） → 2. `low-data-pocket-elicitation-and-fallback`（`artifacts/basis` + `agent/orchestration`）

## 验收标准

- AC1: 引擎 #3 `funnel-cohort`（`bizsim-funnel-cohort/1`）在不改动 Phase 0A 已封闭的核心管线文件前提下完成三层挂载（shared + Node + `ENGINE.md` 生成清单），通过单格 `(m,c)` + 组合和之比双层守恒校验（无辛普森悖论）、精确复购退货损耗（`return_cogs_recovery_rate`）、双轴分离（单位队列 `m=1` 统一 `payback_kind` 且非 `recovered` 时 `cac_payback_month === null`；日历现金轴逐月守恒）以及 `fc.first_order_net_profit.v1` / `fc.breakeven_repeat_orders_per_buyer.v1` 公式与突变测试。
- AC2: `funnel-cohort` 原生支持 `mode: 'reverse_breakeven'` 与元数据指针 `solved_for_basis_ref`（强校验目标 `B-*` 为 `status: 'missing'` 且绝不传入 `eligibleBasisForCalc`）；`douyin-apparel-funnel` 样例通过全部 14 道 `SPECIMEN_GATES` 并接入 UX v10 体验台。
- AC3: 基于 `chart-kit.tsx` 与 `bizsim.studio.lab` 交付 ~220 行双语 `FunnelCohortLab`（表面 GMV→真利润瀑布、单客累计贡献 vs 净 CAC 回本交叉线、留存热力条、倒推红线展示与一键挑衅试算），通过 `pnpm dup`、`verify-client-domain-graph` 与 `pnpm test:client:whole`。
- AC4: 少数据问数与 Basis 落盘契约落地：`route_or_revisit` 采用 `human_now: verify against reverse_breakeven threshold` 过 `gates/basis.ts`；行业保守暂估登记 `SRC-N`（`readiness: 'reference_only'`、`sha256: 'not_available'`）并沿公式 DAG 精确传播 `conditional_refs`；倒推缺口在 `DECISION.json#gaps[]` 记 `critical: true` 且 `ready_with_gaps` 通过 `checkBrief`。
- AC5: Lead `start` Step 2 落地 ≤3 问口袋账单 Pre-Case Triage 与绿/黄/红灯降级指引，`QuestionComposer` 单选仅放非输入选项避免误跳题，`R-015` 字节预算、`carrier-consistency`、`preset-instruction-truth` 与 `pnpm verify:closeout` 全绿（若有凭证则附 `probe:trajectory` 实测证据，无凭证诚实标注 `BLOCKED`）。
