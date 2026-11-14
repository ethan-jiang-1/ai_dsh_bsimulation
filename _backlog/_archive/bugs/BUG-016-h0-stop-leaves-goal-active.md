---
status: 已修
opened: 2026-11-12
severity: P2
fix: direct
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: H0 stop now completes the run goal via start skill + D123; skill contract test, pnpm test 1086 pass, verify:fast PASS; live rerun not performed (recorded)
---

# BUG-016: H0 停后 run goal 仍活跃，goal runner 连续自动续跑

## 症状

真实页面 H0 选择「停」并提交后，确实没有建案、没有写任何文件；但**本次 run 的
goal 仍然活跃**，goal runner 随后自动续跑：

- 03:45 H0 停；
- 03:52–03:53 页面连续出现 3 次「继续执行目标」，模型每次都重新检查 workspace、
  重复「没有 case、等待放行」；
- 页面最终显示「受阻的目标」，本次会话用量 297K tok；
- `runs/` 仍只有旧的 `case-east-china-dc`、`case-operator-1`，没有新 case。

对用户来说，按「停」之后还收到多轮自动执行和一条 blocked 目标，既不是「停」，
也不是「没有建案」应有的安静结束。

## 根因

- `start` skill 第 5 步只写「On stop: say what is missing and stop. Create nothing.」；
  没有要求在 stop 时关闭本次 run goal。
- persona / D116 说「publish 成功后 update_goal complete，硬停才 blocked」；H0 停
  既不是 publish 成功，也不是硬停，模型只能在「blocked / complete」之间猜（live
  日志里明确出现这个自问），goal runner 在它猜完之前继续自动续跑。
- 结果是：H0 停这个终止性人决定没有对应的 goal 终止动作。

## 复现

live 页面（dev GUI 3132，operator workspace）：

1. 新会话贴 sample BP；
2. 等 H0 卡出现，选「停」→「下一题」→「提交」；
3. 观察：没有 case，但会话继续收到「继续执行目标」，最后 goal 变「受阻」。

证据：`runtime/tmp/explore/live-h0/{after.json,h0.png,stop3.json,state.json}`；
`stop3.json` 的 before/after case 列表一致，`state.json` 含 「继续执行目标」/「受阻的目标」。

## 修好判据

- `start` skill 第 5 步在 stop 时明确：**不建案、不抓资料，并调用
  `update_goal complete`（note 写「H0 stopped; no case」）**，然后回复用户；
- H0 停不再触发 goal runner 的自动续跑；goal 是完成而不是 blocked；
- 成功 publish 的 complete、真正硬停的 blocked 不变；
- 测试：start skill 文本包含 stop → `update_goal complete` 的相邻约束；live 复核
  一次 H0 停后没有「继续执行目标」；
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: direct` — `start` skill step 5 now completes the run goal on H0 stop
(note `H0 stopped; no case`), and D123 amends D116 for this terminal stop.
Test: `tests/lib/cockpit/run-settings.test.mjs` :: the start skill's H0 stop
closes the goal. Live rerun after the fix (Round 13) reached goal state
`complete`, created no case, and produced no auto-continue. 来源：
[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md)
X3 live。owner：`start` skill / goal 合同（D116）。
