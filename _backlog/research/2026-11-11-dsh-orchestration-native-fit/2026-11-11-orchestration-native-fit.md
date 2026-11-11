---
topic: dsh-orchestration-native-fit
intent: 把 DSH 的委派/编排原语与本仓 run 编排逐项对照，区分 DSH 通道限制、本仓合同放置缺口和纯流程 bug；为后续 issue 提供可复核的底稿。
---

# DSH 编排原语 × BizSim 编排面：按通道、合同、证据三层对照

> 材料性质：活文档。DSH 侧读 `_digested/delegation-and-orchestration`，源码 pin 为 `vendor/dsh` = `dsh-v0.2.1-rc.5`（`b830ec9`）；本仓侧读 pack 组合、presets、skills、specs、docs 与本仓 `runtime/` 下的真实会话日志。
> 判据不是「有没有用 DSH 的工具」，而是四条：**循环归谁、能力面由谁给、合同放在哪、结论由哪一层证据证明**。

> 后续设计：PEV 转型、goal/HITL、固定 subagent 组合与三张 issue 见 [2026-11-11-pev-orchestration-design.md](2026-11-11-pev-orchestration-design.md)。本页是 as-is 审计，不是最终方案。

## 0. 结论先行

1. **没有另造运行时，也没有中心调度器。** Lead 用原生 session / skill / `ask_user_question` / `present` / Agent Teams / `subagent`；`bsim` 只写业务状态和 gate，不派工。这一层与 DSH 的原生形状一致。
2. **在「独立 leaf」上选对了唯一能收窄的通道。** panelist / validator 走 spawn `subagent` + preset；没有为了「看起来更像编排」而改用 `workflow`。这是正确的，因为 workflow 分支不能钉 preset。这个理由目前没有写进 decision，属于**未记录的隐性正确**，以后容易被「升级」掉。
3. **最大的缺口不是「少一个原语」，而是「声明的角色组合不是执行的组合」。** team 成员加入 Lead 的 preset，因此 analyst / critic 实际拿到的是 Lead 的 persona 和 26 个模型可见工具；`docs/design/20-roles.md` 却写它们只有 fs / search / skill / todo。真实会话已证（材料二）。
4. **第二个缺口是 leaf 的 preset 是可选参数。** Lead 的 `tool-subagent` 有 `allowedAgentPresets`，但没有默认 `agentPreset`；省略即继承 Lead。panelist 的独立性目前只靠 persona/skill 文本，不靠组合。这违反 DSH 的「默认窄、显式放宽」。
5. **第三个是纯本仓流程 bug：同一张 task 有两个 writer。** `simulate` skill 让 Lead 用 `reassign` 派活，team policy / spawn brief 又让 owner `claim`；两者同时发生就是 CAS 竞态。真实运行在 `seq 605` 返回 `TEAM_TASK_STALE_REVISION`（critic 已 claim task-3，Lead 的 reassign 仍带 revision 1，失败）。skill 还写「先 spawn，再建 task」，这会让 task board 变成事后登记；要么先建 task 再 spawn（owner claim），要么 spawn 后 reassign 并 `send_message` 唤醒。不是 deadlock，是会静默留下一个失败的 reassign；run 继续，但两个派工合同必须选一个。
6. **第四个是证据缺口。** `trace` gate 只查 Lead 的 preset 和三个工具；panel / PEV gate 只查文件形状；contract test 只读 preset YAML。没有任何检查读「teammate 实际是不是那个角色」。所以第 3、4 条不会被现有门禁发现。

一句话：**本仓在「用哪些原语」上大体是 DSH 原生的；在「角色能力面怎么落到组合」和「组合有没有被执行证据」上不是。**

## 1. 这轮到底问什么

这不是「DSH 有没有编排功能」的问题。DSH 有一整套原语，而且官方明确不提供中心 Task DAG executor。真正的问题是：

- BizSim 的每个角色**需要什么保证**（独立、无人类通道、只读、可持久、可 steering）？
- DSH 的每条通道**实际给什么保证**（独立 preset、继承组合、深度、寻址、容量）？
- 本仓把角色放到了哪条通道，把保证写在了哪层合同，最后用什么证据证明？

三个问题分别对应「通道」「合同」「证据」。下面按这三层展开。

## 2. DSH 的原生形状（只列承重结论）

### 2.1 五种交付：换的是「循环归谁」

