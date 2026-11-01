# BizSim 产品旅程方案（供 Review）

> 状态：产品策略与 D81/D83–D85 change set 已批准；当前只在编写/审查 OpenSpec planning artifacts。Artifacts 通过评审并启动 apply 前不改生产代码或 authoritative main specs。

## 已确认的用户策略

- **任务：Decision Review。** 用已有业务材料评审一个具体经营选择；即使没有备选，也允许单方案评审，并明确“未进行候选比较”。
- **候选草拟与授权记录：** Lead 仅在 H0 收到用户明确授权后才起草。授权与 H0 frame 同一个 Ask answer 完成，授权本身留下可审计字段；不新增独立授权 Ask。授权草案仍不等于已确认 comparison set。
- **候选比较与验证：** H1 checkpoint 确认完整 comparison set（最多 3 个用户候选，baseline/no-action 另计），按同一 criteria/scenarios 并排比较；随后每个已确认候选逐一 PEV-C。Candidate H1 使用一个 Ask answer 确认 route + 完整 set；PEV-C 结果不替代 H2 人的最终 disposition。
- **失败恢复：** PEV fail 阻断 H2；owner 修订后该 run blocked，并由 root Lead 以新 H1 Ask 重确认完整、原 membership 不变的 comparison set，然后重跑全组比较和逐项 PEV-C。每候选最多两次 retry；超限保持 terminal-blocked，无 H2/FINAL，交人工复核或另开 case。不得在原 run 静默移出候选。
- **单方案结果：** 无候选 finalize 使用独立 H1 route 卡与 H2 disposition 卡；H2 支持 `adopt|revise|alternative|reject`，由 CLI、gates 和 FINAL 保持一致。
- **关键缺口：** 不允许无条件 `go`。只有可核验 guard 未满足前能阻断 BizSim 内部 adoption/progression 时才 `conditional_go`；否则 `insufficient_evidence`。BizSim 不承诺阻止外部签约/付款等执行。
- **问题字段：** 新建时将 question 预置到唯一 `RUN.md## Decision question`；没有明确 H0 confirm row（包括 legacy run 与 `revise` 后）即为 pending，阻断推进；不建 `REQUEST.json`。
- **Basis 授权：** 当前 digest/材料摘要后单独使用原生 Ask 要求明确 approve；pending/timeout 不写授权 row。
- **输入/存储：** 文件输入是可读文本/Markdown、UTF-8 ≤1 MiB；不能读取时须报错并给恢复方式。明确越界才硬拒绝、混合请求由用户确认收窄；secret 不入 case，restricted 仅本地且禁用 web。case 由用户检查/显式删除，不自动 TTL。
- **入口与宿主：** `new-simulation-entry` 基础 change 已归档；唯一 `/bizsim/cases/new` route 只由入口 issue 的 `case-entry-integrity` 修改。Composer/Trajectory/token 按 Host 实际挂载说明，不承诺 BizSim 改写。

这些是用户策略决定；schema、ledger、projection、CLI gate 与 Host 路由仍需按批准的 changes 实现。

## 图示

跟踪在 research 中的用户旅程、状态分支与事实归属 Mermaid 图见 [diagrams.md](diagrams.md)。同内容的 hand-drawn 预览图已入库：[journey-map.svg](journey-map.svg)、[new-simulation-wireframe.svg](new-simulation-wireframe.svg)、[ownership-map.svg](ownership-map.svg)、[decision-flow.svg](decision-flow.svg)、[candidate-routing-options.svg](candidate-routing-options.svg)。它们纯文本可 diff，属于本研究会题图，而非运行痕迹（见 [guides/64](../../../../docs/guides/64-repo-hygiene.md)）。

## 原型实验边界

`runtime/prototypes/bizsim-decision-flow-prototype.html` 是 gitignored 的 in-memory reducer，不调用 Host、不写 case、不运行模型。它展示了目标策略和几个候选交互假设；原型中的“授权”“候选确认”“条件核验”都是本地状态，并非真实 ledger、Ask card、evidence gate 或 BizSim CLI 行为。

实验记录：[experiments.md](experiments.md)。原型自测通过不代表生产能力通过；不把原型路径当产品验收证据。

## 当前实现断点（静态源码/规范核对）

P-01–P-21 的产品策略与 change-set approval 已由用户确认并记录在 decision register / docs/decisions.md；不得重开。P-22 仅保留 state/ledger identity、retry counter 表达与 blocked→new-H1 transition 的实现映射。


### Question persistence / status

已确认单一 `RUN.md## Decision question`。表单 question 当前没有传入 `initRun()`，RUN 仍写为 `TBD in H0.`；入口 change 负责 payload handoff，`bizsim-question-checkpoints` 负责预置问题、confirm/revise/stop row、所有读路径一律由无 H0 confirm 派生 pending（含 legacy）并拒绝推进。不新增 `REQUEST.json`。

### H0 candidate authorization

P-07 已确认候选 draft authorization 必须由用户在同一 H0 answer 显式作出并产生可审计事实，不新增 Ask。当前 `frame_run` 只有 `confirm|revise|stop`，无授权 field；`bizsim-question-checkpoints` 定义该 answer/ledger carrier。缺字段、timeout、默认选项或 operator answer 都不是 human authorization。

