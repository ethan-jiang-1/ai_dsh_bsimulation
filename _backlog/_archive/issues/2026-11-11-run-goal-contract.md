---
status: 已结
opened: 2026-11-11
type: Feature
review: agent
reviewed: 2026-11-11
reviewer: agent
review_note: run goal contract landed; trace tests 22 pass, full test 1015 pass, verify:fast PASS; full verify/_dist regeneration follows the archive
---

# Issue: 给治理 run 一个 run-level goal 合同

## 问题与期望结果

`tool-goal` 挂在 Lead 上，但 persona/skill/spec 没有一处说何时用。治理 run
是一个跨轮、跨 H0/H1/H2 的长目标；没有 goal，Lead 在每个 turn 边界停下，
run 的连续性靠人反复“继续”；有一个没有合同的 goal，round driver 又可能在
pending HITL 时继续跑，越过人。

实验 B1 证明：**首个 human turn 可以 `create_goal`，goal 落盘并 armed，
Round Driver 正常注入 `<goal_round>`**。实验 B2（源码）证明：
`create_goal` 要求 `user/message` 的 direct-human turn；`ask_user_question` 的
及时回答是 tool result，所以**不能**在 H0/H1/H2 回答之后创建下一个 phase goal。
因此目标形状只能是 **run-level goal + in-turn HITL gate**，不是 phase goal。

期望结果：
1. 一个 run 一个 goal，在首个 direct human turn 创建，objective 写清 run
   终态和 HITL 合同；`max_goal_rounds` 给安全上限。
2. H0/H1/H2 是硬 gate：pending Ask 不是权限；goal round 不得推进 phase、不得
   写 `state.json`、不得用 `--owner operator` 伪装 human。
3. `complete` 只在 `bsim publish` + `final` gate 之后；`blocked` 只用于硬停
   或长时间等待 HITL；human 回答后的 direct turn 可 `resume` blocked。
4. goal 不是调度器、不是 PEV 重试计数器；PEV 的 attempts 与 goal rounds 分开。
5. `bsim trace`/trace gate 能读 Lead log 的 `goal/change`：create、rounds、
   complete/blocked；没有 goal 或没有终态时给出可见证据（WARN/FAIL 按 run 状态）。

## 当前情况

- 证据：[实验记录](../research/2026-11-11-dsh-orchestration-native-fit/2026-11-11-experiment-record.md)
  B1–B3；[PEV 设计](../research/2026-11-11-dsh-orchestration-native-fit/2026-11-11-pev-orchestration-design.md)
  §6。
- 真实 goal 探针：`session-fc9908d6-a1b2-47eb-bb90-9be6fe099691`。
  `seq 8` 是 `source.kind: user`；`seq 19` `create_goal`；`seq 20`
  `goal/change create`（active, maxGoalRounds 2）；`seq 32` `<goal_round> 1/2`。
- `goal` 的 authority：`create_goal`/`edit`/`pause`/`resume` 需要 direct human；
  `complete`/`blocked` 还接受当前 goal round；paused 只能由 human 解除。
- 当前 Lead preset 有 `tool-goal`，但没有 goal 合同；`docs/design/60` 把
  “长任务控制”写成“仅当当前 composition 实际挂载时使用 DSH Goal”，没有
  与 H0/H1/H2 的关系。
- 没有 goal 的 run 也能过现有 trace gate；`spawn_teammate` 是 trace gate 的
  Lead face 要求，但没有 goal 要求。

## 未决问题

- **pending HITL 的 goal round 行为**：B1 只证明了 create + round 启动；没有
  真实跑过“round 内 ask → pending → 下一 round”。issue 的验收必须观察：
  round 不推进、不重问、不写 state；若空转成本高，评估 `blocked` 门槛。
- **goal 是否应成为所有 run 的硬要求**：本卡建议是；但 `quick_review` 也可以
  不创建 goal？若 owner 要“所有治理 run 都有 goal”，trace gate 在 `closed`
  检查 `complete`；若允许无 goal，gate 给 WARN。需要 owner 定性。
- **goal 与 `bsim block` 的关系**：PEV 超界/硬停用 `bsim block`；goal 的
  `blocked` 是 session 目标状态，不是业务状态。两者可以同时发生，但
  `block_disposition` 是 human 的业务决定；goal 的 `blocked` 只是停止自动续轮。

## 下一步

1. owner 定性后：`pnpm openspec:new run-goal-contract --issue run-goal-contract`。
2. 在 `intake`/`simulate`/`deliver` skill 与 Lead persona 写 create/complete/
   blocked 的时点；objective 模板。
3. 在 run-protocol/trace gate 加 goal 证据；fixture 覆盖 create → round →
   H0 pending → no advance → answer → complete。
4. 真实 probe：首个 human turn create；H0 pending；goal round；human answer；
   publish 后 complete；session restart 后 disarmed，human “继续”后 resume。

## 方案与取舍

- **A（选定）run-level goal + in-turn HITL gate**：首个 human turn 创建；
  objective 含 HITL 合同；`max_goal_rounds` 安全上限；complete 绑 publish；
  blocked 绑硬停/长等待。代价：Lead 要遵守“pending 不推进”的合同；`bsim` gate
  必须继续做硬闸；trace 要读 goal 事件。
- **B phase goal**：在每个 H 回答后创建下一 phase goal。**不可行**：及时回答是
  tool result，`create_goal` 的 direct-human 检查不过；pause/resume 也解不了
  （paused 只能 human 解）。
- **C 不用 goal**：Lead 在每个 turn 边界停，靠人反复“继续”。违背用户明确的
  “肯定需要 goal”，也丢掉 run 的持久目标；否。
- **D 用 goal 当调度器/重试计数器**：goal 不是 scheduler；PEV attempts 与 goal
  rounds 混在一起会让“第 3 次 PEV”和“第 3 轮 goal”互相误判；否。

## 验收标准

- 真实 Lead 会话：首个 human turn 出现 `goal/change create`；objective 含
  H0/H1/H2 合同与 publish 完成条件；`<goal_round>` 出现。
- H0/H1/H2 pending 时：goal round 不推进 phase、不写 `state.json`、不重复
  问同一 Ask；human 回答后记录 `--owner human` 并推进。
- `bsim publish` + `final` gate 之后：`goal/change complete`；run 的 trace
  能读到 create/complete。
- session resume/fork 后：goal disarmed；human 说“继续”后 `update_goal resume`；
  不自动跑。
- 硬停：`update_goal blocked` + `bsim block` + human `block_disposition`；
  blocked 的 reason 是具体条件，不是“难/不确定”。
- `pnpm test`/`pnpm verify`/`openspec:check` 绿；fixtures 覆盖 create/round/
  complete/blocked/resume 和“无 goal 的 closed run”策略。

## Change map

- change_count: 1
- changes: run-goal-contract
- why_this_many: 一个合同（run 目标 + HITL 边界 + trace 证据）；session goal、run-protocol、trace gate 是同一生命周期的三个读取点，拆开会让 goal 与 HITL/证据脱节。
- not_split_because: 只写 skill 不改 trace，goal 是否创建/完成不可见；只改 trace 不写 HITL 合同，round 可能越过 pending。
- landing_order: run-goal-contract

## 落地关联

- change: `run-goal-contract` (archived 2026-11-11)
