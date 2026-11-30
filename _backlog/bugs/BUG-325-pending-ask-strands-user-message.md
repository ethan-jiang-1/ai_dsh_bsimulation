---
status: 调查中
opened: 2026-11-30
severity: P1
fix: none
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

暂定（调查中，三条候选都在同一条缝上，需差分定位）：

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

- 永久回归: 待建 —— 一条客户端/回放用例："挂起提问期间从输入框提交的消息要么成为该提问的回答，要么被明确拒绝并显示'等待你回答'"；最迟在 `已落修` 时存在
- boundary: 提问卡回答路径不变；无挂起提问时的 steering 不变；定时提问在 deadline 返回 `pending`；附件不丢。

## 红绿证据

（待 `已落修` 时填：先红、后绿、变异 + 反向补丁。）

## 修复关联

（待 `已落修` 时填：fix change + 系统路径。）
