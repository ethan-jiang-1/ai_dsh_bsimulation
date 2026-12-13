---
status: 已结
opened: 2026-12-13
type: Feature
review: user
reviewed: 2026-12-13
reviewer: human:user
review_note: AC1: shared/methods/multi-period-cashflow.ts + lib/methods/multi-period-cashflow.ts + bsim init/calc (tests/lib/method/multi-period-cashflow.spec.ts); AC2: checkCashflowScenario + checkStructure + validateBrief cf.*.v1 + explainCashflowRef (tests/lib/method/multi-period-cashflow.spec.ts); AC3: client/decision/cashflow-lab.tsx + STUDIO_LABS + bilingual zh/en + token CSS + a11y (tests/contracts/cockpit-studio.spec.ts); AC4: presets/lead/skills/multi-period-cashflow/SKILL.md + snapshots + catalog:gen + what-if zero regression
---

# Issue: 落地第二商业模拟范式 multi-period-cashflow（多期经营现金流与路径/TCO 对比）

> 来源研究：[面向后续演进的 BizSim 柔韧扩展框架与 Fresh Agent 显性化设计](../../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/README.md)（架构总论：[extensible-bizsim-framework-and-agent-legibility.md](../../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/extensible-bizsim-framework-and-agent-legibility.md)；源码验真与 Blueprint：[2026-12-13-technical-seam-and-issue-blueprint.md](../../research/2026-12-13-extensible-bizsim-framework-and-agent-legibility/2026-12-13-technical-seam-and-issue-blueprint.md)）

## 问题与期望结果

### 问题

1. **真实 BP 评审高频遇到单点 What-If 无法表达的时间维问题**：例如现金断流峰值期（`cash_trough_period`）、最低现金谷底（`min_cash`）、回本周期（`payback_period`）、扩编与资本开支爬坡、应收/应付账款与流失率滞后，以及跨路线分阶段投入的 TCO 对比。
2. **仅凭单一方法无法证明扩展框架真实正交**：[Wave 2（已结）](./2026-12-13-simulation-method-registry-and-host-service.md) 抽取了 `SimulationMethod` 契约，但只有在治理内核零修改的前提下接入一个数据形状与视图完全不同的第二个具体方法，才能验证该抽象不是为 `what-if` 量身定做的假扩展。

### 期望结果

在 Wave 2 的三层同构 `SimulationMethod` 注册表上，端到端接入第二个确定性方法 `multi-period-cashflow`：
1. **共享纯数学引擎**（`packages/bizsim-pack/src/shared/methods/<multi-period-cashflow>/index.ts`）：支持 12–36 期确定性经营现金流推演与多策略并列对比（起初现金、周期收入、COGS、固定成本、变动费、CAPEX/扩编爬坡、账期滞后），显式校验货币与时间粒度一致（`R-033`，严禁静默动态缩放），计算核心派生指标（`min_cash`、`cash_trough_period`、`payback_period`、`cumulative_net_cash`、`peak_funding_need`、`tco_total`），浏览器与 Node 计算逐期结果完全一致。
2. **服务端门禁、投影与自我解释**（`packages/bizsim-pack/src/lib/methods/<multi-period-cashflow>/index.ts`）：接通 `bsim init --method multi-period-cashflow` / `bsim calc` / `bsim check` / `explain`，校验期数连续性、期初=上期期末现金守恒、策略同单位可比性，并使 `DECISION.json#crux[].formula_ref` 可直接引用上述派生指标 ID（`packages/bizsim-pack/src/lib/brief-core.ts`）；门禁失败信息直接说明期望字段与结构示例（呼应 `T-034`）。
3. **Cockpit 只读 Studio Lab 视图**：通过 `STUDIO_LABS` 提供多策略净现金流与余额轨迹对照、关键拐点标尺及指标表；中英双语 copy（`zh`/`en`）同 diff 交付，严格遵守只读投影、不接管 `conversation.composer`、不使用硬编码色值与字面文案（`R-037`、`R-038`、`R-042`）。
4. **按需加载的 Lead 技能与引导**：新增 `multi-period-cashflow` 按需引导技能，常驻 preset patch 与 skill catalog 字节数严格维持在 `R-015` 红线以内，且 `BASIS.md` 中绝不混入公式或模型参数（`R-032`）。

### 明确不做

- 本卡**不实现**蒙特卡洛概率采样（仍由 `T-003` 与 `R-032` 看守，未来作为 Method #3 叠加在本方法之上）。
- 本卡**不新增** `finance` 独立 preset 角色（`R-014`、`T-001`）。
- 本卡**不改变** H0/Basis/H1/H2 人工审批门槛或允许 Agent 手写 `FINAL.md`（`R-023`、`R-034`）。