### Candidate route / comparison set

现行 skill 在 H1 route 后建单个 candidate PLAN，`candidate_selection` phase/Ask projection 也不一致。`bizsim-question-checkpoints` 将 H1 composite answer 的 route + 完整 set 写为可追溯 rows；`bizsim-candidate-pev` 后续存每项 PLAN revision/digest 与 PEV history，按完整 set 同 criteria 重比，所有 current revision pass 才可 H2。

不应假设再加一张 `candidate_selection` Ask 卡即可解决：这可能变成 H1 checkpoint 中途追问，违反“一个 checkpoint 一张 card”。候选子流程的真实 root Lead 负责 Ask；不能让 child agent 问用户，也不能以 `--owner operator` 假称人已确认。

### H1/H2 and no-candidate disposition

通用 `run-protocol` 的 one-card-per-checkpoint 已与 skill 的 no-candidate H1/H2 合并说法冲突。已确认 H0/H1/H2 各自独立一张 Ask，H1 candidate composite answer 写 route + full set rows；no-candidate finalize 的 H1 route 和 H2 四态 disposition 分开提问/记账。当前 CLI 对 no-candidate H2 只允许 adopt；`bizsim-question-checkpoints` 负责统一 spec/skill/card/rows。

### Conditional guard enforcement

目前 brief schema/readiness 检查 recommendation enum 与普通条件字段，不验证 critical-gap → recommendation 绑定、条件可核验性、owner、核验时点/证据或条件未满足状态；H2 adoption gate 也不验证。本产品决策已明确范围：未来 gate 必须在 BizSim 内部、guard 满足前阻止 adoption/progression；不承诺拦截外部业务系统或人员执行。change 需定义结构化字段、readiness/final/decision gate 和反例测试，确保不是只有 prompt 文案。

### Case creation/evidence

`createCase` 接受 question 但没传给 `initRun`。同 slug 并发失败的 cleanup 可能删除成功请求创建的 case。Client 创建 workspace/Lead session 后没有显式调用现有 `bsim session <case> --id <session>` contract，且无验证该 session cwd 指向 case。`case-entry-integrity` 保持唯一 create route owner，负责 preflight/payload handoff/race-safe creation/session-link recovery；H0/RUN question state 由 `bizsim-question-checkpoints` 拥有。Session linkage 的实现须在 DSH session log 可被读取并验证 cwd 后完成，未验证前不得宣称已绑定。

## Approved Implementation Change Map

D81/D83-D85 approve three protected changes across two issue owners:

| Order | Change | Owning issue | Capability delta | Dependency |
|---|---|---|---|---|
| 1 | `bizsim-question-checkpoints` | `2026-10-29-bizsim-product-journey` | `run-protocol` + `legacy-runs` | none |
| 2 | `case-entry-integrity` | `2026-10-29-new-simulation-entry` | `cockpit` + `deployment` | consumes the question/initialization contract from change 1; retains the sole `/bizsim/cases/new` route |
| 3 | `bizsim-candidate-pev` | `2026-10-29-bizsim-product-journey` | `run-protocol` + `run-gates` | depends on H1 confirmed-set rows and retry/reconfirmation seam from change 1 |

No separate cockpit change is approved. Existing Brief/Process/Decision surfaces remain read-only; a later UI delta requires distinct acceptance and approval.

## Implementation and Validation Sequence

1. Review/apply `bizsim-question-checkpoints`: RUN question, all-schema explicit H0 confirmation and authorization provenance, standalone Basis Ask, and no-candidate H2 mapping.
2. Apply `case-entry-integrity`: bounded Decision Review preflight, payload handoff, race-safe creation, and verified/recoverable session linkage.
3. Apply `bizsim-candidate-pev`: complete comparison-set rows, per-candidate PLAN revision/digest and PEV history, unchanged-set H1 reconfirmation after owner revision, full-set re-comparison/revalidation, two retries, blocked exhaustion and gates.
4. For each change, use red tests first, update `docs/spec-trace.md`, then run focused checks, `pnpm verify`, `pnpm test`, and `pnpm openspec:check`.
5. After implementation, perform live validation of the 19-scenario policy matrix, a real BP through human H0/H1/H2/FINAL/present/publish, and agreed target-user/viewport checks. Do not treat static tests, operator output, or the throwaway prototype as human UX evidence.

## Remaining Implementation Mapping (P-22)

1. Define stable append-only row identities for candidate-set rounds, PLAN revisions/digests, and PEV iterations/verdicts under the single `bsim` state writer.
2. Decide whether retry counters are explicit or derived from revision/PEV history, and make revision + counter updates atomic/idempotent under current locks.
3. Model a failed candidate's temporary `blocked` state and the root-Lead H1 re-confirm transition without permitting a phase skip, duplicate answer, or set-membership change.
4. At exhaustion, persist terminal-blocked candidate outcome, preserve all failures, and fail candidate disposition/H2/FINAL. Human review may close/review outside this run; a revised decision set requires a new case.

These are storage/transition implementation details only. P-20 product semantics are fixed: fail blocks H2; owner revision requires a new H1 confirmation of unchanged membership; the entire set is re-compared and revalidated; at most two retries per candidate; exhaustion stays blocked with no H2/FINAL.
