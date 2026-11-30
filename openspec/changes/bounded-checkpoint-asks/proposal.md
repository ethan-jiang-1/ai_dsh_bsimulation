# Proposal: bounded-checkpoint-asks

## Why

2026-11-30 的真实评估里，用户在挂起提问（`which_material`，`timeout: -1`）期间把 30KB BP 拖进输入框提交——宿主把回答与普通消息分成两条路：composer 无 pending-ask 绑定（`submission-policy` 不看 `pendingInteraction`；`answer_to_pending_question` 只在 `answer` Remote 铸造且拒绝 open 调用），消息只能 splice 进 `next-step`；而 `-1` 把提问变成无限阻塞，步界永不到来，13 分钟零进度。preset 已配 `mode: timed`+`timeout: 600`，但 timed schema 允许每次调用覆盖，模型两次都传了 `-1`（schema 文案甚至引导它）；无任何 preset 旋钮可禁（Config 只有 mode/timeout，Loader 不能改工具 schema，PreToolDecision 不能改参但**可以 deny**）。源卡：`_backlog/bugs/BUG-325-pending-ask-strands-user-message.md`。

## 可观察断言

- 入口: 真实 DSH AgentLoop + pack host half（`tests/lib/host/dsh-agent-loop-host.spec.mjs` 既有 L93 deny 先例）。
- 看到: 带 `timeout: -1` 的 `ask_user_question` 在执行前被拒（工具未执行），模型收到指明补救的 deny 结果，回合在下一步收尾，宿主 trace 记 `ask.unbounded.deny`；预设行保持 timed+600，persona 与 H0 技能禁止传 `timeout`。
- 反例: 反向补丁把 deny 回退 → AgentLoop 用例红（`-1` 被执行、无 deny 结果/trace）；删 persona/技能规则 → presets 契约用例红。

## What Changes

- `packages/bizsim-pack/src/hitl/egress.mjs`：新增 `askTimeoutDecision(toolName, args)`——`ask_user_question` × `timeout === -1` → `{kind:'deny', reason:…指明"不传 timeout，预设 600s 到点返回 pending"}`；run 无关（事故的 Ask 在 H0）。
- `packages/bizsim-pack/src/index.js`：`tools/pre-execute` 在 run 门槛**之前**接 deny，`bizsim:hitl` 记 `ask.unbounded.deny`。
- `packages/bizsim-pack/presets/lead/preset.patch.yml`：运行目标行加"Ask 一律不传 `timeout`（预设的 600s 定时到点返回 pending）"。
- `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`：H0 卡步骤加一句"Never pass `timeout`…"。
- 测试：`tests/lib/host/dsh-agent-loop-host.spec.mjs` 新增 deny 用例（AgentLoop 全红面）；`tests/contracts/presets.spec.mjs` 锁 preset 行与提示规则。
- deltas：`agent/orchestration` ADDED（bounded asks）。
- 明确不做：composer 绑定 pending-ask、提问卡收附件、`-1` 的 schema 级钳制 = 宿主缺口 → `_backlog/issues/` vendor-gap 卡。

## Capabilities

### New Capabilities
- none
### Modified Capabilities
- `agent/orchestration`: 检查点 Ask 有界——提示禁止 per-call timeout，host 半拒绝 `-1`。

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/contracts/presets.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: 卡片回答路径、steering、定时 pending、附件持久全部不变；其他工具不受影响（谓词只认 ask_user_question×-1）。
- Acceptance: AgentLoop 用例红（deny 回退时）→绿；`pnpm backlog:prove-red BUG-325-…` 红→绿；`pnpm test:spec` 绿。

## Decomposition

- source_issue: `BUG-325-pending-ask-strands-user-message`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract — checkpoint asks stay bounded so the turn keeps a step boundary; the deny, the prompt rule, and the preset lock are that rule's three halves
- not_split_because: deny 兜底与提示规则互为红面（无提示则模型继续试，无兜底则提示无牙）；preset 锁防止配置漂移
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.mjs`
- seam: protocol
- bounded question: 检查点 Ask 的有界性由谁强制——preset 提示、preset 配置、还是 host hook？三者：提示为主、deny 为兜底、契约用例为锁。
- adjacent contracts: egress deny 先例（restricted web/shell）；`Lead maintains one durable run goal that yields at human checkpoints`（pending 不推进——本修复让 pending 有界）；ask 定时语义（600s pending 不变）。
- evidence seam: `tests/lib/host/dsh-agent-loop-host.spec.mjs`
- not in scope: composer 绑定、附件入卡、schema 钳制（vendor）；BUG-326/328 的面。
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.mjs`
- discovery entry: BUG-325 卡 → fix change；挂起提问期间的 composer 输入
- earliest capture layer: `pnpm test:spec` 的 dsh-agent-loop-host（真实 AgentLoop in-process + pack host half）