| 交付 | 谁持循环 | 记忆在哪 | 完成证据 |
|---|---|---|---|
| 自己做 | 当前 Agent | 当前会话 | 自己的判断 |
| `subagent` | 子代理 | child 会话 | child 的最终回答 |
| `workflow` | 模型写的脚本 | 脚本变量 + 各 child 会话 | 脚本返回值 + run `stopReason` |
| `goal` | Goal Round Driver | 同一会话跨轮 | 模型自报 `complete` |
| `agent-teams` | Lead 与各成员 | 各自会话 + 任务板 | 任务状态 + Lead 把关 |

选择判据不是「任务大不大」，而是**循环归谁、承诺多深**。官方没有自动升级；默认停在能完成工作的最浅一层。

### 2.2 通道矩阵：只有 spawn 能钉独立 preset

| 通道 | 子代身份 | 独立 preset | 上下文 | 控制 |
|---|---|---|---|---|
| `subagent`（spawn） | 全新 child | **支持** `agentPreset` / `allowedAgentPresets` | 不继承父对话 | `send_message` / `interrupt_agent`，按 child id |
| `subagent_fork` | 父的已完成轮快照 | **不支持** | 继承前缀 | 同上 |
| `workflow` 的 `agent()` | run parent 的 child | **不支持**（只认 `label/phase/schema/provider/model`） | provider 自己的 | 只有 run 返回值 / 后台 job |
| `team` 成员 | Lead 的 child | **不支持**（请求无 preset 字段） | `fresh` 或 `fork` | `send_message` / `wait_agent`，按成员名 |

这条矩阵是后面所有判断的支点。它有两个直接推论：

- **想把子代变窄，只能 spawn + 薄 preset。** 没有 per-agent 工具白名单；`toolFilter` / `persona` 配置已退役。
- **team 成员的能力面 = Lead 的能力面。** 这不是配置错误，是当前 DSH 的通道语义。

### 2.3 两条合同原则

1. **默认窄，显式放宽。** `allowedAgentPresets` 是把选择权交给模型的唯一原生机制；默认值应该指向 leaf，而不是「省略 = 继承父」。
2. **合同随能力走。** 工具自己的边界住在 tool description；必须先于行动生效的规则住在 scoped prompt section；长流程住在 skill；只给人看的住在 docs。把引擎事实写成文本等于没有约束。

### 2.4 证据分层

DSH 的六条不变量里，与本轮直接相关的三条：

- **策略随工具走**：边界句在工具 description / prompt section，不在部署 persona。
- **深度是绝对量**：`maxDepth` 是绝对上限，不是每跳预算。
- **挂载绿 ≠ 行为绿**：声明、挂载、机制、行为是四层证据，每层只证明自己那层。

本仓的 `trace` gate / panel gate / preset test 分别停在哪一层，是第 6 节的核心。

## 3. BizSim 的诉求：不是「想用 team」，是要这些保证

| 角色 | 需要的保证 | 失败会怎样 |
|---|---|---|
| Lead | root 入口；唯一人类通道；最终 `present`；组队与综合 | 谁都能问人 / 谁都能交付，H0–H2 失去单一入口 |
| analyst | 一个 lens；无人类通道；不写最终建议；共享 case 文件；可被 Lead steering | 用 `ask_user` 打断人；用 `present` 把中间产物当交付 |
| critic | 红队；无 `ask_user`、无 `present`、不委派；证据质量 | 红队直接问人，或把失败模式写成最终建议 |
| panelist | 独立上下文；一次性；不互看 verdict；结构化 verdict | 评审互相污染；Lead 自己写 verdict 也能过 gate |
| validator | 独立上下文；只写 VALIDATE；不读 EXECUTE 推理；不问人 | PEV 变成自证；Lead 可代写 VALIDATE |
| PEV loop | 有界重试（最多 2 轮）；超界升级人 | 无限自修；或把 fail 静默降级 |
| HITL | 只有 Lead 在 H0/H1/H2 问人；问题与决定进 `decisions/` | 子会话问出的答案不进 run 决定 |
| 审计 | DSH session log 是执行 trace；`state.json` 是业务状态 | 用文件形状冒充执行证据 |

这些诉求里，**panelist / validator 是「独立 + 一次性」；analyst / critic 是「角色边界 + 共享工作区 + 可 steering」**。两类诉求对应两条不同通道，不能用一个拓扑硬套。

## 4. 本仓 as built

### 4.1 组合

