---
topic: dsh-orchestration-native-fit
intent: 把 PEV 从“形状仪式”改造成 DSH 原生的、可证明的独立验证循环；给出 goal/HITL、subagent 组合、gate 和执行顺序的完整设计，供 issue 卡引用。
---

# PEV 的正确定位与 DSH 原生改造

> 设计对象：PEV-A（assessment 验证，H1 前）与 PEV-C（candidate 验证，H2 前）。
> 约束：保住原意图——**独立验证、证据约束、人保留决定权**；不另造运行时。
> 证据：主材料、实验记录、独立复核。未做的行为探针在第 9 节标为验收测试，不写成已证。

## 0. 结论先行

1. **PEV 不是 workflow，也不是 team。** 它是 **Lead 持有的有界验证循环**：Lead 写/派 PLAN，Executor 按 PLAN 产出/修改 artifact，**独立 validator child** 按 hooks 验证，Lead 写 DISPOSITION 并决定 pass/repair/escalate。Validator 必须走 spawn + 固定 `validator` preset；这是 DSH 唯一能给 leaf 收窄能力面的通道。
2. **PEV 的目的是过程证据，不是业务投票。** 它验的是 Basis 完整性、情景逻辑、D-ID 追溯、数字一致性、candidate 的执行就绪；它不判断市场好不好。业务判断归 panel 与 human。
3. **当前 PEV 的 gate 是形状 gate。** 实验 A1：空 hooks、空 hook results、空 DISPOSITION、任意 `validation_verdict: pass` → `PASS pev`。实验 A3：第 4 次 iteration pass 仍被接受。Validator 身份只查 `validated_by` 非空（PEV-C），PEV-A 连这个都不查。
4. **fail 挡住 gate 是对的。** 缺的是唯一升级路径：`DISPOSITION` 写 `human_review_required`，`bsim block` 请求，human 记录 `block_disposition block|resume|supersede`。不要为了“可升级”让 fail 通过 gate。
5. **goal 属于 run，不属于 PEV 的每一次重试。** 实验 B1：首个 human turn 可以 `create_goal`，round driver 正常启动；B2：H0/H1/H2 的及时回答是 tool result，**不能**在 checkpoint 之后可靠创建 goal。所以：一个 run 一个 goal，HITL 是 in-turn 硬 gate，goal 不是 phase 调度器、不是 retry 权威。
6. **team 退出 PEV 主链路。** 实验 C1–C3：Lead 挂 4 个固定 `tool-subagent`（analyst/critic/panelist/validator）+ `tool-subagent-control`/`list-agents`，去掉 team；child header 是 `agentPreset: panelist`、窄工具面、panelist persona；Lead 仍有 `send_message`/`list_agents`/`interrupt_agent`。这比“teammate 继承 Lead”更接近原意图。
7. **改造分三张卡**：worker topology（固定角色 + 去 team）→ PEV evidence contract（hooks/coverage/identity/cap/disposition）→ run goal contract（跨轮 + HITL）。三张卡各自可验收，顺序见第 8 节。

## 1. 原意图合同

从 `openspec/specs/run-protocol`、`run-gates`、`candidate-plan`、`docs/design/20-roles`、`30-simulation-method`、`OPERATIONS`、G8 观察中抽取。只保留能落到证据的句子。

### 1.1 必须

