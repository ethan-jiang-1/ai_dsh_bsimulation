---
status: 已修
opened: 2026-11-30
severity: P1
fix: bounded-checkpoint-asks
review: agent
reviewed: 2026-11-30
reviewer: subagent:d1886c48-4008-4ca9-afde-af8c81cf136a
review_note: backlog:prove-red: RED (not ok 1 - the Lead ask tool stays on a finite timed budget and the prompts never pass a per-call timeout) then GREEN (same case passes). APPROVE by subagent:d1886c48; 4 nits — formatting restored (806ed86a), 4.2 wording softened, in-card regression-switch annotation added, issue-card headings deduped; the reviewer empirically verified the deny-half red in a vendor-materialized worktree.
---

# BUG-325: a pending blocking ask strands the user's next message and attachment

## 症状

### 现场

一场真实的评估跑在 dev GUI（`http://127.0.0.1:3132`，profile `bizsim`，会话
`session-196d17c9-…`，workspace
`~/Documents/deepseek-harness/default-bsim-workspace`）。用户把一份 BP 的
`INPUTS.md`（595 B，只是一张 `SRC-001` 来源清单）连同"来评估一下这个"发进来。接下来 13 分钟：

| 时刻 | 发生了什么 |
|---|---|
| 19:47:56 | 会话开始（turn 1）；附件 `INPUTS.md` 595 B |
| 19:48:47 | Lead 建 goal，问 #1 `bp_source`（贴正文 / 告诉我路径 / 公开资料 / 先停），`timeout: -1` |
| 19:49:00 | 用户点"我告诉你文件在哪，你去读"；回答只有 `{"selected":["我告诉你文件在哪，你去读"]}`，没有路径 |
| 19:49:03–19:49:57 | Lead 自己 `find ~` 54 秒，在 `~/ai_tool_bsimulation/` 找到 BP 并读入 |
| 19:51:09 | Lead 输出约 2000 字的 H0 长卡，然后问 #2 `h0_confirm` |
| 19:51:28 | 用户自定义回答："刚给你了新的让你做评估的内容，在下一个对话里" |
| 19:51:36 | Lead 问 #3 `which_material`："你说的『新的内容』是指哪一份？"，`timeout: -1` |
| 19:51:40 | **用户把 30 KB 的 BP 文件拖进输入框，写"你来看看这个吧"** —— 这正是 #3 的答案 |
| 19:59:08 | 用户："哎哟，完全看不到你在推进啊" |
| 19:59:28 | 用户："在忙什么呢" |
| 19:59:31 之后 | 没有任何事件；20:04、20:10 再看仍是最后一条 |

**用户屏幕上**：提问卡停在"等待回答"；输入框里那条带附件的消息显示为已发出；页面底部是
`深度求索中，用时 14分3秒`，以及"进行中的目标"。工作区始终是空的——`runs/` 里只有
`_run-settings.json`，没有 `case-*`，没有 Basis，没有简报。

**会话日志**（`runtime/harness-home/sessions/--Users-bowhead-Documents-deepseek-harness-default-bsim-workspace--/session-196d17c9-…/session.v4.jsonl.zstd`）里，
19:51:40 那条带 BP 的消息不是回答，是 steering：

```text
seq 158 19:51:36 tool/call ask_user_question (which_material, timeout -1)   ← 此后没有 tool/result
seq 159 19:51:40 agent/inbox/spliced target=next-turn  start=0 removedCount=1 inserted=[] outcome=canceled
seq 160 19:51:40 agent/inbox/spliced target=next-step  start=0 inserted=[FILE 南京海泰….md, "你来看看这个吧"]
seq 161 19:59:08 agent/inbox/spliced target=next-turn  inserted=["哎哟，完全看不到你在推进啊"]
seq 162/165      agent/inbox/spliced target=next-turn  removedCount=1 outcome=canceled
seq 163 19:59:10 agent/inbox/spliced target=next-step  start=1 inserted=["哎哟，完全看不到你在推进啊"]
seq 164 19:59:28 agent/inbox/spliced target=next-turn  inserted=["在忙什么呢"]
seq 166 19:59:31 agent/inbox/spliced target=next-step  start=2 inserted=["在忙什么呢"]
```

