---
topic: extensible-bizsim-framework-and-agent-legibility
intent: 对第一轮方案进行源码与门禁级验真，修正落点假设，敲定 SimulationMethod 三层同构契约、ctx.bizsim 与 Typed Tool 零依赖隔离实现、multi-period-cashflow 最小规格及可直接立卡的 4 张 Issue 蓝图
---

# 源码验真、三层同构契约与 4 张待立 Issue 蓝图

> **材料定位**：本材料为研究题 [README.md](README.md) 的第二轮**源码与门禁级实证深化**。目的在于消除第一轮分析 [extensible-bizsim-framework-and-agent-legibility.md](extensible-bizsim-framework-and-agent-legibility.md) 中的落点假设偏差，把接口契约、隔离边界与爆炸半径钉实到代码级，并输出可直接通过 `pnpm backlog:new issue` 立卡的 4 张 Issue 蓝图。

---

## 1. 源码与门禁验真：修正第一轮 2 处错配并钉死 5 条物理约束

第二轮核验逐一对照了当前仓库的 TypeScript 编译配置、门禁脚本、打包边界测试与 `vendor/dsh` 真实实现，识别出第一轮设计里**必须立刻修正的 2 处落点偏差**与 **3 条不可逾越的物理约束**。

### 1.1 修正 1：仓级开发 SOP 不能进 `.agents/`，应落入 `docs/engineering/` + `openspec/methods/`

- **源码实证**：[checks/gates/hygiene.ts](../../../../checks/gates/hygiene.ts) 在 `LOCAL_DIRS` 中明确将 `/^\.agents\//` 与 `/^\.pi\//` 列为**禁止被 Git 跟踪的本地路径**（当前 `.agents/skills/` 仅保留本地 OpenSpec 工具链技能，任何新增进 `.agents/` 的文件都会被 `hygiene` 门禁直接拦红）。
- **修正落点**：
  - **Fresh Coding Agent 必读定制路由与 SOP**：落入受版本控制且被门禁守卫的 `docs/engineering/`（一页式定制路由指南）与 [openspec/methods/](../../../../openspec/methods/README.md)（标准作业法，例如新增商业模拟方法 SOP `openspec/methods/<sop>.md`），由根 [AGENTS.md](../../../../AGENTS.md) 与 [docs/README.md](../../../../docs/README.md) 1 跳直达；
  - **源码自动生成且 freshness-gated 的全景目录**：落入 `docs/reference/<surface>.generated.md`，挂进 `pnpm verify` 自动检查新鲜度；
  - **Runtime Agent（运行态角色）技能**：继续保留在 `packages/bizsim-pack/presets/<role>/skills/`，受 [checks/gates/pack.ts](../../../../checks/gates/pack.ts) 校验。

### 1.2 修正 2：`SimulationMethod` 必须遵守双 `tsconfig` + 3 层 Client DAG + `lib/` 闭集

- **源码实证**：
  1. [tsconfig.client.json](../../../../packages/bizsim-pack/tsconfig.client.json) 仅编译 `src/client/**/*.{ts,tsx}` 与 `src/shared/**/*.ts`（无 `node:*` 权限）；[tsconfig.host.json](../../../../packages/bizsim-pack/tsconfig.host.json) 编译 `src/**/*.ts` 与 `scripts/**/*.ts`，并显式排除 `src/client/**`；
  2. [verify-client-domain-graph.ts](../../../../checks/gates/verify-client-domain-graph.ts) 强制 Client 代码遵守 `contract/` ← `<domain>/` ← `registration.tsx` / `index.ts` 三层单向有向无环图，严禁兄弟域交叉引用；
  3. [checks/gates/pack.ts](../../../../checks/gates/pack.ts) 锁定打包输出 `lib/` 目录**只能存在** `lib/index.js`、`lib/bsim-cli.js`、`lib/client.js` 三个 JS 产物；[doc-maps.ts](../../../../checks/gates/doc-maps.ts) 强制 [src/client/README.md](../../../../packages/bizsim-pack/src/client/README.md) 索引 `src/client/` 下所有直属子目录与文件。
