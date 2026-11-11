---
topic: dsh-orchestration-native-fit
intent: 记录 PEV gate 证伪、goal/HITL 探针、固定 subagent preset 组合探针的原始结果，作为 issue 卡的证据层。
---

# 实验记录 — PEV gate、goal、固定 subagent 组合（2026-11-11）

- 环境：`vendor/dsh` = `dsh-v0.2.1-rc.5`（`b830ec9`）；pack = `dsh-bizsim-pack@0.5.3`；隔离 `DSH_HOME=runtime/harness-home`；不写全局 home，不碰 3080。
- 三类实验：**确定性 fixture**（PEV gate）、**真实 Lead 会话**（goal）、**临时组合 + 真实 Lead/child 会话**（固定 subagent preset）。
- 临时改动：组合实验改了 Lead preset 与 bundle 的 team 行，结束后已从 `/tmp/bsim-compose-backup/` 还原；`git diff` 对这两个文件为空。

## 1. PEV gate 证伪（确定性）

临时 run：`/tmp/bsim-pev-probe/runs/case-20261111-1421`，`run_type: decision_review`，`run_schema_version: 10`，`basis_digest: null`，phase `intake`。用 `bsim check <run> --gate pev`。

### A1 · 空 hooks + 空 hook results + 空 DISPOSITION → PASS

构造：

- `pev/a/iter-1/PLAN.md`：有 header，`## Hooks` 表**没有一行**。
- `pev/a/iter-1/EXECUTE.md`：只有标题和 "Empty."。
- `pev/a/iter-1/VALIDATE.md`：`validation_verdict: pass`，`## Hook results` 表**没有一行**。
- `pev/a/iter-1/DISPOSITION.md`：只有标题。

结果：`PASS pev`。

结论：gate 只查文件存在、`validation_verdict: pass` 和（有 Basis digest 时的）header 绑定；**不解析 PLAN 的 hooks、不检查 VALIDATE 的逐 hook 覆盖、不检查 DISPOSITION 内容**。A1 是当前 PEV 可以是“形状仪式”的直接证据。

### A2 · fail + `human_review_required` DISPOSITION → FAIL；`bsim block` 可用

把 `VALIDATE.md` 改成 `validation_verdict: fail`，`DISPOSITION.md` 写一条 `reject` + `human_review_required`。

结果：

```text
FAIL pev
  - pev/a/iter-1 validation_verdict is fail, not pass
```

随后 `bsim block <run> --reason "PEV-A exhausted ..."` 返回：

```text
block requested; a human must record block_disposition block|resume|supersede
```

结论：**fail 必须挡住 gate** 是正确的；问题不是 gate 要求 pass，而是**升级路径没有被 PEV 合同写清**。当前 `simulate` 说“超界原样升级到 H1/H2”，但 PEV 失败时 run 到不了 H1/H2；合法的终态是 `bsim block` + human `block_disposition`。PEV 合同应把这条路径写成唯一升级路径，并让 `DISPOSITION` 与 block 请求一致。

### A3 · 第 4 次 iteration 仍可 PASS → 轮次上限只是 prose

在 iter-1/2/3 都 fail 的情况下，造 iter-4 并写 `validation_verdict: pass`。

结果：`PASS pev`。

结论：`candidate` skill 说“initial attempt + 2 retries”（3 次尝试），`run-protocol` 说 PEV-C 同样；但 gate 取**最新** `iter-*`，不数迭代数。**第 4 次 pass 会被接受**，上限只在文本里。PEV-A/C 需要同一个可执行的上限。

### A4 · validator 身份/来源（源码级）

`pev.mjs` 的 candidate lane 只检查 `validated_by` 是非空字符串：

```js
const validator = headerValue(read(validate), 'validated_by');
if (!validator) errors.push(...);
```

它不检查 `validated_by` 对应的 child session、`agentPreset: validator`、或写者是不是 Lead。PEV-A lane 连 `validated_by` 都不要求。结论：**validator 独立性在 gate 层不可证**；这是 G4 在 PEV 上的具体表现。

