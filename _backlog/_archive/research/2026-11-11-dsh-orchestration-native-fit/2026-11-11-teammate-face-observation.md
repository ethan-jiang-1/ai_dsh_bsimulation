---
topic: dsh-orchestration-native-fit
intent: 记录一次真实 quick_review 运行里三个 teammate 会话的 preset/工具面/persona 与 Lead 的派工顺序，作为「team 成员不是角色」的可复核证据。
---

# Teammate 角色面观察 — case-operator-1（2026-11-11）

- 性质：**controlled observation，partial**。这是一次 operator/probe run，不是完成的 product run；只用来证明「team 成员的组合长什么样」，不证明业务结论。
- 环境：`vendor/dsh` = `dsh-v0.2.1-rc.5`（`b830ec9`）；pack = `dsh-bizsim-pack@0.5.3`；profile = `runtime/harness-home/profiles/bizsim`（source link）。
- 案例：`/private/tmp/bizsim-operator-project/runs/case-operator-1`，`run_type: quick_review`，phase `basis`（partial）。
- 日志：`runtime/harness-home/sessions/--private-tmp-bizsim-operator-project--/`，`session.v4.jsonl.zstd`。

## 1. 三个 teammate 的 header

| 会话 | 标签 | parent | origin | depth | `agentPreset` |
|---|---|---|---|---|---|
| `session-571a3bc9-a5ad-422e-bb1e-af3bd8499073` | Lead | — | — | 0 | `lead` |
| `3744d4a8-d93c-41c9-adc8-69f2169f706e` | Finance lens analyst | `session-571a3bc9…` | `subagent` | 1 | **`lead`** |
| `a1567d3f-10eb-49b0-a24e-e63a3c167b73` | Market lens analyst | `session-571a3bc9…` | `subagent` | 1 | **`lead`** |
| `94fbbc55-01fd-4684-bf29-41cdeff0792e` | Red team critic | `session-571a3bc9…` | `subagent` | 1 | **`lead`** |

复现：

```sh
for id in 3744d4a8-d93c-41c9-adc8-69f2169f706e \
          a1567d3f-10eb-49b0-a24e-e63a3c167b73 \
          94fbbc55-01fd-4684-bf29-41cdeff0792e; do
  f=$(find runtime/harness-home/sessions -path "*$id*" -name 'session.v4.jsonl.zstd')
  zstd -dc "$f" | head -1
done
```

三条 header 的 `agentPreset` 都是 `"lead"`，`origin` 都是 `"subagent"`，`delegationDepth` 都是 `1`，`parentSession` 都指向 Lead。它们不是 `agentPreset: analyst` / `critic`。

## 2. 工具面：与 Lead 完全相同

三个 teammate 的 `request/header.tools` 都是 26 个：

```text
ask_user_question, bash, create_goal, edit, get_goal, glob, grep,
interrupt_agent, list_agents, present, read, read_image, send_message,
skill, spawn_teammate, subagent, team_task_create, team_task_get,
team_task_list, team_task_update, todo_write, update_goal, wait_agent,
web_fetch, working_directory, write
```

Lead 的同一字段也是这 26 个。对照：

- `presets/analyst/preset.patch.yml` 的模型面是 fs / search / skill / todo；
- `presets/critic/preset.patch.yml` 的模型面也是 fs / search / skill / todo；
- 实际 teammate 面多出：`bash`、`web_fetch`、`ask_user_question`、`present`、`create_goal/get_goal/update_goal`、`spawn_teammate`、`subagent`、`team_task_*`、`send_message`、`wait_agent`、`interrupt_agent`、`list_agents`。

这不是「teammate 的 preset 配错了」：`spawn_teammate` 请求没有 preset 字段，team 成员加入 Lead 的组合。详见主材料 §6 G1 的源码入口。

## 3. persona：system prompt 里同时是 Lead 和 teammate

三个 teammate 的 `system/message` 都以 Lead persona 开头：

```text
你是 BizSim 的推演主编（Lead）。输入是一份商业计划（BP），输出一份可审计的《决策简报》；人保留最终经营决定权。
你的职责只有五件：H0 立项、建 Basis、组队推演、综合 assessment、编排 PEV/panel 并交付。……
```

随后 team identity context 写：

```text
You are teammate "critic".
Your Team Lead is named "lead".
```

同一条 system prompt 里因此有两个身份。这是 `spawn_teammate` 加入 Lead 组合的直接后果，不是模型误读。

## 4. 实际工具调用

从 `tool/call` 事件读到的调用：

| 会话 | 调用 |
|---|---|
| Finance analyst | `team_task_list`, `bash`, `team_task_update`, `team_task_get`, `read`, `write`, `edit`, `send_message` |
| Critic | `team_task_list`, `bash`, `team_task_update`, `read`, `write`, `edit`, `send_message` |

观察：

- analyst 用了 `bash`，而 analyst preset 没有 bash 行；它用的是继承来的 Lead 面。
- 没有观察到 `ask_user_question` / `present` / `subagent` 的实际调用；但 header 里三个工具都在。**能力面是已证的，实际调用是未证的。**
- 没有观察到 `agentPreset: panelist` / `validator` 的会话。panel/validator 的窄路径在这批日志里是空的。

## 5. Lead 的派工顺序

Lead 日志里的 team 调用：

```text
team_task_create ×3          seq 565, 568, 571
spawn_teammate ×3            seq 578, 583, 588
team_task_update reassign ×3 seq 598, 601, 604
wait_agent / list_agents ... seq 630+
```

先建 task，再 spawn，再 reassign。`simulate` skill 写的是「先 spawn，再建 task、再 reassign」（`presets/lead/skills/simulate/SKILL.md:8-12`）。这次运行没有按 skill 的顺序；而且它**也没有完全跑通**：

```text
seq 605  tool/result  isError
Error: stale team task "task-3" revision 1; current revision is 2
```

原因是 spawn brief 让 critic 自己 `claim` task-3（revision 2），Lead 随后仍按 revision 1 做 `reassign`，CAS 失败。run 继续，task 最终归 critic；这是**两个 writer 的竞态**，不是 deadlock。主材料 §6 G3 把修法写成「只能选一个 writer」，不是简单的「换顺序」。

## 6. 这次观察不能证明什么

- 不能证明 panelist/validator 的正常路径会不会传 `agent_preset`；它们的会话在这批日志里不存在。
- 不能证明 teammate 会实际调用 `ask_user_question` / `present` / `subagent`；只证明它们有这些工具。
- 不能证明官方 `agent-team-profile` 与本 pack 的 subagent 行同装后的行为；`bsim setup/doctor` 本来就拒绝同装（D100）。
- 不能证明业务结论、FINAL 质量或 H1/H2 决策；这是一个 partial run。