| # | 必须 | 可执行证据 |
|---|---|---|
| M1 | Validator 是独立 child，不是 Lead、不是 Planner/Executor | child session header `agentPreset: validator`；VALIDATE 的 `validated_by` 能对到该 child |
| M2 | Validator 读 PLAN + Basis/scenarios/assessment，不读 EXECUTE 推理 | 任务书/PLAN 的 source set；VALIDATE 的 source set；session log 的 read 调用（能查则查） |
| M3 | PLAN 的 hook 是可观察的检查，不是空话 | 每个 hook 有 id、check、required evidence、pass condition；check 指向文件/命令/数值/引用 |
| M4 | VALIDATE 逐 hook 给 result + evidence | hook 行与 PLAN 一一对应；result 只能是 pass/fail；evidence 非空 |
| M5 | PASS 只在零 CRITICAL 且所有 hook pass 时给 | verdict 与 hook results、findings 一致 |
| M6 | 失败有界：initial + 最多 2 retries；超界不再 pass | 迭代数由 gate 检查；第 4 次 iteration 不能 pass |
| M7 | 超界是 human escalation，不是静默 fail | DISPOSITION + `bsim block` + `block_disposition`；run 不进入 H2/FINAL |
| M8 | 证据绑定当时的 Basis/PLAN digest | `source_iteration` + `source_basis_digest` / `plan_digest`；gate 已部分实现，保留 |
| M9 | PEV 结果进 brief/assessment 的可见层 | DISPOSITION 的 finding 进入 `assessment`/`PANEL`/`FINAL` 的对应块；不是只躺在 `pev/` |
| M10 | H1/H2 由人决定，PEV 不代替 | `review_route`/`candidate_disposition` 的 `owner` + 决策卡；gate 不把 PEV PASS 当人类采纳 |

### 1.2 不必

- Planner/Executor 必须是三个不同 agent。原意图要的是**独立验证**，不是独立计划/执行；Lead/analyst 可以 plan/execute。
- PEV 必须用 workflow。Validator 需要固定 preset；workflow 分支不能钉 preset，所以 workflow 不是 PEV 的正确载体。
- PEV 必须是 team。team 成员继承 Lead，不能收窄；PEV 只需要一个独立 validator child。
- PEV 必须由 goal 驱动每一次重试。goal 是 run 级续跑；重试是 Lead 的有界策略。

### 1.3 一句话

**PEV 是“由 Lead 持有、由独立 validator child 按可观察 hooks 验证、由 gate 证明覆盖与上限、由 human 处理超界”的过程证据循环。**

## 2. 现状：它实际是什么

### 2.1 拓扑

```text
Lead (root, lead preset)
├─ Planner: Lead 或 analyst teammate/subagent
├─ Executor: Lead 或 analyst teammate/subagent
├─ Validator: 设计上独立 subagent（agent_preset: validator）
└─ DISPOSITION: Lead
```

### 2.2 文件

```text
pev/a/iter-<n>/{PLAN,EXECUTE,VALIDATE,DISPOSITION}.md       # PEV-A
candidates/C<id>/pev/c/iter-<n>/{PLAN,EXECUTE,VALIDATE,DISPOSITION}.md  # PEV-C
```

PLAN 有 `## Hooks` 表；VALIDATE 有 `validation_verdict` + `## Hook results`；DISPOSITION 有 finding disposition。模板在 `scaffold/templates/run/pev/` 与 `candidates/PEV-C/`。

### 2.3 gate 实际检查

`checkPev` 检查：

- lane 目录、`iter-<n>` 文件名、四个文件存在；
- 最新 `iter-*` 的 `VALIDATE.md` 有 `validation_verdict`，且**必须是 pass**；
- v4+ 的 `source_iteration` / `source_basis_digest` / `plan_digest` 绑定；
- PEV-C 的 `validated_by` 非空；candidate lane 的 `PLAN.md` 在 source set 里；
- confirmed comparison set 的成员完整；decision_review at candidates 需要 lane。

`checkPev` **不检查**：

- PLAN 的 hooks 是否有行、是否唯一、是否可观察；
- VALIDATE 的 hook results 是否覆盖 PLAN hooks、是否有 evidence；
- verdict 是否与 hook results/findings 一致；
- `validated_by` 对应哪个 child、child 的 `agentPreset` 是什么；
- `DISPOSITION.md` 的内容、finding 是否被处置；
- 迭代数是否超过上限（实验 A3：iter-4 可 pass）；
- Validator 是否读了 EXECUTE（只能从 session log 查）。

### 2.4 已有证据

