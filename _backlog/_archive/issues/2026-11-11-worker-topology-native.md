---
status: 已结
opened: 2026-11-11
type: Feature
review: agent
reviewed: 2026-11-11
reviewer: agent
review_note: worker-topology + trace-child-evidence + distribution-drop-agent-team archived; verify 17 gates and test 1010 pass; composition probe recorded in the research thread
---

# Issue: 用固定 subagent 角色替代 team 成员，保留原意图

## 问题与期望结果

产品的公开承诺是“独立 panel：Lead、analyst、critic、panelist、validator”和
“人保留最终决定权”。当前完整 run 的协作主通道是 Agent Teams，但 team 成员
继承 Lead 的 preset：实验 C 之前记录的 `case-operator-1` 三个 teammate 都是
`agentPreset: lead`、depth 1、26 个工具与 Lead 相同、system prompt 以 Lead
persona 开头；`docs/design/20-roles.md` 却写 analyst/critic 只有
fs/search/skill/todo。结果是：

- analyst/critic 的 `ask_user_question`、`present`、`subagent` 没有被组合层
  挡住；critic 的“不问人/不 present/不委派”只剩 prose；
- panelist/validator 的 `agent_preset` 是可选参数，省略即继承 Lead；
- team 是 experimental 依赖，且本 pack 没有挂 Team UI（`package.json` 的
  client inject 没有 `ui-agent-team`）；它对用户不是可见 surface，却是发布风险。

期望结果：Lead 用**固定的 subagent 角色工具**派活，每个工具钉一个
`agentPreset`；角色 child 的 header、工具面、persona 都是角色面；team 从 run
主链路退役；Lead 仍有 steering（`send_message`/`list_agents`/`interrupt_agent`）；
run 的可见 surface、H0/H1/H2、PEV、FINAL 不变。

## 当前情况

- 证据：[实验记录](../research/2026-11-11-dsh-orchestration-native-fit/2026-11-11-experiment-record.md)
  C1–C3；[主材料](../research/2026-11-11-dsh-orchestration-native-fit/2026-11-11-orchestration-native-fit.md)
  G1/G2；[teammate 观察](../research/2026-11-11-dsh-orchestration-native-fit/2026-11-11-teammate-face-observation.md)。
- 临时组合实验已证明目标形态：
  - Lead 工具面：`analyst, critic, panelist, validator` +
    `send_message, list_agents, interrupt_agent` + `ask_user_question, present,
    create_goal/get_goal/update_goal` + fs/bash/web/skill/todo；无
    `spawn_teammate`/`team_task_*`/`wait_agent`。
  - panelist child：`agentPreset: panelist`、depth 1、tools
    `edit,read,read_image,skill,working_directory,write`、panelist persona。
- 临时改动已还原；`git diff` 对 `presets/lead/preset.patch.yml` 和
  `cordis.patch.yml` 为空。
- 需要同步的现有物：`cordis.patch.yml` 的 team 两行、`package.json` peer deps、
  `tests/contracts/presets.test.mjs`、`gates/trace.mjs` 的 `spawn_teammate` 要求、
  `session-log.mjs:286` 的 `team/member` preset 查找、`docs/design/70` 的
  “team members”、`distribution` spec、`README`/`67`/`68` 的 team 行与 D100。

## 未决问题

- **要不要保留一个可选的 team 组合**：本卡把 team 从 run 主链路退役；如果
  未来有用户明确要 Team UI/任务板，另开 optional bundle，不塞回主链路。当前
  pack 没有 Team UI，README 也没有承诺它，所以不阻塞本卡。
- **analyst/critic 的 steering 语义**：固定 subagent 仍是 continuable；
  `tool-subagent-control` 的 `send_message` 可继续/steer，但没有 team 的
  `wait_agent`。Lead 用 child 完成通知 + `list_agents`；`simulate` skill 要改写。
- **trace 证据的可移植性**：child header 是本地 session log；run bundle 只能
  存 derived summary。gate 在无 log 时 WARN，不伪造。

## 下一步

1. `pnpm openspec:new trace-child-evidence --issue worker-topology-native
   --count N --this-change 1/N`；先让 trace/gate 能读 child header，保留旧 Lead
   面的过渡兼容。
2. `pnpm openspec:new worker-topology --issue worker-topology-native
   --count N --this-change 2/N`；落 Lead preset 的 4 个固定工具 + 2 个 control
   行，去 team 两行，改写 `simulate`/`OPERATIONS`/`OWNERS`，把 trace 面切到 4
   个角色工具。
3. `pnpm openspec:new distribution-drop-agent-team --issue
   worker-topology-native --count N --this-change 3/N`；同步
   distribution/README/67/68/D100，删 `agentTeamOwnerConflict` 与其测试。
4. 跑一个 quick_review 的 analyst/critic/panel 路径；读 Lead/child header。

## 方案与取舍

- **A（选定）固定 subagent 角色 + 去 team**：角色 = 工具 = preset；child 面由
  组合保证；Lead 用 base control steering；去掉 experimental 依赖。代价：改
  preset/skill/trace/distribution，失去 team 任务板/`wait_agent`（不是产品 surface）。
- **B 保留 team，改合同**：Lead persona 改中性，spawn brief 固定写负向约束，
  docs 表改成“team 实际面”。代价：authority boundary 仍是 prose；teammate 仍
  可 ask/present/delegate；独立 panel 的承诺继续弱。仅在 owner 明确要 Team UI
  时考虑。
- **C hybrid：team 只给 analyst/critic，panel/validator 用 subagent**：比现状好，
  但 analyst/critic 仍继承 Lead 面；docs 必须承认；不如 A 干净。
- **D 依赖官方 agent-team-profile**：它会 disable `tool-subagent*`，拿走
  panelist/validator 的调用方式；D100 已拒绝。否。

## 验收标准

- 真实 Lead header：`analyst`/`critic`/`panelist`/`validator` 在；
  `spawn_teammate`/`team_task_*`/`wait_agent` 不在；`send_message`/
  `list_agents`/`interrupt_agent` 在。
- 真实 child header：四个角色各自的 `agentPreset` 正确；panelist/validator
  工具面是 preset 面；child system prompt 是角色 persona，不是 Lead persona。
- 一个 quick_review 无 team 也能完成 analyst/critic/panel 路径；`bsim check`
  对应 gate 通过。
- `trace` gate/`bsim trace` 能读 child header 并在缺失/错配时 WARN/FAIL；
  `session-log.mjs` 不再从 `team/member` 事件读不存在的 `agentPreset`。
- `pnpm test`/`pnpm verify`/`openspec:check` 绿；distribution dump 不再要求
  `agent-team`/`tool-agent-team`；D100/67/68/README 同步。

## Change map

- change_count: N
- changes: trace-child-evidence, worker-topology, distribution-drop-agent-team
- why_this_many: 三个 capability 边界——trace/gate 证据、preset 组合、distribution/pack 依赖；证据是组合验收的前置，distribution 必须在组合落地后同步。
- not_split_because: 只改组合不读 child header，角色面会静默回退；只改 trace 不删 team 行，发布仍依赖 experimental 包；distribution 必须在组合落地后同步移除。
- landing_order: trace-child-evidence, worker-topology, distribution-drop-agent-team

## 落地关联

- change: `trace-child-evidence` (archived 2026-11-11)
- change: `worker-topology` (archived 2026-11-11)
- change: `distribution-drop-agent-team` (archived 2026-11-11)
