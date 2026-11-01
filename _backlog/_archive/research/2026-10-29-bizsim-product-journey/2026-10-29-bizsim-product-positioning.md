---
topic: BizSim 产品定位与输入契约
intent: 初步定下产品定位、输入准入与拒绝/缺口策略；结论已被同题主分析吸收，保留作前身证据。
---

# BizSim 产品定位与输入契约研究

- date: 2026-10-29
- state: research complete; recommendation captured; no implementation
- owner: product / intake / cockpit
- consumers: unified product journey program and `2026-10-29-bizsim-product-journey` issue
- superseded_by: [product-definition.md](product-definition.md)
- evidence: repository contracts and source inspection; no live UI or test run collected in this research

---

## 0. 结论先行

BizSim 不是一个“把 BP 丢给 AI 让它分析”的插件，也不是预测器、方案生成器或自动决策器。

它应该被明确定位为：

> **面向一个具体经营决策的有界方案评审。**
> 用户提交一个已有的商业方案、BP 或预案，并说明“现在要决定什么”；BizSim 在明确的时间范围、约束和证据边界内，比较可行路径，生成带依据、反方、缺口、触发条件和人工决策卡的 Decision Brief。最终采纳、修订、替代或拒绝由人决定。

最小产品句式：

```text
一个业务问题 + 一份已有方案/BP + 明确的决策边界
    -> 有界的方案比较与 what-if 推演
    -> A/B/C 等候选路径、依据、反方、缺口、下一步
    -> 人做最终决定
```

这一定义保留了仓库已有的核心方法（Basis、Scenario、Panel、PEV、FINAL），同时把用户能理解的主线从“复杂的推演流程”改成“帮助我判断一个方案是否值得推进，以及有哪些更合理的路径”。

## 1. 仓库已经真实拥有的产品能力

### 1.1 核心方法已经相当清楚

现有文档和代码共同支持下面的链路：

1. BP intake：抽取 claims、numbers、assumptions、gaps。
2. Simulation Basis：把输入声明成 `B-*`，记录来源、用途、状态和缺口。
3. Scenario model：用确定性公式和 base/alternative 场景比较影响。
4. Analyst / red team / expert panel / PEV：形成独立证据、反方和验证结果。
5. Decision Brief：把 recommendation、crux、against、gaps、ask 和 provenance 汇总。
6. Human decision：人记录路线和最终 disposition，BizSim 不替人采纳。

证据：

- [`README.md`](../../../README.md) 的产品描述和 `What it does`。
- [`docs/design/30-simulation-method.md`](../../../../docs/design/30-simulation-method.md) 的 BP -> Basis -> Scenario -> Brief 方法。
- [`docs/CONTEXT.md`](../../../../docs/CONTEXT.md) 的 Business Simulation、Scenario、Candidate、Decision Brief 定义。
- [`packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`](../../../../packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md) 的阶段最小合同。
- [`openspec/specs/decision-brief/spec.md`](../../../../openspec/specs/decision-brief/spec.md) 的终端输出契约。

### 1.2 case 不是聊天会话

一个 case 只回答一个业务问题；`runs/case-<slug>/` 是这个问题的完整产品状态。新问题或修正后的 BP 应创建新 case，材料性重跑才留在原 case。

证据：

- [`docs/CONTEXT.md`](../../../../docs/CONTEXT.md) 的 Workspace and case。
- [`packages/bizsim-pack/scaffold/AGENTS.md`](../../../../packages/bizsim-pack/scaffold/AGENTS.md) 的 case invariant。
- [`docs/design/10-architecture.md`](../../../../docs/design/10-architecture.md) 的 Workspace and case。

这意味着用户入口不应叫“新会话”或暗示它只是聊天；入口应表达为“新建推演/评审一个新问题”，继续已有问题则必须打开已有案件。

## 2. 为什么现在对用户显得含糊

### 2.1 产品承诺和入口字段不在同一抽象层

README 和内部方法要求用户最终确认：

- decision question
- time horizon
- success measures
- fixed constraints
- decision preferences
- decision owner
- non-goals
- risk posture
- top unknowns

但新入口只收：

- question
- slug
- BP text/file
- run type