- A1：空 hooks/空 results/空 DISPOSITION/pass → `PASS pev`。
- A3：iter-4 pass → `PASS pev`。
- A4（源码）：`validated_by` 只是非空字符串；PEV-A 不要求。
- G8（2026-10-22）：三个官方 fail 轮次，Lead 用直接月表模拟反驳；官方 verdict 仍是 fail；当时 gate 还接受 fail（历史 bug），run 在人类接受前进了 `simulated`。这说明 PEV 的**判定、升级、人类裁决**没有形成闭环，不是“validator 偶尔严”。

## 3. 为什么不对

| 失效 | 机制 | 后果 |
|---|---|---|
| **形状代替证据** | gate 不解析 hooks/results/disposition | 空 PLAN 也能“验证通过”；PEV 变成仪式 |
| **验证者不可归因** | `validated_by` 自由文本；child header 不读 | Lead 可代写 VALIDATE；panel/PEV 的“独立”只剩 prose |
| **上限不可执行** | gate 取最新 iter，不数次数 | 第 4/5 次仍可 pass；skill 的“2 retries”不是合同 |
| **超界没有合法终态** | fail 只让 gate 红；skill 说升级 H1/H2，但 run 到不了 H1/H2 | Lead 要么卡住、要么绕过 gate、要么 `--owner operator` 推进；都不是产品意图 |
| **goal 没有合同** | `tool-goal` 挂了但没人说何时用；HITL 回答不能创建 goal | 要么不用 goal（run 停在 turn 边界），要么 run-level goal 的 round 可能越过 pending HITL |
| **team 角色是克隆** | teammate 继承 Lead preset/persona/tool face | analyst/critic 可 ask/present/delegate；PEV 的 Planner/Executor 也不受角色约束 |

## 4. 目标编排：一层一个原语

| 层 | 原语 | 职责 | 不做什么 |
|---|---|---|---|
| Run | **goal**（顶层 session） | 持久的 run 目标；跨轮续跑；HITL 是 in-turn gate；publish 后 complete；硬停 blocked | 不调度 phase、不做 PEV 重试、不判断质量 |
| Phase | **Lead**（root） | 读 `CURRENT.md`；派角色；写/派 PLAN；写 DISPOSITION；调 gate；在 H0/H1/H2 问人 | 不自证 VALIDATE、不替人决定 |
| Validation | **validator subagent**（固定 preset） | 读 PLAN + Basis/scenarios/assessment；逐 hook 验证；写 VALIDATE | 不读 EXECUTE 推理、不改 artifact、不问人 |
| Roles | **analyst / critic / panelist subagent**（固定 preset） | 分析、红队、专家 verdict | 不问人、不 present、不委派、不写最终 |
| Mechanical | **bsim gate / CLI** | hooks 覆盖、digest 绑定、上限、文件形状、状态推进 | 不判断业务、不写 artifact |
| Evidence | **DSH session log + child header** | child preset、tool face、tool calls、goal 事件 | 不进 run bundle、不伪造 |
| Human | **H0/H1/H2 + block_disposition** | 目标/路线/采纳；超界裁决 | 不被 gate PASS 代替 |

这张表是“系统性”回答：**workflow 不在 PEV 的关键路径上**；它只在“无 preset 的机械扇出”需要时出现（例如批量 source 检查），而 PEV 的机械检查更适合 gate/CLI，所以 PEV 不需要 workflow。**team 不在主链路**；它的持久任务板不是产品 surface，且不能收窄角色。**goal 在 run 层**，不在 PEV 每次重试层。

## 5. PEV 循环（目标形态）

### 5.1 PEV-A（H1 前）

1. Lead 确认 `scenarios/`、`assessment/` 已有当前 iteration 的证据；写 `pev/a/iter-1/PLAN.md`，或派 `analyst` Planner 写。
2. PLAN 的 `## Hooks` 每行：
   - `hook_id`（H-001…，唯一）；
   - `check`：可观察的检查（文件/行、命令、数值重算、引用集合）；
   - `required evidence`：证据路径或命令输出；
   - `pass condition`：可判定的条件。
