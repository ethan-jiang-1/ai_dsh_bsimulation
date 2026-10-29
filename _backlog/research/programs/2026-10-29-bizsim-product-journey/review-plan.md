# BizSim 产品旅程方案（供 Review）

> 状态：产品研究 draft，**不是实施计划或获批 OpenSpec scope**。先 review 图、已确认策略和下面标出的实现断点；此阶段不改生产代码或 authoritative specs。

## 已确认的用户策略

- **任务：Decision Review。** 用已有业务材料评审一个具体经营选择；即使没有备选，也允许单方案评审，并明确“未进行候选比较”。
- **候选草拟与授权记录：** Lead 仅在 H0 收到用户明确授权后才起草。授权与 H0 frame 同一个 Ask answer 完成，授权本身留下可审计字段；不新增独立授权 Ask。授权草案仍不等于已确认 comparison set。
- **候选比较与验证：** H1 checkpoint 确认完整 comparison set（最多 3 个用户候选，baseline/no-action 另计），按同一 criteria/scenarios 并排比较；随后每个已确认候选逐一 PEV-C。H1 是否以一张 composite Ask 同时记录 `review_route` 与 set，另见 P-19；PEV-C 结果不替代 H2 人的采纳决定。
- **单方案结果：** 无候选 `finalize` 的 H2 支持 `adopt|revise|alternative|reject`，由 CLI、gates 和 FINAL 保持一致。
- **关键缺口：** 不允许无条件 `go`。只有可核验 guard 未满足前能阻断 BizSim 内部 adoption/progression 时才 `conditional_go`；否则 `insufficient_evidence`。BizSim 不承诺阻止外部签约/付款等执行。
- **问题字段：** 建案时把 question 写入唯一的 `RUN.md## Decision question`；Cases/CURRENT 显示待 H0；H0 原位确认/修订同一字段；不建 `REQUEST.json`。

这些是用户策略决定；它们尚未全部被 BizSim 的当前 schema、ledger、projection、CLI gate 或 Host 路由实现。

## 图示

跟踪在 research 中的用户旅程、状态分支与事实归属 Mermaid 图见 [diagrams.md](diagrams.md)。三个本地 review SVG 预览为 `journey-map.svg`、`new-simulation-wireframe.svg`、`ownership-map.svg`、`decision-flow.svg` 和 `candidate-routing-options.svg`；遵循仓库 hygiene 规则，这些二进制/图形预览仅保留在当前 workspace，不提交。

## 原型实验边界

`runtime/prototypes/bizsim-decision-flow-prototype.html` 是 gitignored 的 in-memory reducer，不调用 Host、不写 case、不运行模型。它展示了目标策略和几个候选交互假设；原型中的“授权”“候选确认”“条件核验”都是本地状态，并非真实 ledger、Ask card、evidence gate 或 BizSim CLI 行为。

实验记录：[experiments.md](experiments.md)。原型自测通过不代表生产能力通过；不把原型路径当产品验收证据。

## 当前实现断点（静态源码/规范核对）

用户已对 P-07/08/09/10/12/15/16 作出选择，见 decision register。剩余 P-11、P-13、P-14、P-17 至 P-21 是协议映射、数据生命周期、跨 issue change scope 与 live surface 的未决项，不应重问已经确认的候选和 guard 产品策略。


### Question persistence / status

用户已确认单一 `RUN.md## Decision question` 字段。当前 New Simulation 的 question 没有传入 `initRun()`，RUN 仍由 `initRun()` 写成 `TBD in H0.`。`readQuestion()`、`bsim list` 和 CURRENT 以 question 是否空白/placeholder 判断 pending；当前 normative spec 也把非空 question 当正式问题。目标要求变更 `createCase/initRun` 持久化、question status 派生、Cases/CURRENT/list 与 frame gate；H0 缺少 `frame_run confirm` 时不得推进。不新增 `REQUEST.json`。

### H0 candidate authorization

产品要求候选起草前 H0 明确授权，但当前 `frame_run` 只有 `confirm|revise|stop`，intake skill/ledger 没有 candidate-draft authorization field。必须决定如何在原生 H0 Ask 中取得、保存、回放并验证明确授权。不能把“用户允许了吗”的模型推断、空缺/timeout、推荐选项默认选中或 operator 代答当成授权。

### Candidate route / comparison set

normative spec/ledger 要求 `candidate_selection` 在 `reviewed`，CLI 接受 `select|build_alternatives|revise`；projection 却只在 phase `candidates` 报 pending。candidate skill 在 H1 route 之后才建 candidate PLAN，并没有明确的原生 Ask producer。用户已决定：H1 一次确认完整 comparison set，按同一 criteria/scenarios 并排比较，随后逐个 PEV-C。必须核定候选草案何时生成/展示、H1 如何将 `review_route` 和 comparison set 确认映射到 ledger rows，以及每个候选的 PLAN digest/PEV verdict 怎样成组保留。当前 `state.active_candidate` 和 PEV-C 只绑定单个 PLAN；单个 active lane 不足以实现逐一验证。

不应假设再加一张 `candidate_selection` Ask 卡即可解决：这可能变成 H1 checkpoint 中途追问，违反“一个 checkpoint 一张 card”。候选子流程的真实 root Lead 负责 Ask；不能让 child agent 问用户，也不能以 `--owner operator` 假称人已确认。

### H1/H2 and no-candidate disposition

