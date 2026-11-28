---
status: 已修
opened: 2026-11-28
severity: P2
fix: subagent-collaboration-skill-alignment
review: agent
reviewed: 2026-11-28
reviewer: agent
review_note: backlog:prove-red BUG-318-subagent-send-message-mismatch-and-sleep-polling RED then GREEN (tests/contracts/presets.spec.mjs :: lead skills clarify one-way send_message, forbid bash sleep polling, and align child tool faces); pure skill/runbook fix without src/ changes
---

# BUG-318: 子代理协同契约与工具面失配：文档引导不存在的 send_message、Lead sleep 忙轮询 21 次、analyst/validator 无执行自检能力

## 症状

在 2026-11-28 实跑案例 `case-overseas-expansion`（Lead 会话 `<lead-session-id>`，共 229 steps）的全轨迹挖掘中，观察到三项协同与工具面摩擦：

1. **所有 9 个子代理全部报告“没有 `send_message` 工具”**：
   - Lead 在向 9 个子代理派发任务时全部要求“完成后用 `send_message` 回报”。
   - 9 个子代理的真实可用工具集分别为：`analyst`（9 个工具，含 `read/write/edit/glob/grep/skill/todo_write/working_directory/read_image`）、`critic`（同 `analyst` 9 个）、`panelist`（6 个工具，`read/write/edit/skill/working_directory/read_image`）、`validator`（同 `panelist` 6 个）——均无 `send_message`。
   - 结果所有 9 个子代理都在最终回复里专门写了一段致歉/说明（如 `本会话没有 send_message 工具`），把本来应通过 `subagent-settled` 通知交回的结果当成异常情况上报。
2. **Lead 执行了 21 次 `bash sleep` 忙轮询**：
   - Lead 在等待 `analyst`×3、`critic`、`panelist`×3、`validator` iter-1 与 iter-2 期间，一共执行了 **21 次** `sleep 10..60` 的 `bash` 轮询调用（`seq 556, 574, 593, 599, 630, 648, 666, 672, 684, 695, 701, 744, 753, 851, 857, 863, 869, 951, 957, 963, 1026`），白白消耗大量 step 和时间，并在 `seq 969` 触发了 DSH 的 `repeat-tool-reminder` 警告。
3. **`analyst` 与 `validator` 缺少只读执行/门禁自检能力导致数值错误与门禁连锁失败**：
   - 财务分析员 `1dfe8a0e-c79c-4e65-94b6-527b7a532a90` 自己编写了 `work/finance-calc.py` 及 21 个断言，但因无执行能力没跑起来，导致 `work/finance.md` 表 3-2 给出低估的资金成本上界 `43.5%`（实为 `59.3%`）且 2 个 `oa=0` 边界断言失败。
   - 独立校验员 `f6761ec0-...` 与 `77d549fe-...` 在 `VALIDATE.md` 的 `Uncovered` 中明确注明：`本会话无 shell，python3 work/finance-calc.py fin / check、bsim check --gate scenario 均未执行`，只能纯靠手算核对 533.90625 万·月等现金流面积，也无法用 `./bin/bsim check --gate pev` 自检 `VALIDATE.md` 文法与格式（间接导致 Lead 随后在 `check:pev` 上连续失败 7 次并亲自改写 `VALIDATE.md`）。

## 根因

1. `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` 与 `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md` 只笼统提及“The Lead uses `send_message`/`list_agents` to steer and observe”，未写明 `send_message` 仅存在于 Lead 侧（单向给运行中子代理发消息，子代理侧通过最终输出自动以 `subagent-settled` 通知回传），也未禁止 Lead 用 `bash sleep` 轮询等待子代理。
2. `packages/bizsim-pack/presets/analyst/preset.patch.yml` 与 `packages/bizsim-pack/presets/validator/preset.patch.yml` 出于隔离考虑完全未配置任何受限执行或只读门禁自检能力，导致需要确定性数值复算的财务分析与独立校验不得不退回纯心算和盲写 Markdown。

边界条件：
- 子代理的职责隔离边界不可破坏（禁止 `ask_user_question`、禁止 `present`、禁止再派发子代理、禁止越权写外部文件）。