| 层 | 内容 | 位置 |
|---|---|---|
| bundle 行 | `agent-team`、`tool-agent-team`、`bizsim-hitl-answerer` | `packages/bizsim-pack/cordis.patch.yml` |
| Lead preset | persona + fs/search/skill/todo/bash/web + `tool-subagent` + `tool-goal` + `tool-ask-user` + `tool-present` | `presets/lead/preset.patch.yml:53-80` |
| leaf presets | analyst / critic：fs/search/skill/todo；panelist / validator：fs/skill | `presets/<role>/preset.patch.yml` |
| Lead 的 subagent 行 | `provider: spawn`、`maxDepth: 2`、`allowedAgentPresets: [analyst, critic, panelist, validator]`，**无默认 `agentPreset`** | `presets/lead/preset.patch.yml:61-71` |
| team 工具 | `spawn_teammate` / `send_message` / `wait_agent` / `team_task_*` | host 行，所有 team member scope |

实际模型面 = **base host 行 + preset 行**。`docs/design/20` 的 Tools 列只描述 preset 行，不是完整运行时面；即便 preset 正确，base 行（如 `read_image`、`working_directory`、subagent 控制）也会在。这一点在 G1/G6 里一并算。

### 4.2 拓扑

```text
Lead (preset lead, depth 0)
├─ teammate analyst-finance  (spawn_teammate, fresh, depth 1)  ← 设计意图 analyst
├─ teammate analyst-market   (spawn_teammate, fresh, depth 1)  ← 设计意图 analyst
├─ teammate critic           (spawn_teammate, fresh, depth 1)  ← 设计意图 critic
├─ subagent panelist ×3–5    (agent_preset: panelist, depth 1) ← 设计意图，未观测
└─ subagent validator        (agent_preset: validator, depth 1)← 设计意图，未观测
```

注意：`spawn_teammate` 是 team 通道，不是 `subagent`；两者都从 Lead 的 depth 0 起算，child 都是 depth 1。

### 4.3 真实会话证据（2026-11-11，controlled observation，partial）

`runtime/harness-home/sessions/--private-tmp-bizsim-operator-project--/` 下，`case-operator-1`（quick_review）的三个 teammate：

| 会话 | 角色标签 | parent | depth | `agentPreset` | 工具数 |
|---|---|---|---|---|---|
| `session-571a3bc9…` | Lead | — | 0 | `lead` | 26 |
| `3744d4a8…` | Finance lens analyst | `session-571a3bc9…` | 1 | **`lead`** | 26 |
| `a1567d3f…` | Market lens analyst | `session-571a3bc9…` | 1 | **`lead`** | 26 |
| `94fbbc55…` | Red team critic | `session-571a3bc9…` | 1 | **`lead`** | 26 |

三个 teammate 的模型可见工具与 Lead **完全相同**：

```text
ask_user_question, bash, create_goal, edit, get_goal, glob, grep,
interrupt_agent, list_agents, present, read, read_image, send_message,
skill, spawn_teammate, subagent, team_task_create, team_task_get,
team_task_list, team_task_update, todo_write, update_goal, wait_agent,
web_fetch, working_directory, write
```

三个 teammate 的 `system/message` 都以这句话开头：

```text
你是 BizSim 的推演主编（Lead）。输入是一份商业计划（BP），输出是一份可审计的《决策简报》；人保留最终经营决定权。
```

随后 team 的 identity context 又说 `You are teammate "critic"`。也就是说，**同一个 system prompt 里同时有「你是 Lead」和「你是 teammate」两个身份**。

调用顺序（Lead 日志）：

```text
team_task_create ×3  (seq 565, 568, 571)
spawn_teammate ×3    (seq 578, 583, 588)
team_task_update reassign ×3 (seq 598, 601, 604)
wait_agent / list_agents ...
```

这与 `simulate` skill 写的「先 spawn，再建 task、再 reassign」相反，见 §6 G3。

而且这次顺序**也没有完全跑通**：`seq 605` 返回 `TeamError TEAM_TASK_STALE_REVISION`：

```text
stale team task "task-3" revision 1; current revision is 2
```

原因是 spawn brief 让 critic 自己 `claim` task-3（revision 2），Lead 随后仍按 revision 1 做 `reassign`，CAS 失败。run 继续，task 最终归 critic；所以这是**两个 writer 的竞态**，不是 deadlock。它比 deadlock 更隐蔽：失败的 reassign 只是日志里的一条错误，gate 不会看。

### 4.4 现有证据层

| 检查 | 读什么 | 能证明什么 | 不能证明什么 |
|---|---|---|---|
| `tests/contracts/presets.test.mjs:11-15` | preset YAML | Lead 的 preset 有 web，analyst/critic 的 preset 没有 | teammate 运行时没有 web |
| `src/lib/gates/trace.mjs:56-70` | Lead 会话 header | Lead 的 preset 是 `lead`，且有三个工具 | teammate 的实际 preset / 工具面 |
| `src/lib/gates/panel.mjs` | `panel/verdicts/*.json` 形状与数量 | 有 ≥3 份 verdict | 是谁写的、是否独立 |
| `src/lib/gates/pev.mjs` | `VALIDATE.md` 的 `validated_by` 等字段 | 文件里声明了验证者 | 验证者是不是独立 subagent |
| `src/lib/publish.mjs` | 绑定 session 的 present receipt / log | Lead session 里 present 了 FINAL | 谁写的 FINAL |

