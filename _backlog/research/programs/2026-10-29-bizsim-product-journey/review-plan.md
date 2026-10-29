# BizSim 产品旅程方案（供 Review）

> 状态：产品研究 draft，**不是实施计划或获批 OpenSpec scope**。先 review 图、已确认策略和下面标出的实现断点；此阶段不改生产代码或 authoritative specs。

## 已确认的用户策略

- **任务：Decision Review。** 用已有业务材料评审一个具体经营选择；即使没有备选，也允许单方案评审，并明确“未进行候选比较”。
- **候选草拟须授权。** Lead 只有在 H0 得到用户明确授权后才能起草。授权后的内容仍是草案；必须在人确认后、进入候选比较前成为有效比较对象。H0 授权和之后的候选确认是两个不同意图。
- **比较上限：** 每案最多 3 个经用户确认的候选，baseline/no-action 另计；超出时由用户选择子集或另开/分批处理，不能静默截断。
- **关键缺口：** 关键证据缺失时不允许无条件 `go`。只有可核验的前置条件能阻断未满足前的行动时才可 `conditional_go`；否则 `insufficient_evidence`。未经条件核验，不应把条件推荐当作可执行/已采纳。
- **问题字段：** 建案时把 question 写入唯一的 `RUN.md## Decision question`；Cases/CURRENT 显示待 H0；H0 原位确认/修订同一字段；不建 `REQUEST.json`。

这些是用户策略决定；它们尚未全部被 BizSim 的当前 schema、ledger、projection、CLI gate 或 Host 路由实现。

## 图示

跟踪在 research 中的用户旅程、状态分支与事实归属 Mermaid 图见 [diagrams.md](diagrams.md)。三个本地 review SVG 预览为 `journey-map.svg`、`new-simulation-wireframe.svg`、`ownership-map.svg`、`decision-flow.svg` 和 `candidate-routing-options.svg`；遵循仓库 hygiene 规则，这些二进制/图形预览仅保留在当前 workspace，不提交。

## 原型实验边界

`runtime/prototypes/bizsim-decision-flow-prototype.html` 是 gitignored 的 in-memory reducer，不调用 Host、不写 case、不运行模型。它展示了目标策略和几个候选交互假设；原型中的“授权”“候选确认”“条件核验”都是本地状态，并非真实 ledger、Ask card、evidence gate 或 BizSim CLI 行为。

实验记录：[experiments.md](experiments.md)。原型自测通过不代表生产能力通过；不把原型路径当产品验收证据。

## 当前实现断点（静态源码/规范核对）

### Question persistence / status

用户已确认单一 `RUN.md## Decision question` 字段。当前 New Simulation 的 question 没有传入 `initRun()`，RUN 仍由 `initRun()` 写成 `TBD in H0.`。`readQuestion()`、`bsim list` 和 CURRENT 以 question 是否空白/placeholder 判断 pending；当前 normative spec 也把非空 question 当正式问题。目标要求变更 `createCase/initRun` 持久化、question status 派生、Cases/CURRENT/list 与 frame gate；H0 缺少 `frame_run confirm` 时不得推进。不新增 `REQUEST.json`。

### H0 candidate authorization

产品要求候选起草前 H0 明确授权，但当前 `frame_run` 只有 `confirm|revise|stop`，intake skill/ledger 没有 candidate-draft authorization field。必须决定如何在原生 H0 Ask 中取得、保存、回放并验证明确授权。不能把“用户允许了吗”的模型推断、空缺/timeout、推荐选项默认选中或 operator 代答当成授权。

### Candidate route / comparison set

normative spec/ledger 要求 `candidate_selection` 在 `reviewed`，CLI 接受 `select|build_alternatives|revise`；projection 却只在 phase `candidates` 报 pending。candidate skill 在 H1 route 之后才建 candidate PLAN，并没有明确的原生 Ask producer。产品要求候选在进入比较前经人确认，因此必须核定：候选草案何时生成/展示、用户确认发生在哪一个业务 checkpoint、它与 `review_route` 如何映射 ledger rows，以及同一案最多 3 个候选如何比较。当前 `state.active_candidate` 和 PEV-C 只绑定单个 PLAN；单个候选的 PEV-C 不等于对全部已确认候选完成比较或验证。

不应假设再加一张 `candidate_selection` Ask 卡即可解决：这可能变成 H1 checkpoint 中途追问，违反“一个 checkpoint 一张 card”。候选子流程的真实 root Lead 负责 Ask；不能让 child agent 问用户，也不能以 `--owner operator` 假称人已确认。

### H1/H2 and no-candidate disposition

通用 `run-protocol` 条文要求 H0/H1/H2 分别一张 Ask card；OPERATIONS/synthesize/deliver 又规定无候选 `finalize` 时 H1/H2 合并一张卡，COMMUNICATION 仍保留分开的 H1 与 H2 模板。与此同时，无 active candidate 的 `decision_review` ledger 当前只允许 H1=`finalize` + H2=`adopt`；`revise|alternative|reject` 会被 CLI 拒绝，尽管 deliver skill/FINAL enum 显示支持四种结果。单方案任务若不能合法记录拒绝或修订，就没有完整闭环。必须在写 UI/prompt 前统一 spec、skill、ledger gate、projection 和测试。

