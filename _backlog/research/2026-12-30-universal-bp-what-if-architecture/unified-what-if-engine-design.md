---
topic: 2026-12-30-universal-bp-what-if-architecture
intent: 设计单一极强的统一 What-If 因果推演引擎（受治理有限算子 DAG + 单期/多期递推一体 + 4 大内置分析视角），厘清与 R-032/R-033 的治理边界及防 LLM 建模踩坑机制。
---

# 统一通用 What-If 因果推演引擎技术设计草案

> **目标**：彻底替换“9 条写死公式的旧 `what-if`”与“手填营收数组、预设固定科目的旧 `multi-period-cashflow`”，在不引入任意代码执行与 Greenspun 影子语言的前提下，构建**零运行时依赖、Host/CLI/Browser 三端同构、每条算式白纸黑字可审查**的统一 What-If 因果引擎。

---

## 1. 核心张力与 `R-032` / `R-033` 责任重构

### 1.1 为什么过去不敢放开“9 条死公式”？
在 [R-032](../../../openspec/rejected/artifacts.md#r-032) 与 [2026-12-29 红蓝对抗](../../_archive/research/2026-12-29-simulation-engine-architecture/red-blue-architecture-duel.md) 中，团队曾合理拒绝“让 LLM 在案例里写自由公式图”，核心担忧是：**怕模型自己编一条漏掉关键成本/退货/税费的错公式，程序照算完还给亮绿灯（自编自证）**。

但为了替红队和专家“提前把每种生意的正确公式写死进 TS 代码”，代价是**彻底丧失对探索型 BP 的通用性**——因为探索型 BP 的商业模式本来就是新的、非标的，代码永远穷举不完。

### 1.2 重新划清「确定性引擎责任」vs「对抗审查与人类责任」

| 责任方 | 唯一负责守住什么 | 绝不冒充什么 |
|---|---|---|
| **确定性引擎（程序）** | ① 算术 100% 准确、可复现（固定 `seed`）；② 强量纲代数校验（守 [R-033](../../../openspec/rejected/artifacts.md#r-033)，禁混币种与隐式缩放）；③ 拓扑无环、受控算子集、零黑盒脚本/零 `eval`；④ 自动将整张因果图投影为**可读中文算式表**与血缘链（`basis_refs` / `conditional_refs`）。 | 不替行业专家判断“这家公司是不是忘了交税/忘了算售后损耗/留存假设是否太乐观”。 |
| **红队（`critic`）+ 专家团（`panelist`）+ 独立 `validator` + 人类** | 直接审阅程序自动投影出的**透明公式树**，专门打击**建模漏项、因果方向错误、隐性乐观假设、缺少关键二阶约束**，并在 `basis_authorize` / PEV-A / H1–H2 把关。 | 不心算任何衍生数字（所有数值一律经确定性引擎计算与重算校验）。 |

### 1.3 治理前置条件（诚实走变更流程）
若本草案定性进入落地，涉及调整 [R-032](../../../openspec/rejected/artifacts.md#r-032) 的适用边界，必须：
1. 发起 **`class: protected` 的 OpenSpec 变更**，显式声明 `Supersedes: R-032`（精炼其边界为：**“禁止散文心算与黑盒代码/不可审计表达式；允许受强量纲校验、无环有限算子、且强制投影供红队与人类审查的因果 DAG”**），取得人类 `Approval`；
2. 对 `v7–v14` 历史案件（旧 `model.json` / `timeseries.json` 等）保持只读兼容读取，不破坏既有归档快照与可复现证据。

---

## 2. 最小受治理因果图（Governed Causal DAG）契约草案

原则：**克制表达力，宁可拒绝复杂精算也不重造图灵完备 DSL**（防 Greenspun 第十定律）；全程纯 JSON 结构 + 确定性 TS 求值器，零 `eval` / `Function` / 正则表达式求值、零第三方运行时 npm 依赖，Host / `bsim` CLI / 浏览器 `<16ms` 滑块共享同一求值内核。

### 2.1 四类受控节点

| 节点类型 | 作用 | 关键字段与护栏 |
|---|---|---|
| `input` | 模型叶子输入 | 必须显式绑定 `basis_ref`（`B-*`）或声明为 `solved_for` 未知占位（仅限 Goal-Seek）；可选不确定性分布元数据 `dist: { kind: 'triangular' \| 'uniform' \| 'normal_truncated', low, mode?, high }`（仅供 Monte Carlo 视角使用，绝不污染 `推演依据` 正向基线）。 |
| `formula` | 单期确定性算式节点 | 仅允许**极小纯算子集**（~11 个）：`add`, `sub`, `mul`, `div`, `min`, `max`, `clamp`, `ceil`, `floor`, `if_gt`, `step_tier`（阶梯分档，用于阶梯人力/折扣/服务器扩容）；零副作用、零动态脚本、除零明确 `null`/fail-closed。 |
| `stock` | 多期状态递推节点 | 支持 `prev(node_id, init_ref)` 与 `lag(node_id, k_periods, init_value)`；`horizon === 1` 时直接取初值，**`horizon = 3..60` 时自然支持客户存量池、留存/流失演化、产能爬坡、研发里程碑烧钱、应收滞后与期末现金结余**，彻底告别旧 `multi-period-cashflow` 的“手填营收数组”。 |
| `summary` | 跨期聚合输出节点 | `sum`, `min`, `max`, `avg`, `first_period_gte`（首次达标/回本期数，复用统一 `payback_kind` 诚实分类）, `ending`（末期值），可直接标注为关键决策 KPI（`is_headline: true`）。 |

### 2.2 统一时间维度
- **`horizon = 1`**：静态单期单元经济 / 保本推演；
- **`horizon = 3..60`**（配统一 `period_unit: 'week' | 'month' | 'quarter' | 'year'`）：多期动态路径推演。
- **情景对比 `scenarios[]`**：仅声明相对基准的 `overrides`（如关键输入值、上线推迟期数、试点规模系数）与 `trigger` / `human_owner`；`SCENARIOS.md` 的 `## Scenario Matrix` 继续维持与 `scenarios[]` 1-to-1 强对账。

### 2.3 四道确定性门禁守卫

1. **拓扑与规模硬护栏**：强制校验 DAG 无环（当期边严格拓扑排序；跨期引用仅允许通过显式 `prev`/`lag`），设定节点数上限（如 `<= 80`）与期数上限（`1..60`），防止爆炸图或不可读模型。
2. **强量纲代数推导（严守 `R-033`）**：
   - `add` / `sub` / `min` / `max` / `clamp` / `step_tier` 两侧量纲必须一致（如均為 `CNY/month`），混币种或混规模（`万元` vs `元`）直接 FAIL；
   - `mul` / `div` 自动推导复合量纲（例如 `CNY/unit * unit/month -> CNY/month`、`CNY / (CNY/month) -> months`），复用并扩展现有 `primitives.ts` 中已分离的「速率 vs 时长」类型系统；
   - `if_gt` 条件两侧须同量纲，真假分支须同量纲；输出单位声明必须与推导结果匹配。
3. **自动血缘与 `conditional_refs` 精确透传**：
   - 每个 `formula` / `stock` / `summary` 节点的 `basis_refs` 与 `conditional_refs` 由图依赖闭包**程序自动算出**（彻底消灭手工漏标暂估项的风险）。
4. **强制透明公式投影**：
   - `bsim calc --project` 自动把每条输出翻译成人类可读的 `## Causal Model` 公式表（中文节点名 + 可读算式表达式 + 单位 + 上游 `B-*` + 是否含暂估），同时作为 `critic` / `panelist` / `validator` 审查漏项与浏览器展示「为什么是这样」的单一事实源。

---

## 3. 同一模型上的 4 大内置求解视角（零切换引擎）

一套因果图落盘后，引擎直接提供 4 种互补求解视角，用户和模型**完全无需在不同引擎之间跳转**：

| 视角 | 解决的探索型 BP 关键问题 | 确定性实现机制 | 输出亮点 |
|---|---|---|---|
| **① 方案对比与滑块试算**（What-If / Scenarios） | “如果我们选试点方案 vs 激进方案，或者把获客价/上线延迟调一下，结果怎么变？” | 前向拓扑求值（浏览器纯内存 `<16ms` 重算，守 `R-037`） | 关键 KPI、多策略轨迹曲线、因果拆解瀑布、一键压力挑衅 |
| **② 自动敏感性龙卷风**（Tornado） | “模型里 15 个假设，哪 3 个动一下整个盘子就塌？哪个其实无所谓？” | 对每个可变 `input` 做对称/按范围扰动（如 `±20%` 或 `low/high`），计算目标 KPI 变动幅度并排序 | 龙卷风横向排名图 + 自动点名 Top 3 生死假设 |
| **③ 未知假设反向求解**（Goal-Seek / Reverse Breakeven） | “未来真实转化率/客单/良率我真不知道，别逼我猜——**至少做到多少才不亏/才 18 个月回本？**” | 针对声明 `solved_for_basis_ref`（须在 `basis.json` 确认 `status: missing` 或 `conditional`，严守 `eligibleBasisForCalc` 不把缺失值塞进正向输入）的单一未知输入，用确定性二分/割线法求解满足目标红线（如 `ending_cash >= 0`、`payback_months <= 18`）的临界值；若区间内无解或非单调，诚实报告无解/多解 | “最低成立红线”醒目徽章 + 让决策者判断现实中做不做得到 |
| **④ 区间不确定性仿真**（Monte Carlo，承接 [T-003](../../../openspec/triggers.md)） | “每个假设我只能给个大概区间，5 个不确定性叠加在一起，**这计划活下来的概率到底有多少？**” | 固定 `seed` 的零依赖确定性 PRNG（如 `mulberry32` / `sfc32`），对挂了 `dist` 的输入做 1,000–5,000 次联合抽样（可选简易秩相关约束），重跑同一因果图 | **存活/达标概率**（如 `62%` 概率不断流）、**P10/P50/P90 扇形分布带**、**方差贡献排行**（回答最值得先花钱调研哪个未知数） |

> **关键工程红利**：上述 4 个视角共用同一套图求值函数 `evaluateCausalModel(model, overrides)`，**一次建模同时解锁全部 4 种说服力视角**；而且 `scenarios/` 依然只有一份权威模型文件，彻底消灭双账本脑裂。

---

## 4. 防 LLM 建模踩坑机制：蓝图库（Blueprints）与校验闭环

开放有限算子 DAG 后，最大的运行时风险是 LLM 一次写错拓扑或量纲、反复试错触发熔断（[T-034](../../../openspec/triggers.md)）。为此配套三道“铺好路”的防护：

1. **探索型 BP 建模蓝图库（Blueprints，替代垂类引擎）**
   - 作为可复用参考骨架（附带最小过检 DAG JSON + **常见漏项红队检查清单**）挂在现有 `bizsim_methods`（或后续演进为 `bizsim_blueprints`）按需返回：
     - `growth-ramp-cashflow`：**新业务扩张与现金流爬坡**（替代旧 `multi-period-cashflow` 成为 1 号通用财务蓝图）；
     - `subscription-cohort`：**订阅 / 留存 / 复购增长池**（客户存量获取→留存→流失→NRR）；
     - `rd-milestone-runway`：**硬科技 / AI / 新药研发里程碑与融资跑道**（前 N 期零收入烧钱→关键突破→商业化）；
     - `unit-econ-channel`：**通用单元经济与渠道验证**（售价→折扣→平台/渠道费→交付履约→边际贡献→固定费用）；
     - *(可选参考)* 既有投流退货、备货周期、团购分流等细分运营模式亦可浓缩为精简蓝图或红队检查项，不再占用独立引擎与专属 React Lab。
2. **明确清晰的报错定位与一次修正提示**
   - 量纲校验与拓扑校验的报错必须直接返回 `{ node_id, expected_dim, actual_dim, suggestion }`（接入现有 `gate-hints.ts`），让模型 1 轮修对而非翻包源码。
3. **预留远期正交扩展位**
   - 保持现有开闭 `SimulationMethod` 注册表，但明确：**只有当真实探索型 BP 遇到因果图表达不了的数学结构**（如多阶段概率分叉+逆向归纳 `decision-tree`、或对手动态反制 `wargame`）时，才按 Trigger 注册第 2、第 3 个独立引擎。