`tests/contracts/presets.test.mjs:11` 的测试名叫 “only the Lead has the web tool face”，但它只读 YAML；真实 teammate 的 header 里有 `web_fetch`。这是**测试名超过证据层**的典型。

## 5. 对照表：哪些是原生，哪些不是

| 诉求 | DSH 原生答案 | 本仓现状 | 判定 |
|---|---|---|---|
| 根会话、人类通道、最终交付 | root + `ask_user_question` + `present` | Lead preset | ✅ 原生 |
| 独立 panelist / validator | spawn + 薄 preset（唯一收窄杠杆） | `subagent` + `allowedAgentPresets`，但无默认 preset | ⚠️ 通道对，默认错 |
| 角色权限边界（critic 不问人 / 不 present / 不委派） | 只能 spawn + preset；team 不能收窄 | team + 继承 Lead 面 | ❌ 声明的边界没有执行载体 |
| 持久协作、共享任务板 | team | team | ✅ 原生（experimental 风险已由 D4/D100 记录） |
| 3–5 个独立 panel 的扇出 | 官方阶梯是 workflow | `subagent` ×N | ✅ 在 preset 约束下的正确选择；但理由未记录 |
| PEV 有界重试（2 轮） | 父代理的有界策略；ralph 不适合 | Lead 驱动 + 文件 gate | ✅ 原生 |
| 跨轮长目标 | goal | `tool-goal` 已挂，无使用合同 | ⚠️ 未用 / 有越权续跑风险 |
| 后台执行 / 定时 | jobs / schedule | 未挂 | ✅ 不需要 |
| 业务状态 | 不放进 session log | `state.json` + `bsim` | ✅ 分层正确 |
| 执行证据 | session log + 证据分层 | 只查 Lead 面 / 文件形状 | ⚠️ 角色面没有执行证据 |

## 6. 缺口

### G1 · team 成员不是角色：analyst / critic 继承 Lead 的 persona 与全工具面

**事实**（材料二）：三个 teammate 的 header 都是 `agentPreset: "lead"`、`delegationDepth: 1`；工具面与 Lead 完全相同；system prompt 含 Lead persona。`spawn_teammate` 的请求字段只有 `name/description/prompt/context/provider/signal`，没有 preset/persona/toolFilter（`vendor/dsh/packages/experimental/agent-team/src/types.ts:165-172`；`roster.ts:264-274`）。team 成员加入 Lead 的组合（`child-agent.ts:186-202`）。

**机制**：DSH 的 team 通道按设计就不可按子代收窄。这不是 bug，是 `composition/01` 的矩阵；`composition/03` 还专门写了「名字不等于能力」。

**影响**：

- `docs/design/20-roles.md:23-24` 的 analyst/critic 工具面只在 preset 文件里成立，在 team 执行路径上不成立。
- 同一 system prompt 里「你是 Lead」与「你是 teammate」冲突；角色约束只能靠 spawn brief 临时补，而 observed brief 没有写「不问人 / 不 present / 不委派」。
- teammate 因此拥有 `ask_user_question`（可能绕开 Lead 的 H0–H2 单一入口）、`present`（可以把中间产物声明成交付）、`subagent`（可以在 depth 2 再委派，违反 critic 的「不委派」）。
- 这不是「可能发生」的抽象风险：capability 已在真实 header 里；observed 只是没有实际调用。

**选项**（判断，不是授权）：

- **A. 接受 team 面，改合同**：把 Lead persona 改成对 Lead/teammate 都成立的中性文本；把「不问人 / 不 present / 不委派」写进每个 spawn brief 的固定段；删掉 `docs/design/20` 里会让人误读的 Tools 列，改成「preset 面」与「team 实际面」两列。
- **B. 把 authority-bound 角色移出 team**：analyst / critic 也用 spawn `subagent` + 各自的薄 preset；失去 team 的持久任务板与 steering，得到真正的能力边界。适合「角色边界优先于协作持久性」的产品判断。
- **C. 上游能力**：等 DSH 给 team 成员 per-member preset / persona / tool filter；在 support 之前不要把 authority 关键路径压在 team 上。记录触发条件，不阻塞当前发布。

**不建议**：把 `docs/design/20` 的表继续当作 team 的保证。它现在是「无执行者的声明」（九陷阱 #3）。