`#3` 的 `tool/call`（seq 158，19:51:36）之后再没有 `tool/result`；`next-step` 里的消息要等下一步才会被消费，
而下一步永远不会到来。解码复看：`zstd -dc <上面那个文件> | tail -20`。

### 契约 vs 实际

期望：用户在输入框里给出的、恰好回答了当前提问的内容（"是指哪一份？"→ 附上那一份），必须送达提问；
或者界面必须明确说"正在等你回答，这条消息会排队"，并把它留在可见的位置。

实际：宿主把提问回答和普通消息分成两条路 ——
`vendor/dsh/packages/interaction/tool-ask-user/README.md` 写明 "Legacy and `timeout: -1` calls wait
for an answer or cancellation"，"UI activity before submission is not model context"，而迟到的回答
必须带着 `kind: "answer_to_pending_question"` 才成为上下文。输入框这条路上没有任何东西把
"用户刚刚在输入框里回答了一个挂起的提问"翻译成回答，于是消息进了 steering 队列；
Lead 这一侧又按自身规则 `pending Ask 不推进、不写 state`（`packages/bizsim-pack/presets/lead/preset.patch.yml`），
两边一起把会话钉死在原地，而界面唯一的信号是"深度求索中"。

## 根因

已定性（差分定位 2026-11-30：三个候选**全部属实**，角色不同）。挂起 = 候选1∘候选3（composer 无绑定 ∘ next-step 只在步界消费）把消息钉死在 inbox，候选2（模型对两次 Ask 都传了 `timeout: -1`）把"钉死"变成"永久"：

1. **客户端（vendor）**：Web composer 在挂起提问期间照常收文字与附件，提交后不绑定到提问——`submission-policy.ts` 只看 `running`/`steeringAvailable`，从不看 `pendingInteraction`；提问卡收选项+自由文本但不收附件；`kind: answer_to_pending_question` 只在宿主 `answer` Remote 里铸造，且它**拒绝 open 调用**。所以输入框的 BP 答案只能走 steering（seq 160 实证 `target=next-step`）。
2. **调用方式（模型可用 `-1` 覆盖）**：preset 配 `mode: timed`+`timeout: 600`，但 timed schema 允许每次调用传 `timeout`（`args.timeout ?? defaultTimeout`），`-1` = 无限阻塞等待（`timed.ts:203`），schema 甚至引导 "Use -1 only when an answer is required"。600s 到点会返回 `{"pending":true}` 让回合继续并消费排队消息——`-1` 把它变成永不。无任何 preset 层旋钮可以禁止（Config 只有 mode/timeout；Loader 不能改工具 schema；PreToolDecision 不能改参但**可以 deny**）。
3. **宿主 inbox（vendor by-design）**：`steer → next-step`，只在步界消费；阻塞的工具调用让步界永不到来（README："An active tool wait must finish before the agent can read them"）。

boundary：经提问卡提交的回答照旧生效（waterfall/answer Remote）；无挂起提问时的 steering 照旧；定时 Ask 在 deadline 返回 pending；附件不丢（inbox 持久、步界消费）。

1. **客户端**：挂起提问期间输入框仍然接收文字与附件，提交后没有绑定到提问（本应是
   `kind: answer_to_pending_question`，或直接拒绝并给出"等待你回答"的状态）。
2. **Lead 的调用方式**：preset 把 `tool-ask-user` 配成 `mode: timed` + `timeout: 600`
   （`presets/lead/preset.patch.yml`），但模型对 #1/#3 都传了 `timeout: -1`，按 README 这会
   覆盖 preset 的定时行为、让 turn 无限期挂在工具调用里；定时模式本会在 10 分钟返回
   `{"pending":true}` 让 turn 继续。
3. **宿主 inbox**：turns 进行中时用户输入只进 `next-step`，工具调用未返回时没有下一步，消息只能排队。

boundary：经提问卡提交的回答必须照旧生效；没有挂起提问时，输入框消息必须照旧 steering 当前回合；
定时提问必须在 deadline 返回 `pending`；附件仍要进入会话（不能因为排队而丢文件）。

