---
status: 已结
opened: 2026-12-29
type: Feature
review: user
reviewed: 2026-12-30
reviewer: human:user
review_note: AC1: primitives.ts + NodeSimulationMethod v2 + 8 pipeline refactors; AC2: method-set.ts + bsim method set + P0-2 fail-closed tests; AC3: ENGINE.md x5 + method-manifests.ts + pack gate + bsim methods; AC4: funnel-cohort/inventory-working-capital/pricing-channel-mix + 30 ARTIFACT_SCHEMA_REGISTRY + M90-M93 93/93 killed; AC5: rerun state.json + iteration-diff cross-engine; AC6: T-038 + verify --strict-warnings 32 gates + full test suite + client:whole 59/59 + dual-axis review APPROVE
---

# Issue: 01 — 推演引擎开闭骨架、五引擎确定性内核与审批硬锁改选（Change 1/4）

> **全局推进顺序（4 Issue ↔ 4 Change 严格 1:1，减负 56%）**：**`[01 本卡]`** → [02 Lead 发现与口袋账单问数](../../issues/2026-12-29-02-lead-discovery-and-pocket-elicitation.md) → [03 UX v10 投影、5 样例与体验台](../../issues/2026-12-29-03-ux-v10-projection-and-showcase.md) → [04 UX v10 五套互动沙盘与验算回执](../../issues/2026-12-29-04-ux-v10-five-labs-and-calc-receipts.md)
> 来源研究：[2026-12-29-simulation-engine-architecture](../../research/2026-12-29-simulation-engine-architecture/README.md)（[引擎规范与五引擎设计](../../research/2026-12-29-simulation-engine-architecture/engine-manifest-and-five-engines.md) · [三路独立对抗审计台账](../../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md)）

## 问题与期望结果

当前 BizSim 仅内置 `what-if` 与 `multi-period-cashflow` 两个引擎，但后端存在 20 处 2 引擎硬编码泄漏、缺少 `ENGINE.md` 自说明清单与 `basis_authorize` 前审批硬锁改选通道，且覆盖不了国内中小老板最核心的三类生死账（投流退货复购、备货压款周转、团购促销抽佣）。同时，若按传统方式把底座和三个新引擎拆成多个 Change，会触发多轮重复 `verify:closeout` 与归档成本。

**期望结果（本卡独占 `artifacts/scenarios` + `run/protocol`，1 个 Change 一次夯实全部 5 套引擎的后端内核与协议）**：
1. **清零全部 Node/CLI/协议层 2 引擎硬编码泄漏**：落地 `NodeSimulationMethod` v2、共享 `method-kit.ts`（拟置于 `packages/bizsim-pack/src/lib/methods/`）与共享 `primitives.ts`（拟置于 `packages/bizsim-pack/src/shared/methods/`，分离时长标量 `days`/`天` 与周期速率 `/month`，补全 `click`/`return`/`buyer`/`份` 词表，统一 `roundHalfAway`/`ceilExact`/`resolvePayback` 与 ISO 币种校验），封闭 `navigation.ts`、`scenario-render.ts`、`brief-crosscheck.ts`、`panel-render.ts`、`iteration-diff.ts`、`pack.ts`、`artifact-schemas.ts`、`workspace.ts`、`gate-hints.ts`（加可选 `methodId`）；补齐跨引擎 `bsim rerun`（`history/iter-<n>/` 快照 `state.json`）与 `bsim diff`（`IterationMetricChange.source` 放宽为 `string`，符合既有 `run/lifecycle` 契约无需新 delta）；在 `openspec/triggers.md` 登记外置伴生插件触发器 `T-038`。
2. **显性 ID + 类 SKILL 的 `ENGINE.md` 与确定性生成器**：为全部 5 套引擎配齐 `ENGINE.md`，建设 `method-manifests.ts --check`（拟置于 `tools/build/`，接入 `checks/gates/pack.ts`、`tools/build/pack.ts` 与 `checks/gates/surface-source.ts`），分别生成轻量同构 `manifests.generated.ts`（拟置于 `packages/bizsim-pack/src/shared/methods/`，零 SOP 正文进浏览器）与 Node 侧完整 SOP `guides.generated.ts`（拟置于 `packages/bizsim-pack/src/lib/methods/`），上线 `bsim methods [--json] [--describe <id>]`。
3. **审批硬锁 `bsim method set <run> --method <id>`（守 `v14`）**：仅允许在 `phase ∈ {intake, framed, basis}`、`basis_digest === null`、`!checkAuthorize(runDir).ok` 且无冲突情景工件时经 `mutateStateWithAudit` 更新 `state.json`/`CURRENT.md`/`journal.md`（不消耗 `ask_receipt`）；已存在匹配摘要的 `basis_authorize approve` 或越界/冲突时一律 fail-closed 拒绝，`RUN_SCHEMA_VERSION` 保持 `14`。
4. **一次性插装全部 3 套新 SMB 确定性引擎（共享纯数学 + Node 计算/守恒门禁 + 突变击杀，零依赖前端 UI）**：
   - **引擎 #3 `funnel-cohort`（`bizsim-funnel-cohort/1`，`scenarios/funnel.json`）**：单格 `(m,c)` + 组合和之比双层守恒（防辛普森悖论）、精确复购退货损耗（`return_cogs_recovery_rate`）、双轴分离（单位队列 `m=1` 统一 `payback_kind` 且非 `recovered` 时 `cac_payback_month === null`；日历现金轴逐月守恒）、`fc.first_order_net_profit.v1` / `fc.breakeven_repeat_orders_per_buyer.v1`，原生支持 `mode: 'reverse_breakeven'` + `solved_for_basis_ref`（校验目标 `B-*` 为 `status: 'missing'` 且绝不传入 `eligibleBasisForCalc`）；
   - **引擎 #4 `inventory-working-capital`（`bizsim-inventory-wc/1`，`scenarios/inventory.json`）**：`opening_lots[]` + FIFO 存货价值守恒、逐期供应商资产负债递推、多期滞后 AR（`AR(t) = Σ_{k=0}^{q-1} Rev(t-k) + f * Rev(t-q)`，周/月不爆且 `ar_days <= D` 与 `multi-period-cashflow` 逐比特一致）、非年化 Horizon GMROI（零分母返 `null`）、带符号 `net_working_capital_tied(t)`、精确 MOQ 守卫；
   - **引擎 #5 `pricing-channel-mix`（`bizsim-pricing-mix/1`，`scenarios/pricing.json`）**：统一精确闭式保本增量解 `Shortfall / (m_inc * Σ Q_base)` + 三态 `breakeven_status`（不随输入猜测增幅漂移）、有向迁移 `migrations[]` + 防负销量守卫、`min_commission_per_order` 保底抽佣、`commission_base` 口径、`*_ratio` 单位约束、`pm.negative_margin_cell_count.v1` 及 `mode: 'reverse_breakeven'`。

