---
status: 已修
opened: 2026-12-14
severity: P2
fix: lifecycle-transaction-integrity
family: lifecycle-transaction
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer4
review_note: backlog:prove-red BUG-780-advance-audit-atomicity RED then GREEN (own case, own reverse patch); reviewer4's finding for this card addressed
---

# BUG-780: advance commits the phase, then fails its audit append and exits 2

## 症状

`logs/checks.md` 换成同名目录后：

~~~text
bsim advance <case> --to basis
bsim: G19: append failed for checks.md: EISDIR ... (exit 2)
state.json: "phase": "basis", revision 3
CURRENT.md: - phase: basis
重试 -> 同样 exit 2（审计写入仍失败）
~~~

即转移已发生、compass 已更新，但命令报告失败且无法重试到「成功」。契约：转移与它的审计行是一次提交，或失败不得改变结果。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts` 的 `advance` 先 `mutateState(...)`（含 `writeCurrent`），随后 `appendCheckLog(...)`；审计失败在 commit 之后抛出。边界：正常 advance 的 state+compass+audit 仍一致；失败时不得留下半态。

## 复现

~~~sh
cp -R <case> <copy> && rm -f <copy>/logs/checks.md && mkdir <copy>/logs/checks.md
bsim advance <copy> --to basis; echo exit=$?   # 2
grep '"phase"' <copy>/state.json               # basis
~~~

## 本该红的检查

gate-space：advance 的提交原子性；BUG-768 是 decide 的同一 contract（建议同组），现有测试没有在 commit 后注入 append 失败。

## 修复编组

- 编组: cluster
- 共同契约: 一次生命周期变更对目标校验前置条件，把 state/ledger/audit 作为一次事务提交，且每个结局恰好一条审计行。（family: `lifecycle-transaction`）
- 同组: BUG-765-advance-closed-route, BUG-768-decide-partial-write, BUG-773-session-bypasses-pack-gate, BUG-774-publish-refusal-no-audit, BUG-779-research-plan-terminal-write（主卡 BUG-768-decide-partial-write）
- 不并组: BUG-755（receipt 权威）、BUG-753（scope fail-closed）
- 落地顺序: 3/3

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a failed audit append never reports a transition that committed`
- 边界: 正常 advance 的 PASS 行、compass 字节、revision 不变。

## 红绿证据

- 先红: `logs/checks.md` 换成目录后 `advance --to basis` 仍把 phase 提交为 basis，而命令 exit 2（实测；`pnpm backlog:prove-red BUG-780-advance-audit-atomicity` 在一次性 worktree 里应用下列反向补丁后复现）
- 后绿: `tests/cli/commands.spec.ts :: a failed audit append never reports a transition that committed` 通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-780-advance-audit-atomicity` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
index af7763d8..9762f154 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
@@ -264,6 +264,2 @@ export const advance = {
     }
-    // The audit row is part of the commit, not a follow-up: appending after the
-    // state write left a committed transition reported as a failure, with no
-    // retry that could ever reach success (BUG-780).
-    appendCheckLog(runDir, `advance:${target}`, true, gates.length ? `gates ${gates.join('+')} PASS` : 'no gate')
     const next = mutateState(runDir, (draft) => {
@@ -285,2 +281,3 @@ export const advance = {
     if (target === 'closed') freezeTraceSummary(runDir)
+    appendCheckLog(runDir, `advance:${target}`, true, gates.length ? `gates ${gates.join('+')} PASS` : 'no gate')
     process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`)
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`、`packages/bizsim-pack/src/lib/state.ts`、`tests/cli/lifecycle.e2e.ts`。
