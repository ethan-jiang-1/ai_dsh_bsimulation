---
status: 调查中
opened: 2026-12-16
severity: P1
fix: none
family: none
---

# BUG-806: 0.3.0 goal 权限只认 direct human turn：问询卡回答后的回合 create_goal 被拒不重试，run 缺 goal → trace 门禁/发布被堵

## 症状

在一个标准 intake 流程里（用户发想法 → Lead 用 `ask_user_question` 问 3 个问题 → 用户在卡片里回答），
Lead 在**回答批次触发的回合**里调用 `create_goal`，被宿主拒绝：

```text
$ session-6240a874-…  tool/call seq 60 create_goal {objective: "评估商业想法「面向杭州夜市摊主的移动咖啡车」…H0/H1/H2…publish…"}
$ tool/result seq 61  isError=true
  Error: this goal operation requires a direct human turn on a top-level agent
```

此后模型没有在同回合重试（seq 62 直接进入 H0 `ask_user_question`），继续走 intake。

为什么这会让 run 坏掉：`CHARTER`/`AGENTS.md` 与 `run/gates` 的 trace 门禁要求
“A run has one goal created at the first human turn”，`openSpec`/trace 的 `checkRunGoal` 在
`closed`（或 blocked/superseded）时要求 `summary.goal` 存在且 phase=complete/blocked。
一旦本 run 全程没有任何 `direct human turn`，`bsim advance --to closed` 的 trace 门禁就会失败 →
**该案无法发布**。而标准 UI 流程的“人类输入”全部是问询卡回复：
H0/H1/H2 每个检查点都是 `ask_user_question`，回复来源是 `user-question-reply`，不是 `user`。

## 根因

0.3.0 的 goal 权限（`vendor/dsh/packages/goal/tool-goal/src/authority.ts`）：

```ts
function hasDirectHumanInput(ctx, execution) {
  if (… || execution.agent.session.header.origin === 'subagent') return false
  return execution.turn.directHuman
}
export function requireDirectHuman(ctx, execution) {
  if (hasDirectHumanInput(ctx, execution)) return
  reject('this goal operation requires a direct human turn on a top-level agent')
}
```

`turn.directHuman` 只在当前回合的用户消息 `source.kind === 'user'` 时为真；
问询卡回答走 `steer(message)`，`source.kind === 'user-question-reply'`（见
`user-questions/src/index.ts::answer` 的 `createUserMessage`）→ `directHuman=false` → 拒绝。

pack 侧依赖这个权限：Lead persona 要求“进入实质分析或立项时调用 `create_goal`”，
而 persona 的 intake 顺序是**先问后立项**（H0 卡前先交底、问清 3 个问题）。模型照做了：
第一回合（用户想法，direct human）只读 skill + 提问；真正“进入实质分析”时已经是问询回复回合，
权限窗口已关闭。0.2.2 没有这条 `directHuman` 约束，因此这是升级引入的流程回归。

边界（必须不受影响）：`update_goal`（round 内）与 `get_goal` 不应被误伤；
子代理永远不能建 goal；用户直接在输入框发消息后 `create_goal` 仍可成功；
问询卡回复本身仍应能完成 checkpoints（H0/H1/H2）。

## 复现

1. 起 dev GUI；新建 Lead 会话（工作区任意），输入一句商业想法并发送（direct human turn）。
2. Lead 依次读取 skill、`ask_user_question` 问 3 个问题；用页面卡片回答并提交（触发 steered 回复回合）。
3. 观察会话日志：Lead 的 `create_goal` 在回答后回合返回
   `Error: this goal operation requires a direct human turn on a top-level agent`。
   （实测 `session-6240a874-4d88-4425-a845-469c0fa7ff5b`，seq 60/61。）
4. 让流程走到 closed（或直接检查 trace 门禁）：`bsim check <run> --gate trace` 报
   `no run goal recorded in the Lead log` → `advance --to closed` 失败。
   实测（`case-coffee-cart` 走到 basis、无 goal/change 事件；把同一 run 的 phase 置 closed 后）：

   ```text
   $ bsim check runtime/e2e/goal-ws/runs/case-nogoal --gate trace
   FAIL trace
     - no run goal recorded in the Lead log
     - full run missing analyst child …
   ```

   即 intake 流程产出的真实 run 在收口时会被 trace 门禁拦下。

## 本该红的检查

- `tests/contracts/agent-preset-default.spec.ts` / goal 相关测试只验证 goal 工具在 direct turn 下的行为，
  没有“pack intake 的问询卡回复回合能否建 goal”的端到端用例；
- 升级验收没有跑“问 3 个问题 → 卡片回答 → Lead 建 goal”的真实流程；
- persona 顺序（先问后建 goal）与 0.3.0 权限模型（只在第一回合可建）没有契约测试把它们钉在一起。

## 修复编组

- 编组: cluster
- 共同契约: 产品 intake 的“人类输入”包括问询卡回复；Lead 的建 goal 时机必须与 0.3.0 goal 权限一致（首回合建 goal，或宿主承认 question-reply 为 human authority），且 trace 门禁不得因顺序差异而堵死发布。
- 同组: BUG-793（继续案件的入口）、BUG-795（升级恢复）
- 不并组: BUG-799/802/804（owner 生命周期）、BUG-800/801（写围栏）

## 修好判据

- 永久回归: `tests/contracts/agent-preset-default.spec.ts` :: a Lead goal created after answering the intake question card is accepted by the goal authority and satisfies the trace gate
- 必须保持绿色：子代理拒绝、直接人类消息建 goal、question-reply 仍能完成 checkpoints、trace 门禁的 goal 要求。

## 红绿证据

（待修复；卡为 `调查中`，只记录已观察事实。）

## 修复关联

`packages/bizsim-pack/presets/lead/preset.patch.yml`（persona 的建 goal 时机）·
`packages/bizsim-pack/presets/lead/skills/start/SKILL.md` ·
`packages/bizsim-pack/src/lib/gates/trace.ts`（`checkRunGoal`）·
`vendor/dsh/packages/goal/tool-goal/src/authority.ts`（`requireDirectHuman`）·
`vendor/dsh/packages/interaction/user-questions/src/index.ts`（`user-question-reply` source）·
`tests/contracts/agent-preset-default.spec.ts`。