3. Executor（Lead/analyst）写 `EXECUTE.md`，逐 hook 说明做了什么、产物在哪；不改 PLAN。
4. **Validator child**：Lead 调固定 `validator` 工具，任务书给 lane/iter、PLAN 路径、Basis/scenarios/assessment 路径；明确不读 `EXECUTE.md` 推理、不改 artifact。Child 写 `VALIDATE.md`：
   - `validation_verdict: pass|fail|human_review_required`；
   - `## Hook results` 每行对应一个 PLAN hook：`result: pass|fail` + evidence；
   - `## Findings`：finding_id/severity/basis_refs/required_action；
   - `## Uncovered`：无法检查的项 + 原因。
5. Lead 写 `DISPOSITION.md`：每个 finding 的 accept/reject/defer + reason + landing；`## Next` 说明 pass、repair 或 escalate。
6. Lead 跑 `bsim check <run> --gate pev`。
7. 若 pass：进 H1；若 fail 且 attempts < 3：repair（新 PLAN/EXECUTE/VALIDATE）；若 attempts = 3 且仍 fail：`DISPOSITION` 写 `human_review_required`，`bsim block`，human 记 `block_disposition`；不进入 H1/H2/FINAL。

### 5.2 PEV-C（H2 前）

同 PEV-A，但：

- lane 是每个 confirmed candidate 的 `candidates/C<id>/pev/c/iter-<n>`；
- PLAN/VALIDATE 绑定 `plan_digest` + `comparison_round`；
- 每个 confirmed member 都要 current-round pass，H2 才可记录；
- 一个 member 的 PLAN 改动使该 member 的 pass 失效，H1 需重新确认不变集合（现有协议保留）；
- 每个 candidate initial + 2 retries；超界 terminal-blocked，无 H2/FINAL。

### 5.3 上限与终态的精确说法

- **attempts** = 1 initial + 2 retries = 3 个 `iter-*`；第 4 个 iteration gate 必须 fail（不是“允许但警告”）。
- **fail 不等于 escalation 完成**：fail 只是 gate 红；escalation 是 `DISPOSITION` + `bsim block` + human `block_disposition`。
- **pass 不等于人类采纳**：pass 只让 run 能进 H1/H2；H2 仍是 human decision。
- **PEV-A 与 PEV-C 用同一个 attempts 数**；当前 skill 的“max 2 rounds”与 candidate 的“initial + 2 retries”统一为 3 attempts，并在 gate 里执行。

## 6. Goal 合同

### 6.1 何时创建

- 只在**首个 direct human turn**（新建 run 的第一次人类消息）创建；一次 run 一个 goal。
- 不在 H0/H1/H2 回答后创建（及时回答是 tool result，不是 direct human turn；实验 B2）。
- 不在 subagent 里创建（goal tools 的三道门；子代理不能操作 goal）。

### 6.2 objective 写什么

一句可判定的 run 终态，必须包含 HITL 合同：

> "完成 case <run_id> 的治理推演：Basis → scenarios → 独立 panel → PEV-A/C → H1/H2 人类决定 → FINAL + present + publish。H0/H1/H2 是硬 gate；pending 的 Ask 不是权限；不得在 pending 时推进 phase 或写 state.json；PEV 超界走 bsim block + human block_disposition；完成条件是 publish/close，不是写完文件。"

### 6.3 预算与终态

- `max_goal_rounds`：给 run 一个安全上限（例如 48–64），不是 phase 预算；PEV 的 3 attempts 与 goal rounds 分开计数。
- `complete`：`bsim publish` + `check --gate final` 之后；模型自报，但 gate 是证据。goal 的 `complete` 不代替 publish。
- `blocked`：硬停（例如 run 目录不可读、protected invariant 失效、human 明确要求停）或长时间等待 HITL；`blocked_reason` 写具体条件；human 回答后的 direct turn 可 `resume`（blocked 允许）。
- 不 `pause` goal 来表达 HITL：pause 是 human-owned，模型不能 resume paused；及时 Ask 的回答不是 direct human turn。

### 6.4 goal round 的纪律

Goal round 是普通 turn，工具面不变；Lead 必须：

