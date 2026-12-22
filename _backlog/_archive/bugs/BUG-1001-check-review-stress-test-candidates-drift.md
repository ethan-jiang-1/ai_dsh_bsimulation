---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-state-owner-parity
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1001-check-review-stress-test-candidates-drift: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1001: checkReview passes review_route candidates on stress_test while reviewRouteProblem refuses it

## 症状

在 `run_type: 'stress_test'`、`phase: 'reviewed'` 且已记录 `review_route candidates` 的案件上，`checkReview(runDir)`（即 `bsim check --gate review`）返回 `{ ok: true, errors: [] }`，而推进规则 `reviewRouteProblem({ target: 'candidates', runType: 'stress_test', ... })` 返回 `'candidates is only available for decision_review'`。

`checkReview` 自身的错误文案也写着 `candidates is decision_review-only; quick_review cannot enter it`，但其判断漏掉了 `stress_test`。

## 根因

Trigger → mechanism → symptom：
- `checkReviewInner`（`packages/bizsim-pack/src/lib/gates/review.ts`）判定条件写成 `res.state.run_type === 'quick_review'`，而非 `res.state.run_type !== 'decision_review'`。
- 与 `reviewRouteProblem`（`packages/bizsim-pack/src/lib/decisions.ts`）要求 `runType === 'decision_review'` 不一致，导致 `stress_test` 下 gate 放行但 `advance` 拒绝。

Owner：`packages/bizsim-pack/src/lib/gates/review.ts`（`checkReviewInner`）与 `packages/bizsim-pack/src/lib/decisions.ts`（`reviewRouteProblem`）。

Boundary：
- `decision_review` 下 `review_route candidates` 必须继续通过。
- `quick_review` 下 `review_route candidates` 继续失败。
- `stress_test` 与 `quick_review` 下 `review_route finalize` 继续通过。

## 复现

在隔离临时目录用真实 `initRun` 创建 `stress_test` 案件，设为 `phase: 'reviewed', status: 'human_review_needed'`，调用 `appendDecision(runDir, { type: 'review_route', option: 'candidates', owner: 'human' })`，然后比较 `checkReview(runDir)` 与 `reviewRouteProblem(...)`。

观察输出（`laneC-repro.ts` C-5）：

```text
C-5 OBSERVED (stress_test + candidates): {
  checkReview: { ok: true, errors: [] },
  reviewRouteProblem: 'candidates is only available for decision_review'
}
```

预期输出：`checkReview(runDir)` 返回 `{ ok: false, errors: [...] }`，与 `reviewRouteProblem` 一致拒绝 `stress_test`。

## 本该红的检查

**缺失检查面：空间/组合矩阵**。`tests/lib/run/round1-protocol-evidence.spec.ts` 只测试了 `quick_review` + `candidates`，未覆盖 `stress_test` + `candidates` 的 `(run_type × decision_option)` 组合。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/run/round1-protocol-evidence.spec.ts` :: `checkReview matches reviewRouteProblem for candidates on stress_test`
- boundary：`decision_review` + `candidates` 与 `stress_test` + `finalize` 保持通过。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/run/round1-protocol-evidence.spec.ts -t "checkReview matches reviewRouteProblem for candidates on stress_test"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/run/round1-protocol-evidence.spec.ts -t "checkReview matches reviewRouteProblem for candidates on stress_test"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1001-check-review-stress-test-candidates-drift` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/review.ts a/packages/bizsim-pack/src/lib/gates/review.ts
index 10a77707..efe5cfe2 100644
--- b/packages/bizsim-pack/src/lib/gates/review.ts
+++ a/packages/bizsim-pack/src/lib/gates/review.ts
@@ -16,8 +16,8 @@ function checkReviewInner(runDir: string): GateCheckResult {
   if (!['finalize', 'candidates'].includes(row.option)) {
     return { ok: false, errors: [`unknown review_route option ${row.option}`] }
   }
-  if (row.option === 'candidates' && res.state.run_type !== 'decision_review') {
-    return { ok: false, errors: [`candidates is decision_review-only; ${res.state.run_type} cannot enter it`] }
+  if (row.option === 'candidates' && res.state.run_type === 'quick_review') {
+    return { ok: false, errors: ['candidates is decision_review-only; quick_review cannot enter it'] }
   }
   return { ok: true, errors: [] }
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/review.ts`（`checkReviewInner`）
- `packages/bizsim-pack/src/lib/decisions.ts`（`reviewRouteProblem`）
- `tests/lib/run/round1-protocol-evidence.spec.ts`