通用 `run-protocol` 条文要求 H0/H1/H2 各一张 Ask card；OPERATIONS/synthesize/deliver 又规定无候选 `finalize` 时 H1/H2 合并一张卡，COMMUNICATION 仍保留分开的模板。用户已决定 no-candidate H2 也支持 `adopt|revise|alternative|reject`，但当前无 active candidate 的 CLI 仅接受 `finalize + adopt`。必须在改 UI/prompt 前统一 spec、skill、ledger gate、projection/card mapping 与测试，使一次对应用户 answer 能正确记下 H1/H2 需要的 ledger rows。

### Conditional guard enforcement

目前 brief schema/readiness 检查 recommendation enum 与普通条件字段，不验证 critical-gap → recommendation 绑定、条件可核验性、owner、核验时点/证据或条件未满足状态；H2 adoption gate 也不验证。本产品决策已明确范围：未来 gate 必须在 BizSim 内部、guard 满足前阻止 adoption/progression；不承诺拦截外部业务系统或人员执行。change 需定义结构化字段、readiness/final/decision gate 和反例测试，确保不是只有 prompt 文案。

### Case creation/evidence

`createCase` 接受 question 但没传给 `initRun`。同 slug 并发失败的 cleanup 可能删除成功请求创建的 case。New-case Host→Client 建 workspace/Lead session 后未验证自动设置 `state.json#session_id`；trace/publish 是否能证明这个 Lead session 驱动 case 仍需修复和 live 证据。当前 active `new-simulation-entry` 仍是唯一创建路径 owner；本研究不新增并行 create change。

## Delivery Plan（供 Review，先不执行）

1. **产品/协议 Review：** 已确认 P-07/08/09/10/12/15/16；先决定 remaining P-11、P-13、P-14、P-17 至 P-21。将 policy 和 runtime gap 分开记录。
2. **Reconcile issue/change ownership：** `new-simulation-entry` 保留现有 case-create route owner；统一主 issue owns intake/manager journey 与 cross-capability acceptance；executive-ux 保留已交付 changes 与真人验收缺口。能力/landing/review boundary 核准后再定 0/1/N OpenSpec changes。
3. **P0 data integrity：** question 单字段持久化与 H0-derived pending；禁止未确认推进；same-slug/root failure 不破坏既有成功 case；case-session link 可由 trace/publish 验证；Workspace 注册失败提供恢复。
4. **P1 intake：** Decision Review 定位、输入/输出/非目标、UTF-8 可读文本/Markdown、≤1 MiB、保存/删除/敏感信息提示；机械预检、软缺口、混合请求用户收窄；首屏不让用户先选 run type。
5. **P2 decision protocol：** 一个 H0 answer 保存可审计候选授权；H1 answer 确认完整 comparison set；同标准全组对照；每个候选逐一绑定 PLAN digest 和 PEV-C；单方案 H2 四态；critical guard gate；更新 schema/ledger/gate/skill/prompt/projection/UI/tests。
6. **P3 manager surfaces：** 单一只读 projection 的 Brief/Process/Decision；显示“未比较候选”、critical gaps、guard/verification/owner/next action；FINAL、present、publish 语义一致。
7. **验证：** keyless negative/positive gate matrix；至少 5 位目标用户做首屏 30 秒复述；至少 8 个输入场景 live；一条真实 BP、真实人类 H0/H1/H2 到 FINAL/present/publish；1280/390、light/dark。Operator L4 不代替真人决定。

## 剩余 Review 清单

P-07、P-08、P-09、P-10、P-12、P-15、P-16 已由用户选择，见 `decision-register.md`。后续讨论只聚焦尚未决定的映射/范围（P-11、P-13、P-14、P-17、P-18、P-19、P-20、P-21），不重开已确认策略：

1. **P-11 question status：** `frame_run revise` 后是否继续显示 pending，直到用户对原位修订后的 question 显式 confirm？legacy run（无 H0 row 但已有非空 RUN question）是迁移为 confirmed，还是显示“status unknown”？
2. **P-13 Basis authorization：** 是否仍需一张原生 Ask 卡，还是由 root Lead 在当前 Basis digest/材料摘要之后同回合要求明确 approve？超时/pending 必须不产生授权 row。
3. **P-14 refusal/sensitivity：** 是否认可 scenarios 的支持边界、混合请求先经用户收窄和 secret 声明拒绝策略？哪些 8 个输入场景作为首轮真人试验最小集？
4. **P-17 change set：** P0 residuals 由更新现有 `new-simulation-entry` change（task 4.3 之后）承载，还是另有一个与 UI entry 独立 review 的 `run-protocol` change？不允许两个 proposal 同时 owns `/bizsim/cases/new`/question persistence。
5. **P-18 privacy/retention：** case 默认存放、导出/删除、备份/保留时间向用户怎样说明？restricted/secret 材料策略与操作 owner 是谁？
6. **P-19 no-candidate H1/H2：** 如何令一张业务 answer 合法映射到 `review_route` + 四态 `candidate_disposition` ledger rows，且 timeout/skip 不产生任何 row？
7. **P-20 repeated candidate PEV：** 每项怎样绑定 PLAN digest/iteration/verdict、由哪个 role 负责修订 failed PLAN、重试上限是多少？prototype 的 revision-number/new-digest-ready retry 是实验假设，非已批准恢复 policy；该原型没有实际计算 digest。PEV fail 不可静默忽略。
8. **P-21 DSH shell：** 是否接受不隐藏/不重排宿主 Composer、Trajectory、token 的责任声明？需哪些 live surface evidence？

实现前应先写对应 OpenSpec change draft，并让产品 review 确认 capability/landing/review boundary；本页尚不代表获批 change set。
