---
topic: extensible-bizsim-framework-and-agent-legibility
intent: 盘点当前仓库隐性耦合与 DSH 原生能力映射，对比 A/B/C/D 架构方案、论证 BP 场合第二商业模拟方法选型，并从双智能体（Coding Agent 与 Runtime Agent）视角评估 Typed Tool 与 PTC/Workflow 收益与红线，为后续定性与拆分 issue 提供依据
---

# 面向后续演进的 BizSim 柔韧扩展框架与 Fresh Agent 显性化设计

> **研究性质声明**：本材料属于 `_backlog/research/` 非权威调研记录，只解释现状耦合、论证架构选型与形成后续演进蓝图，不直接授权实现。任何落地必须拆分为独立 issue 并经 OpenSpec 变更合同授权（详见 [AGENTS.md](../../../../AGENTS.md) 与 [openspec/AGENTS.md](../../../../openspec/AGENTS.md)）。
>
> **第二轮源码验真与立卡蓝图**：已依据实仓 `tsconfig`、门禁脚本与 `vendor/dsh` 源码完成第二轮校准，详见配套材料 [2026-12-13-technical-seam-and-issue-blueprint.md](2026-12-13-technical-seam-and-issue-blueprint.md)。

## 1. 背景与已对齐前提

本仓已建立了非常扎实的研发治理底座：[CHARTER.md](../../../../CHARTER.md)（16 条仓库不变量）、[CONTEXT-MAP.md](../../../../CONTEXT-MAP.md)（DSH Host / BizSim Domain / OpenSpec 三语境隔离）、[openspec/rejected/](../../../../openspec/rejected/README.md)（负知识护栏 `R-NNN`）、[openspec/triggers.md](../../../../openspec/triggers.md)（可观测重启条件 `T-NNN`）以及 37 道门禁组成的 `pnpm verify` 体系。

然而，当一名**没有历史上下文的 Fresh Coding Agent** 接手本仓并承担“扩展商业模拟方法、定制行业分析模板或接入新的仿真实验室”任务时，面临的根本问题不再是“会不会破坏仓库纪律”，而是：**当前的治理骨架与“BP 输入 + 5 个固定公式的 What-If 推演”在多处深度耦合，且缺少一站式定制导航与自动生成索引。**