证据：

- 入口表单在 [`packages/bizsim-pack/src/client/client.js`](../../../../packages/bizsim-pack/src/client/client.js) 的 `NewCaseForm`。
- Host 校验在 [`packages/bizsim-pack/src/cockpit/new-case.mjs`](../../../../packages/bizsim-pack/src/cockpit/new-case.mjs)。
- H0 实际需要的内容在 [`packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`](../../../../packages/bizsim-pack/presets/lead/skills/intake/SKILL.md)。

用户看见的是“请提供 BP”，但不知道 BP 至少要支持哪一个决定，也不知道输出会如何比较方案。

### 2.2 三种 run type 被暴露成平行选项，却没有产品含义

表单把 `quick_review`、`stress_test`、`decision_review` 都显示为“评审类型”，但用户界面没有说明：

- `quick_review` 是轻量评审，不要求 panel/PEV；
- `stress_test` 增加 panel 和 PEV-A；
- `decision_review` 增加候选方案、PEV-C 和更深的验证。

内部 roster 和 gate 差异存在，但不是用户可理解的选择说明。证据：

- [`packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`](../../../../packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md) 的 roster。
- [`docs/design/20-roles.md`](../../../../docs/design/20-roles.md) 的 run-type roster。
- [`packages/bizsim-pack/src/lib/check.mjs`](../../../../packages/bizsim-pack/src/lib/check.mjs) 的 phase gates。
- 表单文案在 [`packages/bizsim-pack/src/client/client.js`](../../../../packages/bizsim-pack/src/client/client.js) 的 `level.*` 和 `new.type`。

这会让用户误以为三种类型只是“分析深浅”，却不知道它们决定输出是否有候选方案比较和独立验证。

### 2.3 用户填写的 question 当前会丢失

新表单提交 `question`，route 也把它传给 `createCase()`；但 `createCase()` 调用 `initRun()` 时没有传入 question。`initRun()` 因此使用 `writeRunMd()` 的默认值 `TBD in H0.`。结果是：

- 用户填写的问题没有成为 case 的问题身份；
- Cases 列表可能仍显示 `(H0 pending)`；
- Lead 必须再次从 BP 推断并在 H0 写问题；
- “入口要求你填问题”的产品承诺与运行结果不一致。

证据：

- [`packages/bizsim-pack/src/cockpit/new-case.mjs`](../../../../packages/bizsim-pack/src/cockpit/new-case.mjs) 的 `createCase()`。
- [`packages/bizsim-pack/src/lib/init.mjs`](../../../../packages/bizsim-pack/src/lib/init.mjs) 的 `initRun()` 和 `writeRunMd()`。
- [`tests/lib/cockpit/new-case.test.mjs`](../../../../tests/lib/cockpit/new-case.test.mjs) 当前只断言产物存在，没有断言 question 落盘。

这是行为缺陷，不是文案问题。

### 2.4 新入口解决了“从哪里开始”，没有解决“什么输入才合格”

现有入口已经有 Start guide 和 Cases header CTA，也支持粘贴 BP 或读取文件；这部分不应重复建设。

但入口没有：

- 一个可直接照抄的合格问题示例；
- 一个说明 BP/方案材料最低要包含什么的模板；
- 对“预测未来”“写一份方案”“泛泛分析”“法律/税务意见”等不适用请求的友好拒绝；
- 对缺少时间范围、成功标准、约束、方案选项的分层引导；
- 提交前的“我们会产出什么”预期说明。

因此“入口已存在”不等于“产品已被解释清楚”。

## 3. 建议的产品契约

### 3.1 一个 case 只允许一个主决策

合格的主问题应能改写为：

```text
在 [时间范围] 内，面对 [约束/风险偏好]，我们是否应当
[采纳/修订/替代/拒绝] [某个方案/预案/经营动作]？
```

也可以是比较式：

```text
在 [时间范围] 内，方案 A、B、C 哪条路径最值得推进？
```

“为什么市场不好”“帮我分析一下公司”“给我一个商业计划”都不是可直接进入推演的主决策；它们需要先被改写成一个要作出的选择。

### 3.2 合格输入的最低集合