- 先读 `CURRENT.md` / pending question / state；不凭上一轮叙事推进；
- 若 `ask_user_question` 返回 `pending: true`：不重问、不推进 phase、不写 `state.json`；可以做不依赖答案的准备工作；必要时 `update_goal blocked`（同一 pending 条件持续 ≥3 轮）。
- 若 human 已答：按答案记录 `bsim decide --owner human`，再推进；不得用 `--owner operator` 伪造 human。
- PEV 的 attempts 由 `pev/` 目录/gate 计数，不由 goal rounds 计数。

### 6.5 为什么不是 phase goal

如果每个 phase 一个 goal，需要在 H1/H2 回答后创建下一个；B2 证明这条路不可靠。如果 pause/resume，pause 是 human-owned，模型无法在及时回答后 resume。因此 **run 级 goal + in-turn HITL gate** 是唯一同时满足 DSH authority 和产品意图的形状。

## 7. 为什么不把 PEV 做成 workflow / team

### 7.1 workflow

- workflow 的 `agent()` 只认 `label/phase/schema/provider/model`；不能钉 `agentPreset`。
- 分支加入 run parent 的组合，会继承 Lead 的 persona/tool face；validator 会变成 Lead 克隆。
- 所以 workflow 不能承载“独立 validator”。
- 它可以做无 preset 的机械扇出（例如批量检查 source/hook），但 PEV 的机械检查更适合 `bsim` gate/CLI（已经有确定性、可测试、可审计）。
- 结论：PEV 主链路不用 workflow；如果未来 DSH 给 `agent()` 加 `agentPreset`，再评估。

### 7.2 team

- team 成员的 `agentPreset` 固定为 Lead 的组合；`spawn_teammate` 无 preset/persona/toolFilter；实测 child header `agentPreset: lead`、26 工具、Lead persona。
- 因此 team 不能承载“validator/analyst/critic 的窄角色”；它只能做“Lead 的协作者”。
- 目标组合（实验 C）：Lead 挂 4 个固定 subagent + control 行，去 team；child 面正确，Lead 仍可 steering。
- 结论：PEV 主链路不用 team；team 从 run 主链路退役（见 issue 2）。

### 7.3 一张图

```text
Run goal (DSH goal, first human turn)
  └─ Lead (root, lead preset)
       ├─ analyst/critic/panelist subagents (fixed preset)
       ├─ validator subagent (fixed preset)  ← PEV
       ├─ bsim gate/CLI (mechanical evidence)
       └─ H0/H1/H2 ask_user + block_disposition (human)
```

## 8. 改造地图（三张 issue）

| 顺序 | Issue | 解决的问题 | 主要 change |
|---|---|---|---|
| 1 | Worker topology：固定 subagent 角色，team 退役 | analyst/critic 继承 Lead persona/工具面；PEV 没有固定 validator 工具；team 是 invisible experimental 依赖 | `worker-topology`（Lead preset 4 固定工具 + control 行；bundle 去 team）→ `trace-child-evidence`（trace/gate 读 child header）→ `distribution-drop-agent-team`（spec/guide/README/dump/D100） |
| 2 | PEV evidence contract | 空 hooks/空 results/空 DISPOSITION/假 validator/第 4 次 pass；fail 无升级路径 | `pev-evidence-contract`（templates + skills + `pev` gate + `DISPOSITION`/block + tests） |
| 3 | Run goal contract | goal 无合同；HITL/跨轮关系不清 | `run-goal-contract`（Lead persona/skills + run-protocol/trace goal check + tests） |

**依赖**：Issue 2 的 validator child 需要 Issue 1 的固定 `validator` 工具（或临时的 `subagent` + `agent_preset: validator`）；Issue 2 先落地时可以在旧工具上工作，但最终验收用 Issue 1 的工具面。Issue 3 与 1/2 独立，可在 1 之后并行。

**为什么不是一张大卡**：三张卡各自有独立的 capability 边界（组合 / 验证合同 / 跨轮目标）和独立验收；塞成一张会超过 change shape 的 review 边界。三张卡的 `Change map` 见各卡。

## 9. 验收测试

### 9.1 确定性（gate）