已对齐的核心前提：
1. **演进主体**：后续定制与扩展的主体是**在当前仓库内持续演进——由 Fresh Agent 与内部维护团队不断新增行业模板、定量仿真范式与驾驶舱实验视图**，而非短期内由互不隶属的外部团队各自发独立 npm 包。因此，当前阶段严守单发包边界（[R-002](../../../../openspec/rejected/platform.md#r-002)），将“物理拆成多包生态”保留为可观测 Trigger。
2. **框架选型目标**：以 **DSH 原生机制（`vendor/dsh`）**为底座，把“隐性知识显性化”与“治理不变核 vs 可插拔模拟方法面”两件事做成单一事实源，既让 Fresh Coding Agent 一眼看懂怎么改、改哪里、怎么证，又能低摩擦长出 What-If 之外的多范式商业模拟能力。

---

## 2. Fresh Agent 接手体检：6 处隐性耦合与 3 块显性化缺口

对照旁侧源码消化语料 `deepseek-harness/_digested` 中 `harness-idea` 专题提出的三把尺子——**知识外置度**、**正确路径摩擦差（paved road）**与**多重消费（multi-consumption）**——本仓的“治理面”已高度外置，但“**业务扩展面**”仍存在以下 6 处耦合与 3 块显性化空白。

### 2.1 「治理骨架」与「BP + 5 公式 What-If」在 6 个层次焊死

| 耦合面 | 当前源码落点 | 现状硬编码假设 | 扩展非 What-If 商业模拟时的卡点 |
|---|---|---|---|
| **1. 输入形态** | [init.ts](../../../../packages/bizsim-pack/src/lib/init.ts)、[structure.ts](../../../../packages/bizsim-pack/src/lib/gates/structure.ts) | 强绑定单份 `input/BP.md` 与 `bp_sha256` 校验 | 非 BP 经营决策（[T-009](../../../../openspec/triggers.md)）或结构化经营台账输入缺少统一输入适配器契约 |
| **2. 阶段与运行类型** | [state.ts](../../../../packages/bizsim-pack/src/lib/state.ts)、[phase-gates.ts](../../../../packages/bizsim-pack/src/lib/gates/phase-gates.ts)、[navigation.ts](../../../../packages/bizsim-pack/src/lib/navigation.ts) | 8 个 phase 与 `quick_review` / `stress_test` / `decision_review` 在状态机、门禁表、指南针与结构门禁中重复硬编码 | 无法声明“某模拟方法在 `simulated` 阶段额外产出哪些文件、跑哪些方法专属门禁” |
| **3. 定量计算内核** | [what-if.ts](../../../../packages/bizsim-pack/src/shared/what-if.ts) 与 [calc.ts](../../../../packages/bizsim-pack/src/lib/calc.ts) | **两处重复**注册同一批 5 个闭式公式（`calc.revenue.v1`、`calc.cac.v1`、`calc.ltv.v1`、`calc.runway.v1`、`calc.human_efficiency.v1`），且把 `EUR`/`CNY` 币种写死在公式定义里 | 蒙特卡洛抽样（[T-003](../../../../openspec/triggers.md)）、多期现金流递推、队列留存、竞争博弈或约束优化没有引擎注册位，只能写 `derived: []` 绕开计算器 |
| **4. 场景产物与门禁** | [scenario.ts](../../../../packages/bizsim-pack/src/lib/gates/scenario.ts)、[PHASES.md](../../../../packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md) | `checkScenario` 写死所有模拟必须围绕 `Driver Tree + Derived Metrics(5公式) + Scenario Matrix` | 无法按方法选择专属校验器（如时间序列会计守恒检查、分布参数与固定 seed 可复现性检查） |
| **5. 驾驶舱实验室 UI** | [studio.ts](../../../../packages/bizsim-pack/src/cockpit/studio.ts)、[decision-studio.tsx](../../../../packages/bizsim-pack/src/client/decision/decision-studio.tsx)、[what-if-calc.ts](../../../../packages/bizsim-pack/src/client/contract/what-if-calc.ts) | `studio.ts` 仅识别 `FORMULAS` 里的 5 个公式，前端仅内置 `WhatIfLab` 滑块视图 | 无法按案件所选模拟方法插拔专属交互实验组件（如多期现金流折线/拐点对比、分布扇形图、博弈收益矩阵） |
| **6. 宿主扩展面与模型交互** | [index.ts](../../../../packages/bizsim-pack/src/index.ts)、[cordis.patch.yml](../../../../packages/bizsim-pack/cordis.patch.yml) | Host 插件目前纯做旁路钩子（9 条 HTTP 路由、egress 围栏、HITL、receipts），未在 Cordis 树注册 BizSim 领域服务（`ctx.<key>`）或原生 DSH 工具 | Lead 通过 `bash ./bin/bsim` 隧道交互；在缺少自省面时模型会反复读取包源码猜测门禁字段（见 [T-034](../../../../openspec/triggers.md) 记录的 59 次越界读取事件） |

### 2.2 隐性知识外置的 3 块“最后一公里”空白

对比 `vendor/dsh` 自身的架构文档与工具目录实践：
1. **缺少“目标 → 机制”一页式定制路由表**：DSH 在 [vendor/dsh/docs/architecture.md](../../../../vendor/dsh/docs/architecture.md) 与 [extension-cookbook.md](../../../../vendor/dsh/docs/cookbook/extension-cookbook.md) 用一张表把“新增能力该挂哪个插件缝”变成查表题；本仓虽有目录级地图（[src/README.md](../../../../packages/bizsim-pack/src/README.md)、[scripts/bsim/README.md](../../../../packages/bizsim-pack/scripts/bsim/README.md)、[src/client/README.md](../../../../packages/bizsim-pack/src/client/README.md)），但缺少“加一个模拟方法 / 加一个计算模型 / 加一个 Studio 视图 / 改一处工作流”的横切触碰清单。
2. **缺少源码自动生成、freshness-gated 的全景索引**：[docs/reference/](../../../../docs/reference/spec-trace.md) 目前只有需求追踪与路径重定向表，没有从源码自动提取的 Preset/Skill 清单、被 [cordis.patch.yml](../../../../packages/bizsim-pack/cordis.patch.yml) 屏蔽的 28 个宿主行、Phase-Gate-Artifact 矩阵、以及公式/HTTP 路由/Client Slot 目录。Fresh Agent 每次都要跨 10 余个文件人工拼出全景。
3. **缺少 BizSim 领域定制开发 SOP 落点**：`.agents/skills/` 仅保留本地 OpenSpec 流程技能且被 [checks/gates/hygiene.ts](../../../../checks/gates/hygiene.ts) `LOCAL_DIRS` 禁止入库；当前受版本控制的 `docs/engineering/` 与 [openspec/methods/](../../../../openspec/methods/README.md) 中尚缺针对本仓垂直扩展的 SOP（如新增模拟方法、新增产品门禁、新增 Studio 面板与红绿验证路径；落点修正详见 [2026-12-13-technical-seam-and-issue-blueprint.md](2026-12-13-technical-seam-and-issue-blueprint.md)）。

---

## 3. DSH 原生能力映射与硬边界

充分利用 `vendor/dsh`（只读宿主，[R-001](../../../../openspec/rejected/platform.md#r-001)）与 `deepseek-harness/_digested` 梳理的机制边界，BizSim 可直接复用的高杠杆原语如下：

| DSH 原生原语 | 上游源码 / 文档锚点 | 在 BizSim 柔韧架构中的定位 | 必须守住的硬边界 |
|---|---|---|---|
| **Capability Seam 三角色**（Service Definition / Provider / Consumer） | [cordis-primer.md](../../../../vendor/dsh/docs/cordis-primer.md)、[vendor/dsh/docs/architecture.md](../../../../vendor/dsh/docs/architecture.md) | 注册 `ctx.bizsim` 领域服务，统一托管已注册的模拟方法清单、门禁描述与投影器，使方法目录与运行时自省同源 | Service Definition 必须是具体 Cordis `Service` 类/注册表，而非纯 TS `interface`；同一 isolate realm 内键唯一 |
| **条件工具与单调守卫**（`ctx.tools.register(def, { when })` + `ctx.tools.guard()`） | [vendor/dsh/packages/core/tools/README.md](../../../../vendor/dsh/packages/core/tools/README.md) | 把高契约动作与方法专属计算工具按案件方法条件挂载；Schema 自动进模型提示组装与 PTC SDK | `tools/pre-execute` 不可静默改写 `arguments`；破坏性/状态写入仍归 `bsim` 单写者内核（[R-019](../../../../openspec/rejected/run.md#r-019)） |
| **按作用域提示词段**（`ctx.systemPrompt.section()`） | [vendor/dsh/packages/core/system-prompt/README.md](../../../../vendor/dsh/packages/core/system-prompt/README.md) | 遵循 DSH“策略随工具/能力走”惯例：仅当某模拟方法激活时挂载该方法专属规则提示段 | 守住常驻字节上限（[R-015](../../../../openspec/rejected/agent.md#r-015)），长流程仍走按需 Skill |
| **多源 Skill 注册**（`ctx.skills.registerProvider` / `customSkillDirs`） | [vendor/dsh/packages/skill/skill/README.md](../../../../vendor/dsh/packages/skill/skill/README.md)、[skill-filesystem/README.md](../../../../vendor/dsh/packages/skill/skill-filesystem/README.md) | 允许每种商业模拟方法携带自己的按需操作 Skill，而不挤爆 `lead` 基础 preset | 仅挂载受控 pack 内目录，不自动开启环境散落用户目录（[R-011](../../../../openspec/rejected/platform.md#r-011)） |
| **受控程序执行器**（`ctx.ptcRuntime`） | [vendor/dsh/packages/ptc-runtime/README.md](../../../../vendor/dsh/packages/ptc-runtime/README.md)、[tool-executor-ptc/README.md](../../../../vendor/dsh/packages/core/tool-executor-ptc/README.md) | 为蒙特卡洛万次抽样、多期递归、约束优化提供沙箱化、带超时与资源预算的程序执行轨（含实验性 Python 后端参考） | [checks/gates/host-boundary.ts](../../../../checks/gates/host-boundary.ts) 与 [checks/gates/pack.ts](../../../../checks/gates/pack.ts) 硬禁止 `packages/bizsim-pack` 引入 `vendor/dsh/packages/experimental/*`（含 Python PTC）；常规计算首选零依赖同构 TS，重型计算仅可接稳定公开 `@deepseek-ai/dsh-ptc-runtime` Node 后端且产出须固定 `seed` 并经门禁重算核验（[R-003](../../../../openspec/rejected/platform.md#r-003)） |
| **编排脚本 `workflow` vs 固定 Preset `subagent`** | [vendor/dsh/packages/workflow/tool-workflow/README.md](../../../../vendor/dsh/packages/workflow/tool-workflow/README.md)、[agent-preset/README.md](../../../../vendor/dsh/packages/preset/agent-preset/README.md) | `workflow` 适合多主体竞争博弈（Wargame）或大规模平行情景扇出，由脚本循环调用子代理并汇总结构化结果 | **关键机制约束**：DSH shipped 实现中，**只有 `in-process spawn` 能钉独立 `agentPreset` 收窄权限**；`workflow` 的 `agent()` 会继承父组合修订，无法剥夺父工具。因此 **独立 `validator` 与盲审 `panelist` 必须永远坚守固定 preset subagent**，不可被 `workflow` 替代（[R-004](../../../../openspec/rejected/platform.md#r-004)、[R-023](../../../../openspec/rejected/run.md#r-023)） |

---

## 4. 商业模拟的核心切分：「治理不变核」vs「5 个正交定制面」

任何商业模拟方法要能插进同一套产品、同一座驾驶舱、并导出同一份受审计决策简报，设计上必须一刀切出**不变的治理内核**与**正交的可插拔方法面**：

```text
+-------------------------------------------------------------------------+
|                    BizSim 治理不变核 (Governance Kernel)                 |
|  1. 单写者状态机: bsim 独占写入 runs/case-<slug>/state.json               |
|  2. 便携证据包:   input/ + basis/ (B-*, SRC-*, 保密围栏) + history/      |
|  3. 人类决策主权: H0 / H1 / H2 检查点与 DEC-* 账本（禁止模型代签）        |
|  4. 独立复核底座: Red Team 先于 Panel（保留异议）+ 独立 Validator PEV     |
|  5. 唯一终局交付: assessment/DECISION.json -> deliverables/FINAL.md     |
|  6. 只读双树投影: Host 投影 -> Client Studio / Process / Brief / Cases   |
+------------------------------------+------------------------------------+
                                     |  通过 5 个正交定制接口接入
       +--------------+--------------+--------------+--------------+
       v              v              v              v              v
  [1. Intake]   [2. SimEngine]  [3. Playbook]  [4. GatePack]  [5. StudioLab]
   输入适配器     定量/仿真内核     方法 Skill     产物与门禁集    驾驶舱实验室视图
```

按照这一五维接口，主流商业模拟范式都可以统一收敛进同一个内核（汇总表如下），且全部最终落入 `assessment/DECISION.json` → `deliverables/FINAL.md`（守住 [R-034](../../../../openspec/rejected/artifacts.md#r-034)、[R-036](../../../../openspec/rejected/artifacts.md#r-036)）：

| 商业模拟范式 | 1. Intake 输入 | 2. SimEngine 仿真引擎 | 3. Playbook 编排剧本 | 4. GatePack 专属产物与门禁 | 5. StudioLab 驾驶舱实验视图 |
|---|---|---|---|---|---|
| **确定性 What-If**（现有） | BP 文本/附件 | 同构闭式公式树（当前 5 公式扩展至注册表） | `simulate` skill + `analyst` 域分析 | `scenarios/model.json` + 单位/值域/重算门禁 | 滑块 KPI + 龙卷风敏感度 |
| **多期动态经营与现金流**（**推荐第 2 方法**） | BP + 爬坡/排期/资本开支表 | 按月/季 12–36 期状态转移递推 + 多路径策略对比（同构 TS） | 分期节奏建模 + 资金峰值识别指引 | `scenarios/timeseries.json` + 会计恒等式/现金流守恒/回本一致性门禁 | 月度现金流/ARR/盈亏平衡双路径折线 + 谷底缺口标注 |
| **蒙特卡洛风险分布仿真**（[T-003](../../../../openspec/triggers.md)） | BP + 参数不确定区间 | 基于 `seed` 的多次参数抽样（外包确定性引擎执行 N 次轨迹） | 分布选型与相关性声明约束（禁将分布混入 `BASIS.md`，守 `R-032`） | `scenarios/mc-spec.json` + `mc-result.json` + seed 可复现与分位数核验 | P10/P50/P90 概率扇形图 / 破产概率条 |
| **多主体博弈对抗（Wargame）** | 战略命题 + 对手/渠道画像 | 多回合策略收益矩阵 + 可选 `workflow` 多角色回合推演 | 竞争者/客户/监管多方角色指令 + 独立 `validator` 终审 | `scenarios/wargame-rounds.json` + 回合约束绑定 `B-*` 与均衡校验 | 回合推演时间线 / 博弈收益矩阵 |
| **阶段门期权与非 BP 决策**（[T-009](../../../../openspec/triggers.md)） | 经营命题 + 选项上下文（无传统 BP） | 阶段门实物期权树 / 期望价值与止损路径树 | 选项完备性与互斥证伪检查 | `scenarios/decision-tree.json` + 分支概率和与触发器校验 | 决策树分支对比 + 止损/加注触发卡 |

---

## 5. 四个候选架构方案对比与总体推荐

### 方案 A：显性化外骨骼（Legibility & Paved-Road Layer）
- **核心动作**：建立一页式「定制扩展路由表」（落 `docs/engineering/`）、源码自动生成且 freshness-gated 的 `docs/reference/<surface>.generated.md` 定制目录、[openspec/methods/](../../../../openspec/methods/README.md) 领域定制 SOP（避开禁止入库的 `.agents/`），合并 [what-if.ts](../../../../packages/bizsim-pack/src/shared/what-if.ts) 与 [calc.ts](../../../../packages/bizsim-pack/src/lib/calc.ts) 的双份公式定义，并补齐 `bsim explain --gate <name>`（直击 [T-034](../../../../openspec/triggers.md)）。
- **评价**：零破坏、立即降本；但未拆解 6 层方法耦合。

### 方案 B：单包内核化 + 一等 `SimulationMethod` 注册表 + `ctx.bizsim` Seam
- **核心动作**：在 `packages/bizsim-pack` 单包内严格按双 `tsconfig` 与 Client 3 层 DAG 边界（详见 [2026-12-13-technical-seam-and-issue-blueprint.md](2026-12-13-technical-seam-and-issue-blueprint.md)）切分“治理内核”与三层同构“方法插件”：

```text
packages/bizsim-pack/src/
  shared/methods/   <-- Layer A 零 node:* 同构层：单一声明源 registry + what-if 黄金范本 + <method-id> 纯求值引擎
  lib/              <-- 治理不变核：state.json 单写者、B-*/SRC-* 账本、HITL、PEV、FINAL
    methods/        <-- Layer B Node 治理适配器：method-specific gates / explain / Studio 投影 / runner
  host/             <-- 注册 ctx.bizsim Service + 路由 + 围栏
  client/           <-- 守 3 层 DAG，decision/ 与 registration.tsx 按 method_id 挂载 STUDIO_LABS 视图面板
```
- **协议演进**：案件 `state.json` 做向后兼容扩展（如 `method_id` / `methods` 与可选 `input_kind`，缺省即 `'what-if'` / `'bp'`，v7–v11 历史案件全量保持可读可用）。
- **评价**：100% 遵守 [R-002](../../../../openspec/rejected/platform.md#r-002)（单发包）、[R-003](../../../../openspec/rejected/platform.md#r-003)（零第三方运行时依赖）、[R-019](../../../../openspec/rejected/run.md#r-019)（单写者）与 [R-034](../../../../openspec/rejected/artifacts.md#r-034)（唯一简报源）；Fresh Coding Agent 只要模仿 `what-if` 黄金范本并跑通方法契约测试套件，就能在明确边界内扩展新方法。

### 方案 C：多 Bundle 外部生态（`bizsim-core` + 独立伴随方法包）
- **核心动作**：物理拆包为 `core` + 多个可独立 `dsh plugin add` 的外部方法包。
- **评价与延后理由**：虽然最接近 DSH 自身 `base + optional bundles` 形态，但会提前触发 `R-002` 与 `R-011`（跨包组合身份与离线 `./bin/bsim` 脱离 DSH 进程后的发现信任难题）。在当前已对齐“由本仓内部与 Fresh Agent 持续演进”的前提下，维护税远大于收益——应依托方案 B 的 `ctx.bizsim` Seam 留好口子，把物理拆包登记为显式 `T-NNN` Trigger。

### 方案 D：DSH Typed Tool 面 + 条件 PTC / Workflow 仿真轨（正交深化层）
- **核心动作**：在 `ctx.bizsim` 之上，把推演内环的高频契约操作暴露为 DSH 原生 `defineTool`（与离线 CLI 共用同一内核函数），并按方法需求条件挂载 `ctx.ptcRuntime` 或 `workflow`。
- **评价**：与方案 B 高度互补，下文第 7 节从双智能体视角做专门利弊与红线论证。

### 横向对比矩阵

| 评估维度 | 方案 A（显性化外骨骼） | 方案 B（内核 + Method 注册表 + `ctx.bizsim`） | 方案 C（物理多包生态） | 方案 D（Typed Tool + 条件 PTC/Workflow） |
|---|---|---|---|---|
| Fresh Coding Agent 接手可读性 | ★★★★★ | ★★★★★（含 A） | ★★★☆（跨包追踪更重） | ★★★★★（Schema 自解释） |
| 扩展非 What-If 模拟范式柔韧性 | ★☆ | ★★★★☆ | ★★★★★ | ★★★★★ |
| 吃透 DSH 原生原语深度 | ★★ | ★★★★（Cordis Service / Slot / Skill） | ★★★★★ | ★★★★★（Tools / Guard / PTC / Workflow） |
| 与现有 `R-NNN` 负知识兼容度 | 完全兼容 | 完全兼容 | 需 Reopen `R-002` / `R-011` | 完全兼容（坚守单写者与独立 PEV） |
| 长期维护税 | 极低 | 中低 | 高 | 中（需增量 replay/snapshot 覆盖） |

**推荐组合路线**：以 **A + B 为主骨架**，用 **1 个真实的第二 BP 模拟方法**作垂直验证靶子防止过度抽象，并同步引入 **D 中经红线约束的高 ROI 切片**；**C 保留为触发式演进路径**。

---

## 6. BP 场合第二模拟方法选型论证：首选 `multi-period-cashflow`

在 BP 场景下，候选的第二方法主要有四个：**多期动态经营与现金流路径对比（`multi-period-cashflow`）**、**蒙特卡洛风险分布仿真（`monte-carlo`）**、**多主体竞争博弈对抗（`wargame`）**、**阶段门期权 / 非 BP 决策树（`decision-tree`）**。

综合真实 BP 决策痛点、管理者可读性与对框架柔韧性的验证价值，**强烈推荐将 `multi-period-cashflow`（多期动态经营与现金流/路径对比推演）作为第 2 个内置方法**，理由有四：

1. **命中真实商业计划书最致命的“生死盲区”**：
   看多类典型 BP（连锁门店从试点到大规模扩张、重资产自建仓 vs 轻资产 3PL 分阶段外包、SaaS 按席位向按量混合定价切换期的 ARR 与现金 J 曲线、大额授信账期下的营运资金缺口、并购现金+对赌分期支付的流动性覆盖），决定企业生死的几乎从不是“某个月的静态单位经济模型”，而是**时间轴上的错配**：爬坡滞后、现金流谷底（Cash Trough 金额与爆发月份）、回本周期（Payback Period）以及“一次铺开 vs 分期试点”两种扩张节奏的现金安全垫差异。单期标量 `calc.runway.v1`（`cash / monthly_burn`）完全无法刻画这些核心经营事实。
2. **管理者一眼看懂，直接支撑 H1/H2 拍板**：
   相比概率分位数或博弈矩阵，普通商业决策者对“第 N 个月现金见底需要多少过桥资金、分阶段方案 vs 激进方案的峰值资金占用差多少、什么时候打平回本”有极强直觉，能在 H1（走直接定案还是候选路径比较）和 H2（采纳哪条执行路径）提供硬定量依据。
3. **对柔韧框架做“最充分的第二消费者检验”**：
   如果第 2 个方法只是“再加 3 个静态乘法公式”，框架并没有真正变柔韧。`multi-period-cashflow` 会实打实逼出 4 个核心抽象：
   - **输入结构从标量升维到时间参数表**（期初现金、爬坡曲线、分期 CapEx 事件、应收/应付账期天数）；
   - **输出结构从单值升维到时间序列轨迹 + 关键摘要指标**（每期收入/成本/经营现金流/期末现金 + 最低现金水位、见底月份、累计峰值融资需求、回本月份）；
   - **多策略路径对比**（同套 Basis 下比较不同排期策略，如 `immediate_rollout` vs `phased_pilot`）；
   - **全新门禁与 Studio 视图**（会计恒等式守恒校验 `EndingCash_t == EndingCash_{t-1} + NetCashFlow_t`、起止期与 `B-*` 口径对齐校验，以及前端双曲线叠加与拐点标注视图）。
4. **工程风险可控，且是后续方法的天然地基**：
   - 它可以**纯靠零依赖确定性 TypeScript**（Host 与 Browser 同构）完整实现，100% 符合 [R-003](../../../../openspec/rejected/platform.md#r-003)，同时允许在浏览器 Studio 实时调爬坡速度/账期滑块重算曲线。
   - **平滑解锁 Method #3 与 #4**：一旦 `multi-period-cashflow` 的轨迹求值器 `runTrajectory(spec, params)` 稳定，Method #3 **蒙特卡洛仿真（`T-003`）**只需在外层套一层参数分布与固定 `seed` 多次调用，即可自然得到 P10/P50/P90 现金流扇形带与资金断裂概率，无需另起炉灶；Method #4 **Wargame 竞争博弈**则可专注接 DSH `workflow` 处理多回合策略互动。

---

## 7. 双智能体视角深度评估：Typed Tool + PTC/Workflow 对 Coding Agent 更好吗？

评估框架改造时，必须严格区分两个容易混淆的角色（参见 [AGENTS.md](../../../../AGENTS.md) 与 [CONTEXT-MAP.md](../../../../CONTEXT-MAP.md)）：
- **Runtime Agent（运行态代理）**：跑在 DSH 会话里，执行商业分析、建模、校验的 Lead / Analyst / Critic / Panelist / Validator；
- **Coding Agent（维护态代理）**：接手本仓代码、新增模拟方法/UI/门禁/测试的 Fresh Agent。

如果只是为了让 Runtime Agent 少敲命令行而堆砌两套工具，反而会**恶化 Coding Agent 的维护负担**。但若遵循下面**“4 项收益 + 3 条红线”**的设计约束，DSH 原生 Typed Tool + 条件 PTC/Workflow 对 **Coding Agent 也是显著更优的工程选择**：

### 7.1 对 Coding Agent 的 4 项实质利好

1. **消灭跨层手工对齐税，把漂移拦在编译期**：
   目前 Lead 通过 `bash ./bin/bsim ...` 调 CLI，一条能力要同时维护「`src/lib/` 实现 → `scripts/bsim/` 参数解析 → 预设/Skill 命令行示例文本 → 门禁校验」。历史教训已记录在 [R-018](../../../../openspec/rejected/agent.md#r-018)（影子命令清单漂移）与 [R-027](../../../../openspec/rejected/run.md#r-027)（全局可变 flag 漂移）。改为 `defineTool` + Zod/JSON-Schema 参数声明后，工具输入输出与错误码由 TypeScript 编译器和单一注册表同时消费，少一层脆弱的文本拼装契约。
2. **知识与 `vendor/dsh` 100% 同构，直接复用上游测试与防御基础设施**：
   按 `_digested/harness-idea/02-legibility.md` 的洞察，Fresh Coding Agent 在 DSH 生态里最省脑力的方式是“一套语法走天下”——使用 `defineTool`、`ctx.tools.guard()`、`ctx.systemPrompt.section()`、`ctx.skills`，就能直接套用 `vendor/dsh` 的 cookbook 与 `tool-testkit` / `dsh-agent-loop` 测试夹具，并在未来按 [T-032](../../../../openspec/triggers.md) 逐步替换脆弱的 bash 字符串正则安全围栏（[egress.ts](../../../../packages/bizsim-pack/src/hitl/egress.ts)）。
3. **新增模拟方法不再需要手工修改 `lead` 常驻 prompt**：
   通过 `ctx.tools.register(toolDef, { when })` 与方法级 `ctx.systemPrompt.section()`，方法专属的建模/计算工具和规则仅在该方法激活时注入模型视野，并自动进入源码生成的目录索引。Coding Agent 加方法时不用去碰 [presets/lead/preset.patch.yml](../../../../packages/bizsim-pack/presets/lead/preset.patch.yml) 的常驻字节天花板（守住 [R-015](../../../../openspec/rejected/agent.md#r-015)）。
4. **用只读契约自省工具根治“翻源码猜门禁”问题（[T-034](../../../../openspec/triggers.md)）**：
   一个只读的 `bizsim_explain`（或等价自省查询）能把任意 phase / gate / schema 的真实要求与缺失字段结构化返回给 Runtime Agent，同时让 Coding Agent 在编写“新门禁”时自带可机器检验的元数据说明（减少文档与 gate 校验代码脱节）。

### 7.2 防止反噬 Coding Agent 的 3 条硬红线

若不守住以下三条红线，引入 Typed Tool + PTC/Workflow 就会让维护成本翻倍：

1. **红线一：Thin Adapter 单一核心实现（严禁两套逻辑）**
   - 全部业务规则、状态迁移锁与门禁校验**唯一驻留在 `src/shared/methods/` + `src/lib/`**。
   - 保留的 `bsim` CLI（支撑离线校验、无 DSH 进程脚本、用户/CI 排障与便携案件 `./bin/bsim`）与 DSH Typed Tool **都只能是同一套核心函数的 20 行薄适配器**，共用同一套输入验证与错误码。绝不允许 CLI 实现一套校验、Tool 又手写一套。
2. **红线二：最小必要工具面（决不把 20+ CLI 动词全包成 Tool）**
   - `scripts/bsim` 共有近 20 个命令（`export`/`import`/`archive`/`purge`/`migrate-case`/`setup`/`doctor`/`uninstall` 等大量属于运维与部署生命周期）。
   - Typed Tool **只暴露高频、强契约的推演内环动作**（典型 4–5 个：读案件快照与门禁说明、执行当前方法计算内核、执行指定 gate 检查、发起受控相位推进），写操作依然通过共享单写者锁（[R-019](../../../../openspec/rejected/run.md#r-019)）落盘 `state.json`，运维命令仍留 CLI。这样既不撑爆模型上下文/KV Cache，也不让 Coding Agent 维护臃肿的 Tool 表面和海量 snapshot。
3. **红线三：PTC / Workflow 按方法条件挂载，且绝不越权替代独立 PEV**
   - 对轻量确定性方法（`what-if`、`multi-period-cashflow`），保持同构 TS 直接计算，**不强制经 PTC 沙箱**；仅当后续引入万次级蒙特卡洛/优化求解或 Wargame 多回合博弈时，才按 `when` 条件激活 `ctx.ptcRuntime` 或 `workflow`。
   - **独立 `validator` 与盲审 `panelist` 必须继续使用固定 `agentPreset` 的 `in-process spawn`**，不走 `workflow`（避开子上下文继承父工具的权限泄漏风险，守住 [R-004](../../../../openspec/rejected/platform.md#r-004) 与 [R-023](../../../../openspec/rejected/run.md#r-023)）。

---

## 8. 建议的分期演进路线与待收敛问题

本研究若定性推进，建议拆分为以下 4 个渐进波次（每次均可单独验收、随时停靠），外加 1 条延期触发器：

| 波次 | 核心交付物 | 主要解决的问题 |
|---|---|---|
| **Wave 1：显性化外骨骼与公式单源收敛** | ① `docs/engineering/` 定制路由指南；② 源码自动生成且 freshness-gated 的定制全景目录；③ `openspec/methods/` 新增 BizSim 定制 SOP；④ 合并 `what-if.ts` 与 `calc.ts` 的重复公式注册表，并补 `bsim explain` 契约自省能力 | 立即让 Fresh Coding Agent 看清全仓定制面；消除双份公式漂移；先行缓解 [T-034](../../../../openspec/triggers.md) |
| **Wave 2：治理内核与 `SimulationMethod` 注册表（单包内）** | ① 抽离核心内核与一等 `SimulationMethod` 接口（Intake / SimEngine / Playbook / GatePack / StudioLab）；② 把 `what-if` 重构为第 1 个内置黄金范本；③ 在 Host 注册 `ctx.bizsim` 服务并打通 Studio 按方法插件化视图渲染；④ 协议兼容升级（向后兼容 v7–v11） | 完成“治理不变核 vs 方法插件面”物理分层，建立可供 Fresh Agent 照抄的单一事实源 |
| **Wave 3：BP 第二模拟方法垂直切片（`multi-period-cashflow`）** | 实现 12–36 期经营现金流与多路径对比引擎、会计守恒/回本一致性门禁、方法 Skill，以及 Studio 双路径折线/谷底缺口可视化视图 | 用真实 BP 高频场景实证新框架的柔韧性，验证非标量时间序列推演全链路，并为后续蒙特卡洛（[T-003](../../../../openspec/triggers.md)）铺好轨迹求解器地基 |
| **Wave 4：推演内环 Typed Tool 薄壳 + 按需执行轨** | 把 4–5 个高频推演内环动词封装为同核 Thin-Adapter DSH Typed Tool（配 `ctx.tools.guard` 与 keyless snapshot/replay），并为后续蒙特卡洛 / Wargame 预留条件式 PTC / Workflow 接缝 | 让模型交互摆脱字符串拼接猜格式，与上游 `vendor/dsh` 工具与安全模型完全同构 |
| **延后 Trigger（`T-NNN`）** | 登记“独立外部团队需单独发版商业模拟包”的可观测触发条件 | 在条件触发前坚决不提前拆包（守住 [R-002](../../../../openspec/rejected/platform.md#r-002)），触发后基于 `ctx.bizsim` Seam 平滑拆出伴随 bundle |

### 推进 `已定性` 与拆卡前待拍板的 4 个收敛问题

1. **Wave 1 与 Wave 2 的推进节奏**：是先单独快速落地 Wave 1（外骨骼 + 单源公式 + `explain`），还是将 Wave 1 的自动目录与 Wave 2 的 `SimulationMethod` 注册表合并立项，避免文档结构刚建好就随重构挪动？
2. **协议兼容性口径**：新引入 `method_id` / `methods` 字段时，是按现行版本策略直接升级 `RUN_SCHEMA_VERSION` 到 `12`（缺省回退 `'what-if'` 以零成本兼容 v7–v11），还是沿用扩展字段保持同版本号？
3. **`multi-period-cashflow` 的首版边界**：首版采用“月度/季度固定步长 + 收入/毛利/固定费用/CAC 获客支出/CapEx/应收应付账期 → 经营现金流与期末现金”的最小闭环就足够支撑 BP 扩张/TCO/SaaS 爬坡决策，还是需要额外引入融资/借贷利息科目？
4. **Wave 4 首批 Typed Tool 精确清单**：首批是先只上“只读自省 + 计算 + 门禁”（零状态写风险），还是连同“受控相位推进 `advance`”一并升格为 Typed Tool？
