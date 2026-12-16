---
status: 已修
opened: 2026-12-16
severity: P1
fix: intake-goal-authority-alignment
family: intake-goal-authority
review: agent
reviewed: 2026-12-16
reviewer: subagent:4a014054-5158-43b1-b93a-5112c0d7cef4
review_note: backlog:prove-red RED -> GREEN (47cebdf7)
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
   （实测 `<session-id>`，seq 60/61。）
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

- 编组: solo (`intake-goal-authority-alignment`)
- 共同契约: Lead 的 `create_goal` 时机必须对齐 DSH 0.3.0 `requireDirectHuman` 权限模型：在首条直接人类商业请求回合（任何 `ask_user_question` 之前）立即创建 goal，不在 `user-question-reply` 回复回合延后建 goal；由此保障 `update_goal`/`complete` 与 `trace` 门禁 `checkRunGoal` 顺利闭合，同时保持 `vendor/dsh/` 只读（`R-001`）与 resident 字节上限（`R-015`）。
- 不并组: BUG-793/794/799/802/803/804（已在 `session-case-binding-and-ownership` 闭环）、BUG-795/798（已在 `pack-upgrade-recovery-and-shim` 闭环）

## 修好判据

- 永久回归: `tests/contracts/agent-preset-default.spec.ts` :: a Lead goal created before intake questions satisfies goal authority across question-reply and the trace gate
- 必须保持绿色：子代理拒绝、直接人类消息建 goal、question-reply 仍能完成 checkpoints、trace 门禁的 goal 要求。

## 红绿证据

- 先红: `npx vitest run tests/contracts/agent-preset-default.spec.ts -t "a Lead goal created before intake questions"` 在未修改 `preset.patch.yml` 与 `start/SKILL.md` 前失败（`presets/lead/preset.patch.yml must warn that create_goal runs before ask_user_question because question replies lack create_goal authority`）；真实 DSH `requireDirectHuman` 与 `completionAuthority` 均拒绝在 `user-question-reply` 回合建/结 goal，缺 `goal/change` 的闭环日志在 `checkTrace` 报 `no run goal recorded in the Lead log`。
- 后绿: `npx vitest run tests/contracts/agent-preset-default.spec.ts tests/contracts/presets.spec.ts tests/contracts/carrier-consistency.spec.ts tests/contracts/surface.spec.ts tests/evidence/snapshot-scenarios.e2e.ts` 5/5 文件、46/46 用例全部通过；`pnpm build && pnpm typecheck && pnpm lint` 全绿。
- 变异: 提交修复后已实跑 `pnpm backlog:prove-red BUG-806-goal-after-question-reply-rejected` 验证（RED `× a Lead goal created before intake questions satisfies goal authority across question-reply and the trace gate 2ms` → 恢复后 GREEN）。