首个用户入口应把输入分成“必须有”“最好有”“可由 BizSim 提取/标记”三层。

**必须有**

1. 一个单一的决策问题，包含要做出的选择或处置动作。
2. 一份已有 BP、方案、预案或相关业务材料；不是要求 BizSim 从零发明商业计划。
3. 至少一个被评估的方案/路径，或在问题中明确当前方案是什么。

**最好有**

1. 决策时间范围或复查日期。
2. 成功标准/关键指标。
3. 固定约束（预算、团队、合规、时间、不可逆性等）。
4. 已知候选方案 A/B/C，或说明“需要 BizSim 从材料中整理候选路径”。
5. 决策人/负责人和风险偏好。

**由 BizSim 处理，但必须显式呈现**

1. BP 中的 claims、numbers、assumptions、gaps。
2. 缺失数字、冲突数字和不可靠来源。
3. base/upside/downside 或候选路径的差异。
4. 哪些事实需要补证据，哪些结论只是有界假设。

“最好有”缺失时不应被模型默默补齐；应在 H0 或结果中显示为缺口、假设或需要确认的边界。

### 3.3 输入准入分为硬拒绝和软引导

为了避免把“文案质量”伪装成机器 gate，入口只对可判断的产品边界做硬拒绝，对内容完整度做引导。

**硬拒绝**

- 没有 BP/方案材料；
- 问题不是经营决策或方案评审，而是要求预测、自动下注、从零写方案、闲聊/总结；
- 要求法律、税务、审计或合规意见；
- 一次提交多个互不相关的决策问题；
- 要求 Monte Carlo、概率预测或无证据的确定性承诺；
- 缺少任何可识别的被评估方案/动作。

拒绝不应是冷错误，而应告诉用户：这个插件做什么、需要什么，以及一个可复制的提问模板。

**软引导**

- 缺时间范围：提示“补充决策时点或复查日期”；
- 缺成功标准：提示“补充什么算成功/失败”；
- 缺约束：提示“补充不能违反的预算、团队、合规或时间条件”；
- 缺备选路径：提示“列出 A/B/C，或允许 BizSim 从 BP 中整理候选”；
- 数据不足或冲突：提示“缺口会保留，不会自动填数字”。

软引导可允许进入 H0，但 H0 卡必须把缺口和影响说清楚；它不能悄悄变成一份看似确定的 recommendation。

### 3.4 首版用户-facing scope

建议首版只对外承诺一种主任务：

> **Decision Review：评估一个已有方案/预案是否值得推进，并比较有限数量的候选路径。**

用户入口默认使用 `decision_review`。`quick_review` 和 `stress_test` 作为内部执行强度或后续入口，不在首屏作为三个无解释的平行选择。

这个选择是基于用户主问题，而不是基于最容易实现的 pipeline：如果首版只开放 `quick_review`，它能证明 BP 到 brief 的流程，却无法兑现用户最关心的“方案 A / 方案 B 哪个更合理”。

**首版包含**

- 新建 case 和明确的决策问题；
- BP/方案内容的粘贴或文件读取；
- H0 的问题、范围、成功标准、约束、风险偏好确认；
- Basis/source ledger 和可见缺口；
- 确定性 what-if 场景，不做预测分布；
- 受限数量的候选路径比较；
- red team / 独立评审证据；
- Decision Brief / FINAL；
- H1/H2 人工决定、复查触发和责任人。

**首版不包含**

- forecast、概率预测、Monte Carlo；
- 自动采纳、自动执行或自动替人拍板；
- 从零生成完整商业计划；
- 法律、税务、审计、投资保证；
- 无批准的开放式网络研究；
- 多个业务问题合并成一个 case；
- 把 cockpit 当作写入或回答 HITL 的地方；
- 把 `quick_review` / `stress_test` 的内部差异包装成用户必须理解的工程选项。

### 3.5 输出承诺

完成后用户应至少拿到一份 Decision Brief，而不是一堆模型日志：