### A5 · PLAN hook 与 VALIDATE hook 的一致性

`pev.mjs` 不读 `## Hooks` / `## Hook results`。A1 已经证明：两边都空也 PASS。结论：hook coverage 不是 gate 的检查项。

## 2. goal/HITL 探针（真实 Lead 会话）

### B1 · 首个 human turn 创建 goal：成功

Probe：`node probes/e2e/session.mjs --port 3151 --cdp-port 9323 --prompt "Call create_goal ..." ...`。

会话：`session-fc9908d6-a1b2-47eb-bb90-9be6fe099691`，`agentPreset: lead`。

日志：

```text
seq 8   user/message   source.kind = "user"       ← direct human turn
seq 19  tool/call      create_goal { objective, max_goal_rounds: 2 }
seq 20  goal/change    operation: create; phase: active; maxGoalRounds: 2
seq 21  tool/result    goal ... activation: armed
seq 32  user/message   <goal_round> Round: 1/2
```

结论：

- `create_goal` 在**首个 human turn** 合法，goal 落盘并 armed。
- Goal Round Driver 在 turn 结束后注入了 `<goal_round>`，run 可以跨轮继续。
- 探针的 workspace 是 page 记忆里的 `/private/tmp/bizsim-operator-project`，不是 `--workspace /tmp/bsim-goal-probe`；这不影响 goal 的证据，但说明探针的 workspace 选择需要显式设置（本轮不依赖）。

### B2 · H0/H1/H2 的回答不能可靠地创建 goal（源码级）

- `create_goal` 走 `requireDirectHuman`：要求当前 root turn 内有 `user/message` 且 `source.kind === 'user'`（`vendor/dsh/packages/goal/tool-goal/src/authority.ts`）。
- `ask_user_question` 的及时回答是**tool result**；只有超时 pending 后的回答才是 `user/message`（`tool-ask-user/src/timed.ts` 的 `pendingNotice`）。
- 因此 **goal 不能按“H1 回答后创建下一 phase goal”来设计**；可行做法是首个 human turn 创建一个 run-level goal，H0/H1/H2 是 in-turn gate，不靠 goal 的 pause/resume 表达。

### B3 · 设计约束（由 B1/B2 推出）

1. 一个 run 一个 goal，首个 human turn 创建；`max_goal_rounds` 给 run 一个安全上限（不是 phase 预算）。
2. goal 的 objective 必须写清 HITL 合同：H0/H1/H2 是硬 gate；pending 的 Ask 不是权限；不得在 pending 时推进 phase 或写 `state.json`；完成条件是 `bsim publish`/close，不是“写完了”。
3. goal round 只是“再来一轮普通 turn”，不是调度器；`bsim` 的 phase/decision gate 是硬闸。PEV 的有界重试不是 goal 的轮次，二者分开计数。
4. 若一个 HITL 长时间未答、goal round 达到 `blocked` 门槛（默认 3 轮），Lead 可 `update_goal blocked` 报“等待 Hx 回答”；human 回答后的 direct human turn 可 `update_goal resume`（blocked 允许 resume；paused 只有 human 能解）。
5. 不设计“goal 在 HITL 前 pause、回答后 resume”：pause 是 human-owned，模型不能 resume paused；及时 Ask 的回答也不是 direct human turn。

## 3. 固定 subagent preset 组合探针（临时 pack + 真实会话）

### C1 · Lead preset 只挂固定 subagent，不挂 team

临时把 Lead preset 的单个 `tool-subagent`（`allowedAgentPresets`）替换成 4 个固定实例：

```yaml
- id: tool-subagent-analyst
  config: { provider: spawn, toolName: analyst, agentPreset: analyst, maxDepth: 1 }
- id: tool-subagent-critic
  config: { provider: spawn, toolName: critic, agentPreset: critic, maxDepth: 1 }
- id: tool-subagent-panelist
  config: { provider: spawn, toolName: panelist, agentPreset: panelist, maxDepth: 1 }
- id: tool-subagent-validator
  config: { provider: spawn, toolName: validator, agentPreset: validator, maxDepth: 1 }
```