## 当前情况

- 研究题 [2026-12-29-simulation-engine-architecture](../../research/2026-12-29-simulation-engine-architecture/README.md) 已定性（commit `dd0b44e49`）；全部 24 项三路审计加固点与 5 引擎数值断言均已完成验证。
- 实测源码确认 `tests/lib/method/simulation-methods.spec.ts` 仅校验 `Shared === Node`、`tests/contracts/cockpit-studio.spec.ts` 对未注册前端 Lab 优雅降级返回 `null`，因此 5 套引擎的后端内核完全可以独立于前端 React Lab 在 Change 1/4 一次交付并全绿验证（前端 5 套 Lab 与 3-way 5:5 校验在 Change 4/4 收口）。

## 未决问题

**全局唯一人类审批停靠点**：本卡 `bsim method set` 涉及 `state.json#simulation` 状态机改选语义，按 `openspec/config.yaml` 须标记 `class: protected`，在 `apply` 前需人类确认 `proposal.md ## Approval` 审批条件（仅 `intake/framed/basis`、`basis_digest === null`、未过 `basis_authorize` 前允许改选，`RUN_SCHEMA_VERSION` 守 `14`，零改 `vendor/dsh`）。获批后本卡及后续 02/03/04 全部可无阻串行闭环。

## 下一步

### OpenSpec Change 推进指南（Change 1/4）

- **前置依赖**：无（全局第 1 棒）。
- **建单命令**：
  `pnpm openspec:new engine-spine-and-five-engines-core --issue 2026-12-29-01-engine-spine-and-five-engines-core --domain artifacts --domain run --count 1`
- **规格预算（严格过门禁）**：
  - `artifacts/scenarios`：1 `MODIFIED`（同构注册、`ENGINE.md` 生成、`bsim methods`、`mode: reverse_breakeven`）+ 2 `ADDED`（① `funnel-cohort`；② `inventory-working-capital` + `pricing-channel-mix`）
  - `run/protocol`：1 `MODIFIED`（`H0 frame confirmation and Basis authorization...` 增加审批硬锁 `bsim method set`）
  - 合计：**2 capabilities (`<= 2`)、4 requirements (`<= 4`)、4 blocks (`<= 6`)**，`class: protected`，`seam: protocol`。