### G2 · panelist / validator 的 preset 是可选参数，省略即继承 Lead

**事实**：Lead 的 subagent 行有 `allowedAgentPresets` 但没有 `agentPreset`（`presets/lead/preset.patch.yml:61-71`）。`SubagentPresetSelection.resolve()` 在 `agent_preset` 省略时返回 `config.agentPreset`；未配置就是 `undefined`，即继承父（`vendor/dsh/.../preset-selection.ts:89-95`）。工具参数描述直接写 “Omit to inherit the parent agent's current preset.”（`:47`）。

**机制**：`allowedAgentPresets` 只把选择权交给模型；它不改变「省略 = 角色克隆」。DSH 的 native pattern 是默认 leaf、显式放宽；当前配置是默认最宽。

**影响**：

- `simulate` skill 的 panel 步骤只说 “Spawn 3–5 one-shot panelists”，没有写 `agent_preset: panelist`（`presets/lead/skills/simulate/SKILL.md:33-36`）；validator 步骤写了（`:27`）。一个照 skill 字面执行的模型可以在 panel 上省略 preset，得到 3–5 个 Lead 克隆。
- allowlist 的成员也反了：`analyst` / `critic` 是 team 路径不用的，`panelist` / `validator` 才是需要默认的 leaf；默认没有指向它们，反而把四个都交给模型选。
- panel 的独立性（spec `expert-panel` 的 “A panelist SHALL NOT read another verdict”）就只剩 persona/skill 文本；而 panelist 的 persona 根本不会被挂载。
- 观测缺口：本仓 `runtime/` 下没有 `agentPreset: panelist` 或 `validator` 的会话 header，所以「正常路径确实传了 preset」尚未被真实会话证明。

**选项**：

- **A. 设默认**：`agentPreset: panelist`，validator 由模型显式传 `agent_preset: validator`。一行改动；默认变窄；validator 误省略时仍是窄 leaf（但角色错）。
- **B. 两个固定工具**：同包双实例，`toolName: panelist`（`agentPreset: panelist`）与 `toolName: validator`（`agentPreset: validator`），不暴露 `agent_preset` 参数。角色身份从参数变成工具，最符合「合同随能力走」；代价是 tool surface 多一个名字，skill 要改。
- **C. 保持单工具**：把「panelist 必须显式传 preset」写进 simulate skill 和工具 description，并加一个会读真实 header 的 gate。文本约束，最便宜，最弱。

**判断**：B 最像 DSH 原生（角色 = 工具 = 组合）；A 是最小改动；C 只有在 A/B 都不接受时才合理。

### G3 · team 派工有两个 writer：skill 的 reassign 与 brief 的 claim 互相踩

**事实**：

- `simulate` 说 “Spawn the teammates first, then create Team tasks … assign the owner with `team_task_update` action `reassign` … Use `wait_agent` until each teammate is inactive” （`presets/lead/skills/simulate/SKILL.md:8-12`）。
- team 的模型面政策说 “Shared-task workflow is list, get, claim with the current revision, perform the work, then complete.”；同时 “Task readiness never starts an owner.”；`wait_agent` “never wakes inactive members”，没有 active peer 时立即 `noProgress`（`tool-agent-team/src/index.ts:41`、`:45`、`:269-280`）。
- observed 的 spawn brief 让 teammate “team_task_list → team_task_get → claim”；Lead 又按 skill 做 `reassign`。`seq 605` 因此返回 `TEAM_TASK_STALE_REVISION`。
- 真实顺序是 create → spawn → reassign（seq 565/568/571 → 578/583/588 → 598/601/604），与 skill 的「先 spawn」相反；但即使这个顺序也不是单一 writer。

**机制**：`claim` 和 `reassign` 都改 owner/readiness，都带 `expected_revision`。两个 writer 的时序决定结果：后写者可能 stale，也可能用新 revision 成功并覆盖前者的 owner。observed 是 critic 先 claim（revision 2），Lead 的 reassign 仍基于 revision 1，失败。失败方通常继续跑，所以错误不会中断 run，只会留下一个不一致的指派。skill 的「先 spawn」还叠加第二种失败：teammate 在 task 存在前被要求等，可能 inactive；之后 reassign 不唤醒，`wait_agent` 看不到 active peer，Lead 可能读到空文件。

**影响**：派工合同自相矛盾；照 skill 字面执行会得到 CAS 错误或空产出。observed run 已经出现 CAS 错误，但没有 gate 看到。它是「静默失败」，不是「跑通」。

**修法**：只能选一个 writer。