1. **判断**：当前更支持推进、条件推进、不推进、修订或选择替代路径中的哪一种。
2. **比较**：候选 A/B/C 各自的适用条件、主要收益、主要风险和不可逆点。
3. **依据**：关键 `B-*` / `SRC-*` / `D-*` 和哪些是事实、假设、缺口。
4. **情景**：基准和关键替代情景；数字有单位、期间、公式和来源。
5. **反方**：独立评审和 red team 的反对点，不平均掉分歧。
6. **缺口**：缺什么、影响什么、谁补、何时复查。
7. **触发条件**：什么信号会使结论改变、暂停或转向。
8. **下一步**：用户需要做的一个决定，以及选择每个选项的后果。

明确不承诺：一个“正确答案”、未来必然结果或替用户承担经营责任。

## 4. 推荐的首屏信息架构

首屏应先解释产品，再要求输入；不能把四个字段直接扔给用户。

```text
+------------------------------------------------------+
| BizSim                                                |
| 评估一个已有方案是否值得推进，并比较可行路径          |
|                                                      |
| 你会得到：判断、方案比较、反方、缺口、复查触发         |
| 人保留最终决定；BizSim 不做预测、不替你拍板           |
|                                                      |
| 开始一次 Decision Review                              |
| 1. 你要决定什么？                                     |
| 2. 把 BP / 方案 / 预案粘贴或上传                      |
| 3. 补充时点、成功标准和约束（没有可标记未知）           |
|                                                      |
| 合格问题示例：                                        |
| “在 2026 Q4 前，方案 A 与 B 哪条路径更值得推进？       |
| 约束是预算 200 万、团队不扩编，成功标准是现金不为负。” |
|                                                      |
| 不适用：预测、从零写方案、法律/税务/审计意见           |
|                                                      |
| [开始评审]                                            |
+------------------------------------------------------+
```

实际 UI 不应一次展示完整方法论；只需要把定位、输入期待、输出期待、拒绝范围和一个例子说清楚。

## 5. 最小用户流程

```text
Start / empty state
  -> 产品定位 + 合格输入示例
  -> 输入预检（通过 / 缺少信息 / 不适用）
  -> 新 case（问题持久化，不再是 TBD）
  -> H0：确认边界、成功标准、缺口
  -> Basis / scenarios / panel / validation
  -> Decision Brief：A/B/C + 依据 + 反方 + 缺口 + 触发条件
  -> H1/H2：人选择路线和最终 disposition
```

输入预检是一个用户引导模块，不应成为第二份 state authority。它可以返回一次性的诊断结果；真正的 case 状态仍由 `state.json` 和 `bsim` 管理。

## 6. 必须先修的实现风险

这些问题与产品定位直接相关，不能只补文案：

1. **question 丢失**：`createCase()` 需要把已确认的 question 传给现有 `initRun()`，并补测试断言 `RUN.md` 和 Cases projection 读取到该问题。
2. **创建失败清理可能误删目录**：`new-case.mjs` 的清理逻辑必须只删除本请求明确拥有的 staging/target，不能在 TOCTOU 或并发同 slug 时删除另一请求创建的 case。
3. **根目录保护必须先于 mutation**：受保护 DSH root 的拒绝应发生在创建 staging 文件或目录前。
4. **profile/root 解析要与当前部署一致**：多 profile 时不能静默选默认 `bizsim` 的 casesRoot。
5. **new-simulation-entry 的 proposal/spec/tasks 范围要统一**：旧 case session marker 目前在 proposal 中承诺、tasks 中排除，归档前必须收窄或实现。

## 7. 需要产品拍板的一个问题

推荐拍板：

> 首版入口是否把 `decision_review` 作为唯一对外主任务，默认要求“一个经营决策 + 一份已有方案/BP + 有限候选路径”，并把 `quick_review` / `stress_test` 降为后续/内部执行模式？

推荐“是”，原因是它与用户真正想解决的“这个方案合理不合理、方案 A/B 哪个更值得推进”一致；只做 `quick_review` 会得到一个更容易跑通但不解决主问题的产品。

## 8. 研究边界

- 本研究只做仓库静态检查，没有执行 `pnpm test`、`pnpm verify`、live Web 或真实 BP run。
- 文档中的历史 delivery record 和 evidence 只作为已有记录，不被本研究重新声称为本轮验证。
- 本研究没有修改代码、preset、OpenSpec spec 或 profile。