- **内部红→绿执行节拍（只付 1 次 closeout 成本）**：
  1. Milestone A：开闭底座 + `method-kit.ts` + `primitives.ts` + 跨引擎 `rerun`/`diff` + `bsim method set`（先红后绿）；
  2. Milestone B：`funnel-cohort`（含 `reverse_breakeven`）+ `inventory-working-capital` + `pricing-channel-mix` 共享内核/Node 门禁/突变测试（先红后绿）；
  3. Milestone C：5 份 `ENGINE.md` + `method-manifests.ts --check` + `bsim methods` + `pnpm catalog:gen` + `T-038`。
- **收口命令（原子归档 Change + 关闭本卡）**：
  跑 `pnpm test:mutants` + `pnpm verify:closeout` → `pnpm closeout -- --review-packet engine-spine-and-five-engines-core` + 独立子代理双轴审查 → `pnpm closeout -- --apply engine-spine-and-five-engines-core --issue 2026-12-29-01-engine-spine-and-five-engines-core --review user --reviewer human:user --note "AC1: ...; ...; AC6: ..."`。
- **下一棒**：[Issue 02（Change 2/4）](../../issues/2026-12-29-02-lead-discovery-and-pocket-elicitation.md)。

## 方案与取舍

核查 `openspec/rejected/`（`platform.md`、`run.md`、`artifacts.md`）与 `openspec/triggers.md`：
- **严守 `R-001` / `R-002` / `R-003` / `R-011`**：5 核心引擎单包同构、零改 `vendor/dsh`、零运行时 npm 依赖，拒绝 PTC/MCP 算账（方案 C）与多 tarball 拆分（方案 B），外置伴生引擎登记 `T-038`。
- **严守 `R-019` / `R-023`**：`bsim method set` 走 `mutateStateWithAudit` 并以 `!checkAuthorize(runDir).ok` 硬封堵“批卡后偷换引擎”，`RUN_SCHEMA_VERSION` 守 `14`。
- **严守 `R-032` / `R-033` / `R-060`**：拒绝 JSON 公式图 DSL；所有比率采用 `*_ratio`，币种采用 ISO 代码（禁 `"¥"`），倒推公式仅留情景侧并用 `solved_for_basis_ref` 关联 `missing` 项，不污染 `BASIS.md`。
- **为何在 Change 1 合并底座与 3 套新引擎后端**：按 `checks/gates/openspec.ts`（`MAX_DELTA_CAPABILITIES = 2`），8 个受影响 capability 的理论最少 Change 数为 `8 ÷ 2 = 4`；把 `artifacts/scenarios` 全部后端工作一次性在 Change 1 落地，可使全盘从 9 个 Change 压至 **4 个 Change（1:1 对应 4 张 Issue）**，且无需重复跑 `verify:closeout` 与归档。

## OpenSpec 落点

- capability: `openspec/specs/artifacts/scenarios`, `openspec/specs/run/protocol`
- 入口: `bsim methods`、`bsim method set <run> --method <id>`、`bsim calc`、`bsim check --gate scenario`、`bsim rerun` / `bsim diff`、`pnpm verify`
- 看到: 5 套引擎全部同构注册且附带生成器防漂移的 `ENGINE.md`/`manifests.generated.ts`/`guides.generated.ts`；核心 Node/CLI 管线零 2 引擎硬编码；`bsim method set` 仅在 `basis_authorize` 前安全改选、授权后硬拒绝；3 套新 SMB 引擎精确通过各自会计守恒、倒推保本与突变击杀；`extension-catalog.generated.md` 自动列出 5 引擎
- 反例: `ENGINE.md` 漂移时 `pack` 门禁未红；`basis_authorize approve` 后仍允许 `bsim method set`；`primitives.ts` 将 `days` 当成周期速率；`funnel-cohort` 触发辛普森悖论或把 `missing` `B-*` 传入 `eligibleBasisForCalc`；`inventory-working-capital` 周粒度 AR 算爆或虚夸年化 GMROI；`pricing-channel-mix` 保本涨幅随输入猜测增幅漂移或漏判负毛利
- 证据面: `tests/lib/method/simulation-methods.spec.ts`、`tests/lib/method/calc.spec.ts`、`tests/lib/method/multi-period-cashflow.spec.ts`、`tests/lib/method/basis-admission.e2e.ts`、`tests/lib/run/failure-rerun.e2e.ts`、`tests/cli/calc.e2e.ts`、`tests/contracts/artifact-schema-registry.spec.ts`、`tests/contracts/extension-catalog.spec.ts`、`pnpm test:mutants`、`pnpm verify:closeout`
- 明确不做: 不修改 `vendor/dsh/`；不实现蒙特卡洛（`T-003`）、产能阶梯（#6）或合伙分账（#7）；不在本卡修改宿主工具/Lead Skill（归 Issue 02）或前端 Cockpit/Specimens（归 Issue 03/04）；不升 `RUN_SCHEMA_VERSION`

