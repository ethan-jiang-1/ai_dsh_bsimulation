---
status: 已修
opened: 2026-12-14
severity: P1
fix: lifecycle-transaction-integrity
family: lifecycle-transaction
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer4
review_note: backlog:prove-red BUG-765-advance-closed-route RED then GREEN (own case, own reverse patch); reviewer4's finding for this card addressed
---

# BUG-765: Re-advancing a closed decision_review via the candidates route is refused, unlike the documented idempotent repair

## 症状

一个 `decision_review` 经 `review_route candidates` → `validated` → `H2 adopt` → `closed` 后：

~~~text
bsim advance <case> --to closed
bsim: review_route candidates can close only after a validated decision_review   (exit 2)
~~~

同一操作的 quick_review 版本成功（同相重进是 documented 的 idempotent repair；`lifecycle.ts` 的注释与 BUG-747 的回归都以此为前提）。此时 `state.phase=closed`，`DECISIONS.md` 有 `review_route candidates @ reviewed` 与 `candidate_disposition adopt @ validated`。

## 根因

`reviewRouteProblem`（`packages/bizsim-pack/src/lib/decisions.ts`）对 `option === 'candidates'` 只允许 `phase === 'validated'`；`advance` 把**当前** phase（`closed`）传给 route 检查，即使 `target === state.phase`。同相 repair 因此必然误拒。边界：真正的跨相 `reviewed→closed` 经 candidates 仍必须拒绝；quick_review 与 finalize 路线不变。

## 复现

~~~sh
# 用真实 CLI 建一个 candidates 路线的 decision_review 并 closed，然后：
node packages/bizsim-pack/scripts/bsim/cli.mjs advance <case> --to closed
# 期望：idempotent repair 成功（与 quick_review 一致）
# 实际：exit 2 review_route candidates can close only after a validated decision_review
~~~

## 本该红的检查

gate-space：同相 repair 的 route 前提；BUG-747 的测试只覆盖 process 视图的 route 选择，没有覆盖 advance 的 same-phase 分支。

## 修复编组

- 编组: cluster
- 共同契约: 一次生命周期变更对目标校验前置条件，把 state/ledger/audit 作为一次事务提交，且每个结局恰好一条审计行。（family: `lifecycle-transaction`）
- 同组: BUG-768-decide-partial-write, BUG-773-session-bypasses-pack-gate, BUG-774-publish-refusal-no-audit, BUG-779-research-plan-terminal-write, BUG-780-advance-audit-atomicity（主卡 BUG-768-decide-partial-write）
- 不并组: BUG-757（final 的列序）、BUG-758（围栏可见性）——那是读取语法
- 落地顺序: 3/3

## 修好判据

- 永久回归: `tests/lib/run/review-route.spec.ts` :: `re-entering the phase the run is already in is an idempotent repair`
- 边界: 真正的非法 route/phase 组合仍拒绝；quick_review 的 repair 不变。

## 红绿证据

- 先红: `target: closed, phase: closed` 经 candidates 路线返回拒绝（`the same-phase repair is allowed` 断言失败）（实测；`pnpm backlog:prove-red BUG-765-advance-closed-route` 在一次性 worktree 里应用下列反向补丁后复现）
- 后绿: `tests/lib/run/review-route.spec.ts :: re-entering the phase the run is already in is an idempotent repair` 通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-765-advance-closed-route` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/src/lib/decisions.ts a/packages/bizsim-pack/src/lib/decisions.ts
index 6516e4ac..b12308ad 100644
--- b/packages/bizsim-pack/src/lib/decisions.ts
+++ a/packages/bizsim-pack/src/lib/decisions.ts
@@ -169,7 +169,3 @@ export function reviewRouteProblem({ target, runType, runSchemaVersion, phase, r
   if (option === 'candidates') {
-    // A same-phase re-entry is the documented idempotent repair: `advance` passes
-    // the *current* phase, so requiring `validated` refused every repair on a
-    // closed run (BUG-765). A real cross-phase close still needs validated.
     if (phase === 'validated' && runType === 'decision_review') return null
-    if (phase === target && runType === 'decision_review') return null
     return 'review_route candidates can close only after a validated decision_review'
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`（same-phase 分支）、`packages/bizsim-pack/src/lib/decisions.ts`（`reviewRouteProblem`）、`tests/cli/commands.spec.ts`。