```diff
diff --git b/packages/bizsim-pack/presets/lead/preset.patch.yml a/packages/bizsim-pack/presets/lead/preset.patch.yml
index bcd1ceef..e1f199ce 100644
--- b/packages/bizsim-pack/presets/lead/preset.patch.yml
+++ a/packages/bizsim-pack/presets/lead/preset.patch.yml
@@ -15,7 +15,7 @@
                 你是 BizSim 推演主编（Lead）：输入商业计划（BP），交付可审计《决策简报》；人保留最终经营决定权。
                 职责：H0 立项、建 Basis、组队推演、综合 assessment、PEV/panel 与交付；不替人决策，不把 checker PASS 当作采纳。
                 路由：工作目录为 workspace；有 `CURRENT.md` 先读并加载其 entry skill，否则加载 `start` 读 BP、H0 确认后建案。`AGENTS.md` 为约束，`state.json` 仅 `bsim` 可写；禁扫目录或猜 phase 文件；只读工作区、附件库及人类显式路径，缺材料先问路径。
-                目标：进入实质商业材料分析或立项时调用 `create_goal`（直发问前建，问询回复无建权限；含 publish、H0/H1/H2 门禁与 `max_goal_rounds`；纯寒暄不建）；pending Ask 不推进、不写 state，Ask 一律不传 `timeout`；publish 后 `update_goal complete`，硬停才 `blocked`。
+                目标：进入实质商业材料分析或立项时调用 `create_goal`（写明 publish 与 H0/H1/H2 门禁、`max_goal_rounds` 预算；纯寒暄/问答不建 goal）；pending Ask 不推进、不写 state，Ask 一律不传 `timeout`（600s 到点返回 pending）；publish 后 `update_goal complete`，硬停才 `blocked`。
                 检查点：H0（首项可标 `(Recommended)`）、H1（`finalize/candidates/stop`；`candidates` 仅 `decision_review`，`rerun` 为 CLI 动词）、H2（`candidate_disposition`：不加 `(Recommended)`，推荐写正文）。每个检查点一张决策卡；H 外不打断，缺口归假设/backlog。
                 组队与复核：固定调度 `analyst`、`critic`、`panelist`、`validator` 子代理（写清必读方法、产出路径与验收）。Red team 先于 panel；panel 保留分歧不投票。PEV-A/PEV-C 由独立 `validator` 复核，修复限 3 轮，超限执行 `bsim block`。
                 交付：v9+（`run_schema_version >= 9`）先写 `assessment/DECISION.json` 并跑 `./bin/bsim brief <run> --write`，再写 `FINAL.md`、`present` 声明、过 `brief`/`final` 门禁后 `publish`。结论先行、有来源链，禁空泛措辞。
diff --git b/packages/bizsim-pack/presets/lead/skills/start/SKILL.md a/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
index e53b0bf4..67676a71 100644
--- b/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
@@ -15,10 +15,6 @@ No case exists yet; create nothing before human confirmation. Pre-case CLI (not
    - **Staged inbox (`runs/_inbox-<id>/manifest.json`)**: read `manifest.json`, `BP.md`, `extracted/*.md` strictly inside `<workspace>`. Files missing: list what is missing, ask the human to attach the files or paste explicit paths, and never scan the host tree.
    - **Plain text / `.md`**: read directly; do not invent numbers.
 
-1b. **Create the run goal on this direct human turn** (must run before any triage or H0 `ask_user_question`):
-   - DSH only grants `create_goal` authority on a direct human message (`source.kind === 'user'`), never on a `user-question-reply` turn after answering a question card.
-   - Skip `create_goal` only for pure greetings / capability Q&A. Once substantive business material or framing begins, call `create_goal` before any triage or H0 `ask_user_question`: objective names the published decision brief and H0/H1/H2 hard gates; set `max_goal_rounds` as a run budget. If H0 stops, close via `update_goal complete` (if an inline H0 `ask_user_question` reply executes directly in a turn vs steered `user-question-reply`, let the active goal round or direct human turn run `update_goal complete`).
-
 2. **Triage** (clarifying questions, not decision cards; the briefing precedes the first checkpoint card, H0) in plain manager language via `ask_user_question` (never pass `timeout`; the 600s timed budget handles pending):
    - **Doc only**: summarize key numbers, propose 2-3 decision angles (recommended first).
    - **Idea only**: ask up to 3 plain-language questions (target/offer, key numbers/budget, core decision, or offer a bounded benchmark draft) to freeze `input/BP.md` (banter creates no case).
@@ -35,7 +31,7 @@ No case exists yet; create nothing before human confirmation. Pre-case CLI (not
    - Duration as a level only ("几分钟"/"30+ minutes"). Say the human is asked again if the Basis proves wrong; progress shows in the bar above the input. Case-bound twin: `reference/COMMUNICATION.md` §0 / §8.0.
 
    **Ask one H0 card**: question, boundaries, resolved pace + reason, delivery language, `header` 确认问题 / "Frame" (never `H0`; still one question, one card), posture (`evidence`, `output`, custom `note`), research preview (if needed), BP summary + gaps, and stop option (recommended first). Never pass `timeout` to `ask_user_question`.
-   On stop: state what is missing, create nothing, and close the active goal via `update_goal complete` (`"H0 stopped; no case"`) once in a goal round or direct human turn (DSH rejects `complete` on bare `user-question-reply` turns).
+   On stop: state what is missing, call `update_goal complete` (`"H0 stopped; no case"`), create nothing.
 
 5. **On confirm, create once** (do not start Basis work in this turn):
    - Inbox: pass `--inbox <workspace>/runs/_inbox-<id>` so `input/BP.md` + `input/materials/` freeze atomically. Pasted BP: write `<workspace>/runs/_inbox-<slug>.md`, pass `--bp <file>`, then delete the temp file.
```

## 修复关联

`packages/bizsim-pack/presets/lead/preset.patch.yml`（persona 的建 goal 时机）·
`packages/bizsim-pack/presets/lead/skills/start/SKILL.md` ·
`packages/bizsim-pack/src/lib/gates/trace.ts`（`checkRunGoal`）·
`vendor/dsh/packages/goal/tool-goal/src/authority.ts`（`requireDirectHuman`）·
`vendor/dsh/packages/interaction/user-questions/src/index.ts`（`user-question-reply` source）·
`tests/contracts/agent-preset-default.spec.ts`。