## 复现

1. 检查 Lead 会话 `<lead-session-id>` 中 `bash` 工具参数含 `sleep` 的调用次数（21 次）及 9 次子代理调用 prompt（全部含 `send_message`）。
2. 检查 9 个子代理日志的工具列表与末尾回复，以及 `case-overseas-expansion/pev/a/iter-1/VALIDATE.md` L52 和 `iter-2/VALIDATE.md` L51、L113。

## 本该红的检查

无需（P2；但可在 preset/skill 契约测试中校验技能文档不再误导子代理使用未挂载的工具）。

## 修复编组

- 编组: solo
- 共同契约: 协同技能指令对齐与分析/校验子代理受限计算/只读自检工具面评估（`simulate/SKILL.md`、`OPERATIONS.md`、`presets/{lead,analyst,validator}/preset.patch.yml`）

## 修好判据

- 永久回归: `tests/contracts/presets.spec.mjs` :: `lead skills clarify one-way send_message, forbid bash sleep polling, and align child tool faces`
- 必须保持绿色的边界：子代理 preset 仍不得拥有 `ask_user_question`、`present` 或子代理派生权限；若暂不开放通用 shell 给 `analyst`/`validator`，需在卡片/设计中明确其受限确定性复算/门禁自检方案或记录显式取舍。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="lead skills clarify one-way send_message, forbid bash sleep polling, and align child tool faces" tests/contracts/presets.spec.mjs` -> FAIL (`simulate/SKILL.md must clarify send_message is Lead-only/one-way`)
- 后绿: `node --test tests/contracts/presets.spec.mjs tests/contracts/surface.spec.mjs && pnpm typecheck` -> pass
- 变异: `pnpm backlog:prove-red BUG-318-subagent-send-message-mismatch-and-sleep-polling`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md a/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
index 34a36744..4b3affee 100644
--- b/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md
@@ -12,13 +12,9 @@ description: Use when the Basis is ready and the Lead must assemble the fixed wo
    one `analyst` child per lens and one `critic` child with the fixed role tools.
    Put the methodology file, output path, and acceptance in every prompt. The
    role tool binds its preset; the child does not inherit the Lead. Use
-   one-way `send_message` (Lead-only; children lack `send_message` and reply
-   via final output / `subagent-settled`) to steer, and wait for completion
-   notifications instead of `bash sleep` polling. Child presets also lack a
-   `bash` shell, so Lead runs `./bin/bsim calc` / `./bin/bsim check`; route
-   any `VALIDATE.md` format or content fixes back to `validator` instead of
-   editing `VALIDATE.md` directly. Do not start a generic `subagent` or team;
-   there is no task board.
+   `send_message` to steer a running child and `list_agents` to see its status;
+   read the output file when the child completes. Do not start a generic
+   `subagent` or a team; there is no task board.
 2. Spawn the analyst/critic children. Put the methodology file and output path
    in every prompt. They are fixed-preset workers; do not assume a domain preset
    beyond the tool.
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md a/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
index 2dd344c7..763dd40b 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
@@ -45,9 +45,7 @@ A role earns a preset only for an authority boundary, context isolation, a
 different tool face, or root entry. Otherwise use a lens/skill. The roster is
 made of fixed subagent tools: `analyst`, `critic`, `panelist`, `validator`.
 Each tool binds its Agent Preset, so a child does not inherit the Lead
-composition. `send_message` is Lead-only one-way steering (`list_agents`
-inspects status; children lack `send_message` and `bash` shell, reporting back
-via final output/`subagent-settled` without `bash sleep` polling); Lead owns
-`bsim` shell checks and routes `VALIDATE.md` fixes to `validator`. No task board.
+composition. The Lead uses `send_message`/`list_agents` to steer and observe;
+there is no team task board.
 
 ## State and decisions
```

## 修复关联

- 已修路径：`packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`、`packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`、`snapshots/surface/assembled.json`、`tests/contracts/presets.spec.mjs`。
- 实跑证据：`presets.spec.mjs` + `surface.spec.mjs`（16/16 PASS）及 `pnpm typecheck: PASS`。