并从 bundle 临时移除 `agent-team` / `tool-agent-team` 两行。

会话：`session-bfd0b832-7d95-45d6-8fa7-e83b4e1e3a5a`（Lead，`agentPreset: lead`）。

Lead 的工具面：

```text
analyst, ask_user_question, bash, create_goal, critic, edit, get_goal, glob,
grep, panelist, present, read, read_image, skill, todo_write, update_goal,
validator, web_fetch, working_directory, write
```

结论：

- 4 个固定角色工具都挂上了；每个工具只对应一个 preset，`agent_preset` 不再暴露给模型，**省略即继承 Lead** 的路径被消除。
- team 工具（`spawn_teammate`、`team_task_*`、`wait_agent`）全部消失；Lead 没有 team 面。
- **但 `send_message` / `list_agents` / `interrupt_agent` 也消失了**。base 的 `tool-subagent-control` / `list-agents` 行不会自动进自定义 Lead preset；需要显式加行。见 C3。

### C2 · panelist child 的 header 与 persona

Lead 调用 `panelist`（`seq 19`）后，child：

```text
session 97604f55-be31-459e-95a7-a99d7c09c2e5
parentSession session-bfd0b832-...
origin subagent
delegationDepth 1
agentPreset panelist
tools: edit, read, read_image, skill, working_directory, write
system: "你是 BizSim 专家评审团的一名独立评审。..."
```

结论：**固定工具 = 固定 preset = 固定 child 面 = 固定 persona**。这正是 team 通道做不到的收窄；panelist 不再继承 Lead 的 26 个工具和 Lead persona。

### C3 · 加上 subagent control 行后的 Lead 面

在 4 个固定工具后加：

```yaml
- id: tool-subagent-control
  name: '@deepseek-ai/dsh-tool-subagent-control'
- id: tool-subagent-list-agents
  name: '@deepseek-ai/dsh-tool-subagent-control/list-agents'
```

会话：`session-56046356-98e6-42b1-8dcd-68987bf897bc`。

Lead 的工具面：

```text
analyst, ask_user_question, bash, create_goal, critic, edit, get_goal, glob,
grep, interrupt_agent, list_agents, panelist, present, read, read_image,
send_message, skill, todo_write, update_goal, validator, web_fetch,
working_directory, write
```

结论：去掉 team 后，只要显式挂 `tool-subagent-control` / `list-agents`，Lead 仍然可以 `send_message` / `list_agents` / `interrupt_agent` 直接管 continuable child；不需要 team 的 `send_message`/`wait_agent`/task board。**目标组合已被真实 header 证明。**

### C4 · 未测的部分

- 没有跑 `send_message` 到一个已结算的 panelist child（continuable 冷恢复）；工具面已证，行为未证。
- 没有跑 validator child 的真实 PEV 判断；composition 由 panelist child 同一机制证明，validator 的 preset 面由源码/preset 文件证明。
- 没有跑 `analyst` / `critic` child；它们与 panelist 用同一个 `tool-subagent` 机制，差异只在 preset。issue 的验收仍应各跑一次。

## 4. 结论（实验层）

1. **当前 PEV gate 是形状 gate**：空 hooks、空 hook results、空 DISPOSITION、任意 `pass` 都能过；validator 身份、hook 覆盖、轮次上限都不检查。
2. **fail 的 gate 行为是对的**；缺的是唯一的升级路径（`bsim block` + human `block_disposition`），而不是让 fail 通过。
3. **goal 可以在首个 human turn 创建并启动 round driver**；不能在 H1/H2 回答后可靠创建。Goal 只能做 run-level 目标，HITL 必须是 in-turn gate。
4. **固定 subagent preset 组合可行**：4 个角色工具 + 2 个 control 行，去掉 team，Lead 仍有 steering；child header/persona/tool face 都是角色面。这是 PEV 独立 validator 和执行角色收窄的原生载体。
5. 未做真实 PEV seeded-defect 行为探针；它是 issue 的验收测试，不是本轮已证事实。