### Conditional guard enforcement

目前 brief schema/readiness 检查 recommendation enum 与普通条件字段，不验证 critical-gap → recommendation 的绑定、条件可核验性、owner、核验时点、验证证据或“未满足前不得行动”的执行阻断；H2 adoption gate 也不验证条件是否已满足。`conditional_go` 不能只靠文案成为安全闸。future change 要定义结构化字段、readiness/final/decision gate 和失败场景；还要区分 BizSim 内部记录与真实业务系统是否被阻止执行。

### Case creation/evidence

`createCase` 接受 question 但没传给 `initRun`。同 slug 并发失败的 cleanup 可能删除成功请求创建的 case。New-case Host→Client 建 workspace/Lead session 后未验证自动设置 `state.json#session_id`；trace/publish 是否能证明这个 Lead session 驱动 case 仍需修复和 live 证据。当前 active `new-simulation-entry` 仍是唯一创建路径 owner；本研究不新增并行 create change。

## Delivery Plan（供 Review，先不执行）

1. **产品/协议 Review：** 先确认本页策略、candidate authorization carrier、candidate set confirmation timing、H1/H2 卡数、no-candidate H2 outcomes、conditional guard schema/enforcement。将每个 confirmed policy 和 runtime gap 分开记录。
2. **Reconcile issue/change ownership：** `new-simulation-entry` 继续 owns case create route；统一主 issue owns intake/manager journey 和 cross-capability acceptance；executive-ux 保留其历史 changes 与真人验收缺口。只有 capability/landing/review boundary 确认后才定 0/1/N OpenSpec changes。
3. **P0 data integrity：** question 单字段持久化与 H0-derived pending；禁止未确认推进；same-slug/root failure 不破坏既有成功 case；case-session link 可被 trace/publish 验证；提供 Workspace 注册失败恢复。
4. **P1 intake：** 统一 Decision Review 定位、输入/输出/非目标、文本格式/大小/敏感性/保存删除提示；机械预检、软缺口和用户确认收窄；不让 slug/run type/执行深度成为首要任务。
5. **P2 decision protocol：** 按用户拍板的候选授权/比较/H1/H2 与 guard 策略，更新 schema/ledger/gate/skill/prompt/projection/locale/tests，确保 Ask answer 是唯一业务写入路径。
6. **P3 manager surfaces：** 同一 projection 的 Brief/Process/Decision；标出“未比较候选”、critical gaps、guard/verification/owner/next action；FINAL、present、publish 语义一致。
7. **验证：** 静态 gates + keyless scenario matrix；至少 5 位目标用户做首屏 30 秒复述；至少 8 个输入场景 live；一条真实 BP、真实 H0/H1/H2 到 FINAL/present/publish；1280/390、light/dark。Operator L4 不代替真人决定。

## 用户 Review 清单

1. 上面五项已确认的产品策略是否准确？候选草拟只能在用户明确 H0 授权后发生，但 `frame_run` 当前没有 authorization option/field；authorization carrier 是 P-07 的协议决定，不是已实现能力。条件 `conditional_go` 必须“未满足前不行动”，无 guard 就 `insufficient_evidence`。
2. H0 如何记录候选草拟授权：扩展 `frame_run`/frame 字段，还是同一 H0 Ask 的另一个可审计决策事实？**授权本身必须来自用户明确回答。**
3. 候选草案何时展示并由人确认，才能严格早于 H1/比较？现有 candidate PLAN 在 H1 route 之后生成，需要重排还是定义不同的“草案/正式 PLAN”？
4. H1 route 与候选集合确认能否在一张 Ask 里表达并映射成所需 ledger rows？若不能，是否接受新增 checkpoint 并修改 H0/H1/H2 规范？
5. H1 确认的最多 3 个候选需在统一 criteria/scenarios 下并排比较；比较后是否只选择一个 active candidate 做 PEV-C，还是逐个候选验证？当前 active-candidate/PEV-C 模型一次只绑定一个 PLAN，不能代表所有已确认候选都完成了验证。
6. 无候选 single-plan H2 是否须支持 `adopt|revise|alternative|reject` 四种 disposition？应修 CLI 约束、改变合同，还是给非-adopt 人类决定明确的合法恢复路径？
7. P-05 guard 要哪些字段：条件阈值、证据来源/验证方法、owner、deadline、满足状态、阻断哪些动作？BizSim 能否只阻止其自身写入，还是也期待外部 execution integration？
8. 是否接受把 H0/H1/H2 定义为业务 checkpoint，不保证 Basis authorization/research approval/异常恢复总共只有三次交互？
9. New Simulation 的附件/保存路径首版边界以及 DSH host shell UI 责任是否同意 review-plan 中的建议？