## 当前情况

1. Round 2 已在研究材料 `2026-12-13-technical-seam-and-issue-blueprint.md` §四 给出 `multi-period-cashflow` 的最小输入数据形状、核心派生指标定义、门禁条目及双语 Cockpit 组件结构草图。
2. `packages/bizsim-pack/src/lib/brief-core.ts` 对 `DECISION.json#crux[].formula_ref` 仅验证非空字符串，已天然允许引用本方法的派生指标。
3. 本卡依赖 [Wave 2 Issue（已结）](./2026-12-13-simulation-method-registry-and-host-service.md) 提供的三层同构 `SimulationMethod` 接口与 `state.json` v12 `simulation.method` 声明。

## 未决问题

- 无（Wave 2 已归档并给出稳定 `SimulationMethod` 三层契约与 `STUDIO_LABS` 注册口；支持 `period_unit: "month" | "quarter"`、`horizon_periods` `3..60` 且单案例禁混用周期与币种；`skillCatalogBytes` 现值 `1693 B`，新增 Lead 按需技能后仍远低于 `2200 B` 上限）。

## 下一步

Wave 2 已归档，将本卡推进至 `待落地` 并发起 OpenSpec 变更 `multi-period-cashflow-simulation-method` 完成实施与归档。

## 方案与取舍

> 已核查禁区与挂起条件：`openspec/rejected/artifacts.md`（`R-032`、`R-033`、`R-034`、`R-035`、`R-036`）、`openspec/rejected/agent.md`（`R-014`、`R-015`、`R-018`）、`openspec/rejected/cockpit.md`（`R-037`、`R-038`、`R-042`）、`openspec/rejected/run.md`（`R-019`、`R-023`）、`openspec/triggers.md`（`T-001`、`T-003`、`T-034`）。

1. **选择确定性 `multi-period-cashflow` 作为第二方法，而非一步跳到蒙特卡洛或博弈推演**：
   - 原因：BP 投融资与新业务评估最普遍的缺口是时间维经营现金流与分期投入 TCO（100% 确定性、`validator` 可逐期精确验算、零触发 `T-003`）；且确定性多期现金流模型天然成为未来蒙特卡洛（Method #3）的底层推演器。
2. **确定性纯函数驻留 `src/shared/` + 严格单位一致校验（`R-033`）+ 与 `BASIS.md` 物理隔离（`R-032`）**：
   - 原因：保障 `bsim calc` 产物、Cockpit Studio 图表与 `validator` 重算三方比特一致；拒绝静默汇率/周期换算，失配即 fail-closed。

## 验收标准

- `AC1`：在 Wave 2 注册表中成功注册 `multi-period-cashflow`，实现 12–36 期确定性现金流与多策略对比计算及派生指标（`min_cash`、`cash_trough_period`、`payback_period`、`cumulative_net_cash`、`peak_funding_need`、`tco_total`），浏览器与 Node 端输出一致，货币或周期单位不一致时明确 fail-closed（`R-033`）。
- `AC2`：`bsim init --method multi-period-cashflow`、`bsim calc`、`bsim check` 与 `explain` 均原生工作，校验期数连续性、期末结转守恒与可比性，支持 `DECISION.json#crux[].formula_ref` 引用新方法指标，报错信息自包含可读字段（呼应 `T-034`）且不向 `BASIS.md` 写入计算公式（`R-032`）。
- `AC3`：通过 `STUDIO_LABS` 提供只读多期现金流对比视图与 `zh`/`en` 双语 copy，不越界写入案例文件或接管 `conversation.composer`（`R-037`、`R-038`、`R-042`）。
- `AC4`：补充按需 Lead 技能与方法示例，保持常驻 prompt 严格处于 `R-015` 预算内；配套完整单元/门禁/负例/Cockpit 组件契约测试（同时验证旧 `what-if` 案例零退化），`pnpm test`、`pnpm verify`、`pnpm typecheck` 与 `pnpm openspec:check` 全绿。

## Change map

- change_count: 1
- changes: multi-period-cashflow-simulation-method
- why_this_many: 1 vertical-slice contract change proves the SimulationMethod extension seam end-to-end across pure math, product gate, projection, Studio lab, and Lead skill
- not_split_because: Splitting engine, gate, and Studio lab would introduce a half-registered method that fails end-to-end verification and leaves the UI incapable of rendering a multi-period case
- landing_order: Wave 3 of 4 (after 2026-12-13-simulation-method-registry-and-host-service; validates multi-method architecture before Wave 4 Typed Tool exposure)

## 落地关联

- change: `multi-period-cashflow-simulation-method` (archived 2026-12-13)