| 测试 | 输入 | 期望 |
|---|---|---|
| 空 hooks | PLAN 无 hook 行，VALIDATE pass | `FAIL pev` |
| 空 hook results | PLAN 有 hook，VALIDATE 无 results | `FAIL pev` |
| hook 覆盖 | PLAN H-001/H-002，VALIDATE 只有 H-001 | `FAIL pev` |
| 假 validator | `validated_by: lead` 或 child header 不是 validator | `FAIL`/`WARN`（按 portability 决定） |
| 第 4 次 iteration | iter-1/2/3 fail，iter-4 pass | `FAIL pev`（attempt cap） |
| fail + disposition | iter-1 fail，DISPOSITION human_review | gate FAIL；`bsim block` 可用；`block_disposition` 后可进入 human 路径 |
| 干净 pass | 3 hooks，全部有 evidence，validator child | `PASS pev` |
| digest 绑定 | 旧 `source_basis_digest`/`plan_digest` | `FAIL pev`（保留现有） |

### 9.2 组合（真实 header）

- Lead header 有 `analyst`/`critic`/`panelist`/`validator` + `send_message`/`list_agents`/`interrupt_agent`，无 `spawn_teammate`/`team_task_*`。
- 每个 child header `agentPreset` 正确；panelist/validator 工具面是 preset 面。
- 一个 run 不装 team 仍能完成 quick_review 的 analyst/critic/panel 路径。

### 9.3 Goal（真实会话）

- 首个 human turn：`goal/change create`；`<goal_round>` 出现。
- H0/H1/H2：pending Ask 时 goal round 不推进、不写 state；human 回答后记录 `--owner human` 并推进。
- publish 后：`goal/change complete`；session resume 后 goal disarmed，human 说“继续”后 `resume`。
- 硬停：`update_goal blocked` + `bsim block` + `block_disposition`。

### 9.4 行为（controlled observation，不是 gate）

- Seeded defect（例如 cash 公式偏 10%）：validator child 应 fail，Lead repair；第二次 pass。
- Clean artifact：validator pass。
- Lenient/自写的 VALIDATE：gate/child evidence 能识别（至少 WARN/FAIL）。
- 这些是 issue 的验收观察，不是本轮已证事实。

## 10. 风险与未决

- **模型判断本身不可 gate**：validator 可能漏；gate 只能证明“覆盖 + 身份 + 上限 + verdict 一致”，不能证明“判断正确”。产品必须把这一点写进 brief 的可靠性层，不把 PEV PASS 当业务正确。
- **session log 不可移植**：child header 证据是本地 gate/probe；run bundle 只能存 derived summary（如 `logs/session-summary.json`）。gate 在无 log 时应 WARN 或要求 receipt，不能伪造。
- **goal round 可能空转**：pending HITL 时 goal round 会继续；需要 Lead 合同 + `bsim` 硬 gate + `blocked` 门槛。若真实 probe 显示空转成本高，可能要把 goal 限定在不含 HITL 的 phase；这是 issue 3 的验收决策点。
- **attempts 的语义**：PEV-A skill 现在写“max 2 rounds”，candidate 写“initial + 2 retries”；本设计统一为 3 attempts。若 owner 要 2 attempts，改一个数即可，但 gate 必须执行。
- **team 退役的对外影响**：pack 不再依赖两个 experimental 包，D100 的 one-of-two 消失；这是发布面的简化，但需要 distribution/README/guide 同步。

## 11. 不要做

- 不要为了“可升级”让 `validation_verdict: fail` 通过 `pev` gate。
- 不要把 PEV 做成 workflow 脚本；validator 需要固定 preset。
- 不要把 goal 当调度器/重试计数器；它只管 run 的跨轮目标。
- 不要保留 team 成员的“角色表”而不修 composition；那会继续是“无执行者的声明”。
- 不要用 `--owner operator` 把 H1/H2 伪装成 human；headless operator 是单独路径。
- 不要在 gate 里读 `EXECUTE.md` 推理来“判断质量”；validator 的独立性是上下文约束，gate 只查证据覆盖。