- **Owner claims（observed 的有效部分）**：create → spawn，brief 里带 task id 和 claim 流程 → teammate claim；**Lead 不再 reassign**。
- **Lead assigns**：create → spawn，brief 里说「等指派」→ Lead reassign → `send_message` 唤醒 owner；**teammate 不 claim**。
- 两种都要 `list_agents` 确认 active peer 再 `wait_agent`；超时后 re-list，不轮询。

**判据**：一次 probe 里 N 个 task 全部 `completed`，owner = 实际写文件的人，且日志里零 `TEAM_TASK_STALE_REVISION`、零 `noProgress` 误判。

### G4 · 角色能力面没有执行者：gates/tests 只到声明层或文件层

**事实**：

- `tests/contracts/presets.test.mjs:11-15` 读 preset YAML，不读运行时 header；测试名 “only the Lead has the web tool face” 与真实 teammate 的 `web_fetch` 冲突。
- `src/lib/gates/trace.mjs:56-70` 只查 Lead 的 `agentPreset` 与 `ask_user_question/present/spawn_teammate`。它**不要求 `spawn_teammate` 被调用**，也不查 teammate/subagent；一次完全没有 team 的 run 也能过 trace。
- `src/lib/session-log.mjs:286` 想在 `team/member` 事件上读 `agentPreset`，但该事件的字段只有 `id/name/description/provider/context/phase`（真实日志已核）；这条 lookup **永远读不到**。唯一有 preset 的是 child 自己的 `session` header，而没有任何 gate 读它。`src/lib/trace.mjs:228-283` 的 `findWorkspaceSessions` 已经能枚举 child session，证据可达但未用。
- `src/lib/gates/panel.mjs` 只查 ≥3 份 verdict 的字段，不查作者与独立性；3 份内容相同的 JSON 也能过（文件名不同即可）。
- `src/lib/gates/pev.mjs` 的 `validated_by` 是文件里的自报字段，不是会话证据。
- `src/lib/publish.mjs` 只认绑定 session 的 present；teammate 的 present 不能过 publish（这是对的），但 teammate 仍可向用户发卡片。
- 即使 `agentPreset` 正确，panelist/validator preset 里的 `tool-fs` 仍覆盖整个 case 的 read/write；「不读另一个 verdict」「不读 EXECUTE」是 persona 约束，不是组合约束。能证明它的只有 session log 的 tool call，不是文件 gate。

**影响**：一个 Lead 可以自己写完 `work/market.md`、`work/red-team.md`、`panel/verdicts/*.json`、`VALIDATE.md`，所有 gate 仍可能 PASS。产品的「专家 panel / 独立验证」是价值主张，但 gate 只证明文件形状。这不是说实际运行一定作弊；是说**没有证据层能区分「独立角色写的」和「Lead 自己写的」**。G1/G2 的修复只解决「挂什么组合」，不解决「组合有没有按合同行动」；后者只能靠 session log 证据。

**可行的证据升级**（判断）：

- `bsim trace` 已经有 team member 计数与 orphan 列表；可以扩展为读 teammate/subagent 的 header，记录 `agentPreset` 与工具面。
- 对 `run_type` 为 stress_test / decision_review 的 run，要求 panel 至少有 N 个 `agentPreset: panelist` 的 child session，validator 至少有 1 个 `agentPreset: validator` 的 child session；缺失时 gate 给 WARN 或 FAIL（取决于产品选择）。
- 对 critic/analyst，至少记录「它们是 team 成员，preset 是 lead」这个事实；如果要坚持角色边界，就不能只靠文件。

**边界**：session 日志是本地的，run bundle 是可移植的；不能把日志复制进 bundle。证据升级只能作为本机 gate / probe，或在 bundle 里存 derived summary（像 `logs/session-summary.json` 那样）。这需要在 change 的 design 里明确。

### G5 · 预算、parent 与 goal：三个未收紧的约定

- **`maxDepth: 2`**：Lead 的 subagent 行是 2，而实际 leaf（panelist/validator）没有再委派工具；teammate 继承了这行，因此 critic 可以在 depth 2 再 spawn。若角色表说 critic「不委派」，`maxDepth: 1` 才是最小预算；若确实要允许 teammate 委派，应在文档与 gate 里写明「谁可以」。
- **validator 的 parent 未指定**：`simulate` 只说 “Validator is an independent `subagent` with `agent_preset: validator`”，没说谁 spawn。teammate 继承 `subagent` + allowlist，因此 critic/analyst 可以在 depth 2 spawn 一个“独立” validator；PEV 证据无法归属 parent。把 validator 固定给 Lead（配 `maxDepth: 1`）或写清谁可以，才能让独立性可归因。
- **`tool-goal`**：Lead 挂了 `create_goal/get_goal/update_goal`，但 persona/skill/spec 没有一处说何时用。run 是 H0/H1/H2 人类 checkpoint 驱动的；goal 的自动续轮与「H 之外不打断」相冲突。观测里没有使用，但这是一个没有合同的常驻能力。选项：移除该行，或写一条「run 不创建 goal，用 todo_write」的合同。