## Change map

- change_count: 1
- changes: engine-spine-and-five-engines-core
- why_this_many: 本卡严格独占 `artifacts/scenarios` + `run/protocol` 两个 capability（4 requirements / 4 blocks，正好满足 `MAX_DELTA_CAPABILITIES = 2` 与 `MAX_DELTA_REQUIREMENTS = 4`），将后端开闭骨架、生成器、`bsim method set` 与 3 套新引擎纯数学/门禁内核合入 1 个 Change，避免重复修改 `artifacts/scenarios` 规格与多付 `verify:closeout` 成本。
- not_split_because: 5 套引擎的后端契约同属 `artifacts/scenarios`，拆分只会多出 2–3 轮无额外安全收益的 OpenSpec 归档周期；内部以 3 个红→绿里程碑控制质量与评审颗粒度。
- landing_order: 1/4（首棒执行；归档后解锁 [Issue 02](../../issues/2026-12-29-02-lead-discovery-and-pocket-elicitation.md)）

## 验收标准

- AC1: `NodeSimulationMethod` v2、`method-kit.ts` 与 `primitives.ts` 落地，清零 `navigation.ts`、`scenario-render.ts`、`brief-crosscheck.ts`、`panel-render.ts`、`iteration-diff.ts`、`pack.ts`、`artifact-schemas.ts`、`workspace.ts`、`gate-hints.ts` 中全部 Node/CLI 侧 2 引擎硬编码；`primitives.ts` 分离时长标量（`days`/`天`）与周期速率并补全计数词表与 ISO 币种校验；`bsim rerun` 快照 `state.json` 且 `bsim diff` 支持跨引擎对比；`openspec/triggers.md` 登记 `T-038`。
- AC2: 5 套引擎全部配齐 `ENGINE.md` 与确定性生成器 `method-manifests.ts --check`（接入 `checks/gates/pack.ts`、`tools/build/pack.ts` 与 `checks/gates/surface-source.ts`），产出 `manifests.generated.ts`（轻量同构）与 `guides.generated.ts`（Node SOP+最小骨架），上线 `bsim methods` 并同步 `extension-catalog.generated.md`；篡改 `ENGINE.md` 未重生成时 `pack` 门禁必红。
- AC3: `bsim method set <run> --method <id>` 仅在 `phase ∈ {intake, framed, basis}`、`basis_digest === null`、`!checkAuthorize(runDir).ok` 且无冲突情景工件时经 `mutateStateWithAudit` 更新状态且不消耗 `ask_receipt`；已通过匹配摘要 `basis_authorize approve` 或越界/冲突时一律 fail-closed 拒绝；`RUN_SCHEMA_VERSION` 保持 `14`。
- AC4: 引擎 #3 `funnel-cohort`（`bizsim-funnel-cohort/1`）通过单格 `(m,c)` + 组合和之比双层守恒（无辛普森悖论）、复购退货损耗（`return_cogs_recovery_rate`）、双轴分离（单位队列 `m=1` 统一 `payback_kind` 且非 `recovered` 时 `cac_payback_month === null`；日历现金轴守恒）、`mode: 'reverse_breakeven'` + `solved_for_basis_ref`（绝不把 `missing` 传入 `eligibleBasisForCalc`）及突变测试。
- AC5: 引擎 #4 `inventory-working-capital`（`bizsim-inventory-wc/1`）通过 `opening_lots[]` FIFO 价值守恒、逐期供应商资产负债递推、多期滞后 AR（周/月不爆且 `ar_days <= D` 与 `multi-period-cashflow` 逐比特一致）、非年化 Horizon GMROI（零分母返 `null`）、带符号 `net_working_capital_tied(t)`、精确 MOQ 守卫及突变测试。
- AC6: 引擎 #5 `pricing-channel-mix`（`bizsim-pricing-mix/1`）通过统一精确闭式保本增量解 `Shortfall / (m_inc * Σ Q_base)` + 三态 `breakeven_status`（不随输入猜测增幅漂移）、有向 `migrations[]` + 防负销量守卫、`min_commission_per_order` 保底抽佣、`commission_base` 口径、`*_ratio` 约束、`pm.negative_margin_cell_count.v1`、`mode: 'reverse_breakeven'` 及突变测试；全量通过 `pnpm test:mutants` 与 `pnpm verify:closeout`。

## 落地关联

- change: `engine-spine-and-five-engines-core` (archived 2026-12-30)