证伪：若在挂起提问期间从输入框提交一句话，宿主确实把它作为 `answer_to_pending_question`
写进会话，则 1 不成立；若 `-1` 在此版本实际被 preset 的 600 秒覆盖，则 2 不成立。

## 复现

1. dev GUI 开一个 Lead 会话（空 workspace 即可）。
2. 发一条会让 Lead 提问的输入，例如把一份 595 B 的 `INPUTS.md` 附上并写"来评估一下这个"，
   等提问卡出现。
3. 不点提问卡里的选项，改用底部输入框：写一句话并附一个文件，回车。
4. 观察 `agent/inbox/spliced`：内容是 `target=next-step`，不是 `tool/result`；提问保持 pending，
   turn 不结束，底部计时继续涨。

（本次是 1 次实测 + 日志级机制推断；重跑确认后把这条固化成永久回归，见"修好判据"。）

## 本该红的检查

没有一条检查面覆盖"Web 输入框 × 挂起提问"这个交叉点：
`tests/contracts/cockpit-client.spec.mjs` 只查字典键与文案，`tests/evidence/recorded-turn*.mjs` 回放的是
CLI 回合与系统提示，都不经过 Web composer。这是**空间**缺口（该入口没有测试），不是执行或断言问题。

## 修复编组

- 编组: solo（owner 待定位：客户端 composer / preset 的 ask 配置 / 宿主 inbox 三选一）
- 共同契约: —
- 同组: —
- 不并组: BUG-326 是同一场里的另一条因（Lead 扫宿主目录找 BP），契约不同。

## 修好判据

- 永久回归: `tests/contracts/presets.spec.mjs` :: the Lead ask tool stays on a finite timed budget and the prompts never pass a per-call timeout
  （落地时从 AgentLoop 用例改指本用例：prove-red 的一次性 worktree 不物化 vendor 子模块、跑不了 agent-loop 套件；deny 半的红证据保留为接线缺失时的实测先红 + `tests/lib/host/dsh-agent-loop-host.spec.mjs` 的常驻用例，评审子代理已在 worktree 中实证其回退必红）
- boundary: 提问卡回答路径不变；无挂起提问时的 steering 不变；定时提问在 deadline 返回 `pending`；附件不丢（inbox 持久）；`tests/contracts/presets.spec.mjs :: the Lead ask tool stays on a finite timed budget and the prompts never pass a per-call timeout` 锁住 preset 行（timed + 有限预算）与提示规则；composer 绑定与附件入卡 = vendor gap → `_backlog/issues/`。

## 红绿证据

- 先红: deny 接线缺失时 `node --import ./checks/test/preload.mjs --test --test-name-pattern "unbounded ask_user_question" tests/lib/host/dsh-agent-loop-host.spec.mjs` → `not ok 1`（实测：`-1` 调用被执行、无 deny 结果与 trace，`askExecuted === false` 断言失败）；presets 契约用例在提示句缺失时同红。
- 后绿: 接线后 AgentLoop 用例绿（工具未执行、deny 结果含补救、2 步收尾、`ask.unbounded.deny` 落盘）；presets 契约绿；`pnpm test:spec` 全绿；`BSIM_SNAPSHOT_REFRESH=1` + `pnpm surface:record`（预算内）+ `pnpm test:census`。
- 变异: `pnpm backlog:prove-red BUG-325-pending-ask-strands-user-message`（反向补丁见下——提示规则句删除后 presets 契约用例必须红；deny 半的红证据是接线缺失时的实测先红，其行为锁在 `tests/lib/host/dsh-agent-loop-host.spec.mjs` 常驻用例里）