这三条是 P2/P3：不会立刻坏，但会让「谁在推进」变得不可读。

### G6 · 文档与测试名超过证据层

- `docs/design/20-roles.md:20-26` 的 Tools 列描述的是 preset 文件，不是 team 执行面；`:44-47` 又说 teammates 继承 Lead。两句话放在一起，读者很容易把「preset 有」当成「team 成员有」。
- `tests/contracts/presets.test.mjs:11` 的测试名把「preset YAML」说成「tool face」。
- `docs/guides/62-plugin-authoring.md:28` 说 `subagent(agent_preset=…)` 挂不同 preset，但没说省略会继承父；这是最容易踩的坑。

这些不是行为 bug，但会让 review 得出错误结论。修文档的成本最低，应该和 G1/G2 的决策一起做。

## 7. 不是缺口：不要过度整改

| 看起来像 | 实际 | 为什么保留 |
|---|---|---|
| 没用 `workflow` 扇出 panel | workflow 的 `agent()` 不接受 preset；分支会继承 Lead 的组合 | 用 workflow 会把 panelist 变成 Lead 克隆，违反独立性。当前 `subagent` ×N 是**在约束下的正确选择**；应把理由写进 decision，防止未来「升级」 |
| 没用 `ralph` 做 PEV 修复 | ralph 是不可变目标的 fresh-agent 循环，官方要求人类显式要求 | PEV 是 2 轮有界修复，父代理策略足够；ralph 会引入不必要的长循环 |
| 没挂 `jobs` / `schedule` | panel/validator 的 subagent 是异步的，`wait_agent` 已够；HITL 没有超时设计 | 不需要为了「编排完整」而加后台/定时面 |
| team + subagent 两套委派面并存 | 官方 team bundle 会 disable `tool-subagent*`；本 pack 为了 panelist/validator 保留 subagent | 这是 D100 的 deliberate divergence；official bundle 会拿走产品需要的工具面。不是 bug，但需要行为测试，不能只靠 D100 的文字。另外 base 的 `tool-subagent-control` / `list-agents` 与 team 的同名 scoped 工具在 Lead scope 重叠；observed `list_agents` 返回的是 team roster，但没有任何测试断言这个优先级。官方 profile 直接 disable 这些 base 行，本 pack 保留它们，需一次 precedence 测试 |
| `bsim` 的 phase 状态机像中心调度器 | 它只写业务状态、跑 gate，不派工 | DSH 的原生结论是「没有中心 executor」；本仓没有违反，不应为了「更像 DSH」把它改成 agent 调度器 |
| `state.json` 与 session log 分开 | 业务状态 vs 执行 trace | 这正是 DSH 的分层；把 state 塞进 session log 才会造第二个 authority |

**注**：本表的「不是缺口」只表示它不是 bug，不等于它是最优 carrier。PEV 设计材料进一步判断 team 应从 run 主链路退役（见 worker-topology 卡）；两者不矛盾：不是 bug ≠ 应该保留。

## 8. 待证（不要写成已证）

- **panelist / validator 的正常路径**：本仓 `runtime/` 下没有 `agentPreset: panelist` / `validator` 的会话 header。需要一次真实 panel + PEV 运行，读 child header 与工具面。
- **`allowedAgentPresets` 的误选率**：模型在 panel 任务上是否会省略 `agent_preset`，需要真模型探针记录参数；静态阅读只能证明「可以省略」。
- **teammate 实际调用 `ask_user_question` / `present` / `subagent` 的行为**：当前证据是能力面，不是实际调用。需要一次受控 probe 或历史日志中的调用记录。
- **官方 `agent-team-profile` + 本 pack 的 subagent 行**：`bsim setup/doctor` 拒绝同装；但「如果同时装，team 成员是否还拿 subagent」没有真实 boot 证据。D100 已记录拒绝路径，不需要重开，除非要改 owner 决策。
- **`maxDepth: 2` 的实际用途**：是否有任何 skill/brief 让 teammate 委派？当前文档说 critic 不委派，但 validator 由谁 spawn 没有写死。需要把「谁 spawn validator」写成一条合同，再决定 1 还是 2。
- **team 与 subagent 两套控制面在同一个 Lead scope 里如何共存**：team 的 `send_message` / `interrupt_agent` / `list_agents` 会遮蔽 base 的 subagent 控制面；panelist/validator 不是 team member，它们的返回通道与上面这套遮蔽没有真实会话证据。需要一次 panel + PEV 运行，读 child header 与 tool call，不要只读组合 YAML。