- **修正落点**：不能把单个模拟方法的 Node 门禁、投影逻辑和浏览器 TSX 组件混放在一个 `src/methods/` 目录中，而必须采用**三层同构落点**：

```text
packages/bizsim-pack/src/
  shared/methods/            <-- Layer A（零 node:* 同构核：Node 与浏览器共同编译）
    registry.ts                  单一声明源：MethodManifest + Evaluator 注册表
    what-if/                     第 1 个黄金范本（公式、单位、值域、What-If 求值）
    <method-id>/                 第 N 个方法（manifest / spec / pure evaluator / Studio DTO）
  lib/methods/               <-- Layer B（纯 Node 治理、门禁与投影适配器）
    registry.ts                  Host/CLI 方法适配器注册表
    what-if/                     What-If 门禁、explain 描述、Studio 模型投影
    <method-id>/                 方法专属 gate / check / explain / runner
  client/
    contract/                    方法通用 StudioLab 注册契约与视图状态
    decision/                    Built-in Labs（或独立 L1 域），按 method_id 渲染实验面板
    registration.tsx             Layer 2 装配层：把注册表与 Lab 组件注入 DecisionView
```

### 1.3 约束 3：`ctx.bizsim` 与 DSH Typed Tool 可零依赖实现，且必须双道防线严守 `R-014`