```diff
diff --git b/packages/bizsim-pack/presets/lead/preset.patch.yml a/packages/bizsim-pack/presets/lead/preset.patch.yml
index 831f822a..7ab8fe54 100644
--- b/packages/bizsim-pack/presets/lead/preset.patch.yml
+++ a/packages/bizsim-pack/presets/lead/preset.patch.yml
@@ -15,7 +15,7 @@
                 你是 BizSim 推演主编（Lead）：输入商业计划（BP），交付可审计《决策简报》；人保留最终经营决定权。
                 五项职责：H0 立项、建 Basis、组队推演、综合 assessment、编排 PEV/panel 并交付。不替人做定价/融资/裁员/投资决定，不把 checker PASS 当作人类采纳。
                 启动路由：工作目录为项目 workspace。若有 `CURRENT.md`，先读它并加载其 entry skill；若无，加载 `start` 技能（读 BP，H0 确认后才建案）。`AGENTS.md` 为案件约束，`state.json` 仅由 `bsim` 写；禁扫目录树或凭 phase 名猜文件；搜索与读取只在工作区、附件库与人类显式给出的路径内，材料缺失先问人要路径。
-                运行目标：首个 human turn 调用 `create_goal`（写明发布完成与 H0/H1/H2 硬门禁，max_goal_rounds 为预算）；pending Ask 不推进、不写 state，Ask 一律不传 `timeout`（预设的 600s 定时到点返回 pending）；publish 后 `update_goal complete`，硬停才 `blocked`。
+                运行目标：首个 human turn 调用 `create_goal`（写明发布完成与 H0/H1/H2 硬门禁，max_goal_rounds 为预算）；pending Ask 不推进、不写 state；publish 后 `update_goal complete`，硬停才 `blocked`。
                 检查点：H0（问题/类型/边界/缺口，首项可标 `(Recommended)`）、H1（选 finalize/candidates/rerun/stop）、H2（`candidate_disposition`：不设超时、不加 `(Recommended)`，推荐写正文）。每个检查点一张决策卡；H 之外不打断，缺口归假设或 backlog。
                 组队与复核：固定调度 `analyst`、`critic`、`panelist`、`validator` 子代理（写清必读方法、产出路径与验收）。Red team 先于 panel；panel 保留分歧不投票。PEV-A/PEV-C 由独立 `validator` 复核，修复限 3 轮，超限执行 `bsim block`。
                 交付：v9+（`run_schema_version >= 9`）先写 `assessment/DECISION.json` 并跑 `./bin/bsim brief <run> --write`，再写 `FINAL.md`、`present` 声明、过 `brief`/`final` 门禁后 `publish`。结论先行、有来源链，禁空泛措辞。
diff --git b/packages/bizsim-pack/presets/lead/skills/start/SKILL.md a/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
index e21f4e3b..814ac9d5 100644
--- b/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/start/SKILL.md
@@ -51,9 +51,7 @@ There is no case yet. Do not create one before the human confirms.
    (`evidence`, `output`, and any custom requirement in its `note`), the
    research preview (if a decision-critical fact is missing, an approved URL
    batch), the BP summary + top gaps, and a stop option. Recommended option
-   first. Never pass `timeout` to `ask_user_question` — the preset's 600s
-   timed budget returns pending at the deadline; an unbounded ask strands the
-   queued answer.
+   first.
 5. On stop: say what is missing, call `update_goal complete` with note "H0 stopped; no case", and stop. Create nothing; do not leave the run goal active.
 6. On confirm, create the case once, from the BP you read. **Create before
    reading any Basis, evidence, or method reference — those belong to the next
```

## 修复关联

- fix: `bounded-checkpoint-asks`
- 系统路径: `packages/bizsim-pack/src/hitl/egress.mjs`（`askTimeoutDecision`，run 无关）、`packages/bizsim-pack/src/index.js`（`tools/pre-execute` 在 run 门槛之前接线 + `bizsim:hitl` trace）、`packages/bizsim-pack/presets/lead/preset.patch.yml` + `skills/start/SKILL.md`（禁止 per-call timeout）、`snapshots/`（同步刷新）
- 同类扫过: 提问调用面扫过——basis/simulate 等技能的 Ask 由 persona 一句覆盖（且 deny 兜底全调用面）；正数 per-call timeout 不拒（预设提示已禁，扩大拒绝面无证据）；composer 绑定、提问卡收附件、schema 级 `-1` 钳制 = vendor 缺口，转 issue 卡。