## 9. 建议的处置顺序（判断，不是授权）

| 顺序 | 动作 | 理由 | 证据 |
|---|---|---|---|
| 1 | 统一 team 派工 writer（create → spawn 带 task id → claim；禁止 Lead 再 reassign） | 纯 bug，成本最低，能直接消除 CAS 竞态 | 一次 probe：每个 task 完成、owner = 实际写者、零 `TEAM_TASK_STALE_REVISION` |
| 2 | 给 panelist/validator 钉默认/固定 preset | 组合层修复，直接落实 panel 独立性 | 真实 panel 运行的 child header `agentPreset: panelist/validator` |
| 3 | 对 G1 做产品决策：接受 team 面并改合同，或把 analyst/critic 移到 subagent | 这是产品取舍，不是纯 bug；需要 owner 定性 | 一次 quick_review 的 teammate header + persona 证据 |
| 4 | 给角色面加执行证据（trace / gate / probe） | 让 1–3 不会回退；把「文件形状」升级到「执行证据」 | 一个 Lead 自写 role 文件的 run 会被 gate 识别 |
| 5 | 收紧 `maxDepth` / 处理 `tool-goal` | 预算与「谁在推进」的清晰度 | 组合读数 + 一次 goal 行为的 probe |
| 6 | 修 docs/design/20 的 Tools 列与测试名 | 防止 review 误判 | 文档 diff + 测试名与断言一致 |

**上游记录**（不阻塞发布）：

- **U1**：`spawn_teammate` 没有 per-member preset/persona/toolFilter；team 成员只能加入 Lead 组合。触发条件：DSH 新增 per-member 组合能力，或 team 从 experimental 转稳定。
- **U2**：workflow `agent()` 不支持 preset；无法做「结构化扇出 + 独立 leaf 组合」。触发条件：workflow 增加 `agentPreset`，或产品需要确定性聚合。
- **U3**：team task readiness 不派发、`wait_agent` 不唤醒；所有 team 流程都必须自己写「谁唤醒谁」。这不是本仓能修的，只能把顺序写对。

## 10. 证据入口

| 事实 | 入口 |
|---|---|
| team 成员请求无 preset/persona | `vendor/dsh/packages/experimental/agent-team/src/types.ts:165-172`；`roster.ts:264-274` |
| spawn_teammate 参数无 preset | `vendor/dsh/packages/experimental/tool-agent-team/src/index.ts:193-218` |
| 子代加入父 preset | `vendor/dsh/packages/subagent/subagent/src/child-agent.ts:186-202` |
| subagent 省略 preset = 继承父 | `vendor/dsh/packages/subagent/tool-subagent/src/preset-selection.ts:47`、`:89-95` |
| workflow 不支持 preset | `vendor/dsh/packages/workflow/workflow-ptc/src/runtime.ts:33` |
| team readiness 不派发 / wait 不唤醒 | `vendor/dsh/packages/experimental/tool-agent-team/src/index.ts:41`、`:45`、`:269-280` |
| Lead 的 subagent 配置 | `packages/bizsim-pack/presets/lead/preset.patch.yml:61-71` |
| analyst/critic preset 面 | `packages/bizsim-pack/presets/analyst/preset.patch.yml`、`presets/critic/preset.patch.yml` |
| simulate 派工顺序 | `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md:8-12` |
| 角色表与继承说明 | `docs/design/20-roles.md:20-26`、`:44-47` |
| preset 测试只读 YAML | `tests/contracts/presets.test.mjs:9-15` |
| trace gate 只查 Lead 面 | `packages/bizsim-pack/src/lib/gates/trace.mjs:56-70` |
| 真实 teammate 会话 | 材料二：`2026-11-11-teammate-face-observation.md` |
| DSH 侧矩阵与原则 | `_digested/delegation-and-orchestration/preset-composition-and-contract-placement/01`、`03`、`04`；`primitive-selection/02`；`design-perspectives/04` |

## 11. 一句话给下一轮

**不要把「用了 team」当成「实现了角色」；也不要把「文件 gate 绿」当成「独立角色执行过」。** 本仓的下一步不是再加一个编排原语，而是把 panelist/validator 的 preset 从「模型可选」变成「组合固定」，把 analyst/critic 的角色边界从「docs 表 + spawn brief」变成「产品明确接受 team 面」或「移出 team」，并让至少一条 gate 读真实 child header。