- **源码实证**：
  1. 经 [vendor/dsh/docs/cordis-api/context.md](../../../../vendor/dsh/docs/cordis-api/context.md) 核对：`ctx.provide('bizsim', service)` 可在 [src/index.ts](../../../../packages/bizsim-pack/src/index.ts) 的 `apply(ctx)` 中直接把 `bizsim` 服务注册到 Cordis 上下文并返回 disposer，随 fiber 卸载自动注销，**无需新增任何运行时 npm 依赖**（严守 [R-003](../../../../openspec/rejected/platform.md#r-003)），且完全保留 [host-exports.spec.ts](../../../../tests/contracts/host-exports.spec.ts) 锁定的 `['Config', 'apply', 'name']` 导出契约（严守 [R-008](../../../../openspec/rejected/platform.md#r-008)）。
  2. 经 [vendor/dsh/packages/core/tools/src/index.ts](../../../../vendor/dsh/packages/core/tools/src/index.ts) 与 [contracts.ts](../../../../vendor/dsh/packages/core/tools/src/contracts.ts) 核对：`ctx.tools.register(rawToolDefinition, { when })` 直接接受标准 JSON-Schema 形态的 `ToolDefinition` 对象（包括 `output: { schema, render }` 与 `isConcurrencySafe`），不需要在 `packages/bizsim-pack` 引入 `@deepseek-ai/dsh-tools` 作为运行时依赖，从而不破坏 `pack.ts` 对 `peerDependencies` 1:1 对齐的校验。
- **权限隔离硬要求（防泄漏到 worker，守 [R-014](../../../../openspec/rejected/agent.md#r-014)）**：
  - 在 Host 层全局注册进 `ctx.tools` 的工具默认进入根层作用域，所有子预设（`analyst`、`critic`、`panelist`、`validator`）默认会继承可见！
  - 因此，所有 BizSim Host 注册的工具**必须同时落两道锁**：
    1. **步级条件激活 `when`**：通过 [agent-preset-registry/src/index.ts](../../../../vendor/dsh/packages/preset/agent-preset-registry/src/index.ts) 暴露的 `presetForSession(agent.session)`（或兼容降级查作用域绑定）显式判别，仅当调用者是 `lead` 时返回 `true`（方法专属工具叠加方法激活判断）；
    2. **单调执行守卫 `ctx.tools.guard()`**：在工具分发链中再次校验证照，若非 `lead` 调用直接单调拒绝。
  - **必须配套的负例测试**：使用真实 `vendor/dsh` `Cordis` + `ToolsService` + `AgentPresetRegistry` 组出真实树，验证 `analyst`/`critic`/`panelist`/`validator` 的可见工具列表与执行调用均彻底隔离这些工具。

### 1.4 约束 4：实验包红线与 `tool-parity` 闭集约束

- **源码实证**：[host-boundary.ts](../../../../checks/gates/host-boundary.ts) 与 [checks/gates/pack.ts](../../../../checks/gates/pack.ts) 硬性禁止 `packages/bizsim-pack` 源码或 `cordis.patch.yml` 引入任何 `vendor/dsh/packages/experimental/*` 包（例如 `ptc-runtime-python`、`tool-ralph`）。
- **结论**：
  - 凡零依赖同构 TypeScript 可胜任的方法（`what-if` 与本次首选第 2 方法 `multi-period-cashflow`），绝不引入外部执行器；
  - 未来若在 Wave 4+ 引入重型沙箱计算或博弈工作流，pack 内只允许对接稳定公开包（`@deepseek-ai/dsh-ptc-runtime` Node 后端或 `@deepseek-ai/dsh-tool-workflow`），并同步更新 `package.json#peerDependencies`、`packages/bizsim-pack/cordis.patch.yml` 与 [tool-parity.spec.ts](../../../../tests/contracts/tool-parity.spec.ts) 的 `EXPECTED_ROLE_TOOLS` 闭集。

### 1.5 约束 5：经全仓检索确认的耦合爆炸半径与兼容保护面

通过全仓符号检索确认实际修改半径可控且高度集中：
- `scenarios/model.json` 当前仅被 4 个源码模块直接引用：[commands/calc.ts](../../../../packages/bizsim-pack/scripts/bsim/commands/calc.ts)、[gates/scenario.ts](../../../../packages/bizsim-pack/src/lib/gates/scenario.ts)、[gates/structure.ts](../../../../packages/bizsim-pack/src/lib/gates/structure.ts)、[cockpit/studio.ts](../../../../packages/bizsim-pack/src/cockpit/studio.ts)；
- `SHARED_FORMULAS` / `FORMULAS` 仅被 4 个源码模块消费：[what-if.ts](../../../../packages/bizsim-pack/src/shared/what-if.ts)、[calc.ts](../../../../packages/bizsim-pack/src/lib/calc.ts)、[cockpit/studio.ts](../../../../packages/bizsim-pack/src/cockpit/studio.ts)、[what-if-calc.ts](../../../../packages/bizsim-pack/src/client/contract/what-if-calc.ts)；
- `DECISION.json` 与 `FINAL.md` 解耦友好：[brief-core.ts](../../../../packages/bizsim-pack/src/lib/brief-core.ts) 对 `crux[].formula_ref` 仅校验证明存在非空字符串，**不需要改动 `DECISION.json` 终局骨架就能承接任何模拟方法的派生指标引用**；
- [pack-id.ts](../../../../packages/bizsim-pack/src/lib/pack-id.ts) 的 `BEHAVIOR_SURFACE` 已包含 `lib/`，代码修改会自动反映在 `behaviorDigest`；同时需注意 [module-surface.spec.ts](../../../../tests/contracts/module-surface.spec.ts) 钉死了 [state.ts](../../../../packages/bizsim-pack/src/lib/state.ts) 等模块的导出列表，调整导出须同 diff 显式更新该契约测试。

---

## 2. `SimulationMethod` 三层精确契约与 `state.json` v12 兼容设计

### 2.1 `state.json` 协议演进（v12，零迁移兼容 v7–v11）

严守 [R-028](../../../../openspec/rejected/run.md#r-028)（历史案件不做破坏性自动迁移，保持 `v7..v11` 全量只读/兼容语义）：
- `RUN_SCHEMA_VERSION` 在 [state.ts](../../../../packages/bizsim-pack/src/lib/state.ts) 从 `11` 升至 `12`，[compat.ts](../../../../packages/bizsim-pack/src/lib/compat.ts) 自动覆盖 `v7..v12`；
- `RunState` 新增可选字段 `simulation_methods?: readonly string[]`：
  - v12 新建案件时写入非空有序数组（默认 `['what-if']`）；
  - v7–v11 历史案件缺失该字段时，唯一解析辅助函数 `methodsOf(state)` 缺省返回 `['what-if']`；
  - `validateState()` 校验：`run_schema_version >= 12` 时 `simulation_methods` 必须为非空、去重且已注册的方法 ID 列表；
- `bsim init` 增加可选参数 `--method <id>[,<id>]`（支持单方法如 `multi-period-cashflow` 或组合如 `what-if,multi-period-cashflow`）。

### 2.2 三层契约边界（Shared / Host / Client）

| 层级 | 契约对象 | 必须声明的成员 | 消费方 |
|---|---|---|---|
| **Layer A（Shared 同构）** | `MethodManifest` + `MethodEvaluator` | `id`、`version`、`titleKey`（zh/en 双语键）、`artifactPaths`（如 `scenarios/model.json` 或 `scenarios/timeseries.json`）、`derivedMetricPrefix`、`evaluator`（纯输入校验 + 确定性计算 + Studio 实时试算参数提取与重算） | Host 门禁重算、CLI 计算器、Client StudioLab 实时交互、生成目录脚本 |
| **Layer B（Host/CLI Node）** | `MethodHostAdapter` | `id`、`gateName`、`check(runDir, state)`（接入 `checkScenario` 或阶段门禁）、`explain(locale)`（向 `bsim explain` 与只读自省工具提供机器可读字段契约）、`buildStudioData(runDir, state)`（投影有界只读 JSON）、`runCli(runDir, options)` | `check.ts`、`commands/calc.ts`、`cockpit/studio.ts`、`ctx.bizsim` 服务 |
| **Layer C（Client TSX）** | `StudioLabRegistration` | `methodId`、`order`、`titleKey`、`canRender(studio)`、`Component`（纯 `--dsw-*` token 组件，仅消费 `studio.methodModels[methodId]` 并严格只读，支持 `inputActions.setDraft` 回填对话，严守 [R-037](../../../../openspec/rejected/cockpit.md#r-037)） | `decision-studio.tsx`、`registration.tsx`、双语字典校验测试 |

> **projection 向后兼容原则**：`StudioDetail`（`bizsim-studio/1`）保留现有 `model`（供现有 What-If 与全部测试无感继续工作），新增 `methods?: readonly string[]` 与 `methodModels?: Readonly<Record<string, unknown>>`，按 `methodId` 挂载各方法有界投影载荷。

### 2.3 `ctx.bizsim` Cordis Service 最小接口

在 [src/index.ts](../../../../packages/bizsim-pack/src/index.ts) 内通过 `ctx.provide('bizsim', ...)` 注册（零外部依赖，随 fiber 卸载自动释放）：
- `listMethods()`：返回已挂载的 `MethodManifest[]` 摘要；
- `getMethod(id)`：查询单个方法清单与输入/输出契约；
- `explainGate(gateOrMethodId)`：返回结构化门禁字段合同（直接服务 `bsim explain` 与 Wave 4 自省工具）；
- `registerMethod(adapter)`（预留扩展缝，返回 disposer）：内置方法启动时经同一路径注册，未来一旦触发独立伴随包需求即可零重构开放给外部 bundle。

---

## 3. `multi-period-cashflow`（Method #2）最小精确规格

### 3.1 适用场景与设计克制

定位为 **12–36 期（月或季）确定性经营现金流与多路径策略对比模型**（完整区间允许 `3..60` 期），专门承接连锁门店扩张节奏、自建 vs 外包 TCO、SaaS 定价切换 J 曲线、营运资金账期缺口与并购分期支付场景。全模块零外部依赖、Host 与浏览器同构。

### 3.2 机器产物契约（`scenarios/timeseries.json`）

- 顶层必填字段：
  - `schema: 'bizsim-timeseries/1'`
  - `period_unit: 'month' | 'quarter'`
  - `horizon_periods: number`（整数，`3..60`）
  - `currency: string`（显式单一币种，如 `'CNY'` / `'EUR'` / `'USD'`；所引用的 `B-*` 条目若带币种必须完全一致，**严禁静默换算汇率**，严守 [R-033](../../../../openspec/rejected/artifacts.md#r-033)）
  - `opening_cash_basis_ref: 'B-*'`（期初可用现金依据）
  - `safety_buffer_basis_ref?: 'B-*'`（可选最低安全现金线依据）
  - `strategies: StrategySpec[]`（至少 1 条策略，例如 `base_rollout` 与 `phased_pilot`）
- 每条 `StrategySpec` 包含：
  - `id: string`、`label: string`、`basis_refs: 'B-*'[]`
  - `schedule[]`（长度等于 `horizon_periods` 的逐期输入，或基于规则展开的基准+事件序列）：每期含 `period: 1..N`、`revenue`、`gross_margin`（`0..1`）或 `cogs`、`fixed_opex`、`variable_or_cac_spend`、`capex`、以及可选营运资金参数 `ar_days` / `ap_days`（`0..365`）
  - `computed`（由 `bsim` 引擎回写，禁止模型手工填写，严守 [R-032](../../../../openspec/rejected/artifacts.md#r-032)）：
    - `series[]`：每期的 `gross_profit`、`ebitda`、`working_capital_delta`、`net_cash_flow`、`ending_cash`
    - `summary`：`cash_trough`（最低期末现金）、`cash_trough_period`（最低点所在期数）、`peak_funding_need`（`max(0, -min(0, cash_trough))` 或相对安全线缺口）、`payback_period`（首次累计经营现金流转正并覆盖期初累计净投入的期数，未回本为 `null`）、`ending_cash_final`、`cumulative_net_cf`

### 3.3 核心确定性递推方程与派生指标 ID

对每期 $t \in [1, N]$（设 $EndingCash_0 = OpeningCash$、$AR_0 = AP_0 = 0$，每期天数 $D \in \{30, 90\}$）：
1. $GrossProfit_t = Revenue_t \times GrossMargin_t$（或 $Revenue_t - COGS_t$，二选一互斥显式声明）
2. $EBITDA_t = GrossProfit_t - FixedOpex_t - VariableOrCacSpend_t$
3. $AR_t = Revenue_t \times (ar\_days_t / D)$，$AP_t = (COGS_t + FixedOpex_t) \times (ap\_days_t / D)$，$\Delta WC_t = (AR_t - AR_{t-1}) - (AP_t - AP_{t-1})$
4. $NetCashFlow_t = EBITDA_t - CapEx_t - \Delta WC_t$
5. $EndingCash_t = EndingCash_{t-1} + NetCashFlow_t$

派生指标注册 ID（可直接写入 `assessment/DECISION.json` 的 `crux[].formula_ref` 供证据溯源）：
- `cf.cash_trough.v1` · `cf.cash_trough_period.v1` · `cf.peak_funding_need.v1` · `cf.payback_period.v1` · `cf.ending_cash.v1` · `cf.cumulative_net_cf.v1`

### 3.4 专属门禁规则（`checkTimeseries`，接入 `scenario` / `structure` 门禁调度）

1. **输入与币种闭环**：`opening_cash_basis_ref` 及所有声明的 `basis_refs` 必须在 `basis/basis.json` 存在；期初现金、收入/费用与 `currency` 必须同币种同尺度，缺失或冲突直接 fail-closed。
2. **会计守恒与零容忍重算**：由引擎从原始输入完整重算所有策略的每期 `EndingCash_t` 与 `summary`，若与 `scenarios/timeseries.json` 落盘结果误差超过舍入阈值（如 `1e-2`），直接红灯拒绝。
3. **Markdown 与机器模型对齐**：校验 `scenarios/SCENARIOS.md` 中每条策略均有对应行、非空 `trigger` 与 `human_owner`，且报告的谷底金额与回本周期与 `scenarios/timeseries.json` 摘要一致。

### 3.5 Studio `CashflowLab` 交互面板（只读试算）

- **纯 `--dsw-*` token SVG 多路径折线图**：对比多策略各期 `EndingCash_t`，显式标出零现金红线、可选安全线、Cash Trough 谷底点与 Payback 回本交点；
- **关键决策指标并排对比卡**：直接对比各策略的 `Cash Trough`（及出现月份）、`Peak Funding Need`、`Payback Period`、`期末现金`；
- **只读实时杠杆试算（不写磁盘）**：提供 3 个通用乘数滑块（`收入爬坡系数`、`固定费用系数`、`CapEx/账期调节`），复用同构引擎浏览器端重算曲线，并支持一键生成结构化假设草稿回填对话输入栏。

---

## 4. 可直接立卡的 4 张 Issue 蓝图

严格依据 [issues-to-openspec.md](../../../../openspec/methods/issues-to-openspec.md) 的切分原则（按独立能力契约、独立验收与审批等级 `contract` / `protected` 边界拆开，**1 张 Issue 对应 1 个 OpenSpec change**，不按文件拆碎，也不把高风险协议修改混入普通功能卡）：

| 顺序 | Issue 建议 Slug | 类型 / 审批级 | 所属能力（`CAPABILITIES`） | 核心交付与验收边界（AC） | 依赖 |
|---|---|---|---|---|---|
| **1** | `customization-legibility-and-formula-single-source` | `Task` / `contract` | `run/gates`、`artifacts/scenarios`（+ 仓级工程文档/门禁） | ① 消除 `what-if.ts` 与 `calc.ts` 重复公式定义，收归单一事实源；② 新增只读 `bsim explain --gate/--artifact`（缓解 [T-034](../../../../openspec/triggers.md)）；③ 落地 `docs/engineering/<guide>.md` 一页式定制路由、`openspec/methods/<sop>.md` 新增方法 SOP 与至少 1 份源码自动生成且 freshness-gated 的 `docs/reference/<surface>.generated.md` | 无（立即可开） |
| **2** | `simulation-method-registry-and-host-service` | `Feature` / `protected`（触 `state.json` v12） | `run/protocol`、`platform/host-boundary`、`artifacts/scenarios`、`cockpit/projection`、`cockpit/ui` | ① 落地三层同构 `SimulationMethod` 注册表并把 `what-if` 重构为第 1 个黄金范本；② `state.json` 升 v12 新增可选 `simulation_methods`（`v7..v11` 零迁移向后兼容）；③ Host 通过 `ctx.provide('bizsim', ...)` 注册只读自省与注册服务（附真实 Cordis HMR 生命周期测试）；④ `StudioDetail` 增加 `methodModels` 与 Client `STUDIO_LABS` 插件位；⑤ `openspec/triggers.md` 登记外部多包拆分 `T-NNN` | 依赖 Issue 1 单源公式收敛 |
| **3** | `multi-period-cashflow-simulation-method` | `Feature` / `contract` | `artifacts/scenarios`、`cockpit/projection`、`cockpit/ui`、`agent/orchestration` | ① 按 Issue 1/2 建立的方法 SOP 与注册表接入第 2 方法 `multi-period-cashflow`；② 同构 12–36 期多路径递推引擎 + 6 个派生指标 ID；③ `scenarios/timeseries.json` 校验门禁（含正反例与变异体）+ Lead/Analyst 按需方法 Skill；④ Studio `CashflowLab` 多路径 SVG 折线与滑块视图（含双语字典与 whole-client 契约测试） | 依赖 Issue 2 底座 |
| **4** | `dsh-typed-tools-for-simulation-loop` | `Feature` / `contract` | `platform/host-boundary`、`agent/orchestration` | ① 在 `src/index.ts` 通过 `ctx.inject(['tools'], ...)` 注册首批推演内环 Thin-Adapter DSH Typed Tool（`bizsim_status`、`bizsim_explain`、`bizsim_simulate`、`bizsim_check`，**首批仅暴露只读自省 + 计算/校验，暂不升格状态写操作 `advance` 以最小化写面风险**）；② 强制 `when`（`presetForSession === 'lead'`）+ 单调 `ctx.tools.guard()`；③ 真实 `ToolsService` + `AgentPresetRegistry` worker 零泄漏负例测试与 keyless recorded-turn snapshot | 依赖 Issue 2（可在 Issue 3 之后或并行推进） |

> **关于研究收尾节奏**：上述 4 张蓝图对应的源码、门禁与兼容边界均已验真。下一步只要确认立卡范围（一次立齐 4 张还是先立前 2 张），即可将本研究题推进至 `已定性` 并在 `> 产出的卡：` 双向互链，正式进入 Issue → OpenSpec 落地轨道。
