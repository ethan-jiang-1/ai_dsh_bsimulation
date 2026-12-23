---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1096-disposition-in-force-leaks-validated-h2-after-finalize-switch -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1096: dispositionInForce keeps candidate-bound validated H2 active after switching review_route to finalize

## 症状

After recording `review_route candidates` → `candidate_selection select C-1` → `candidate_disposition validated adopt C-1` → `review_route reviewed finalize`, the stale candidate-bound H2 disposition remains in force and `candidateDispositionProblem` returns `null`.

## 根因

`packages/bizsim-pack/src/lib/decisions.ts` (`dispositionInForce`) returns `true` unconditionally whenever the latest `review_route` is neither `"candidates"` nor `"stop"`, ignoring that the H2 row was scoped to `phase: "validated"` and candidate `C-1`. Boundary: legitimate `finalize`-route H2 rows stay in force.

## 复现

With sequence `DEC-001 candidates` → `DEC-002 select C-1` → `DEC-003 validated adopt C-1` → `DEC-004 finalize`:
- `latestDecision("candidate_disposition")` → returns `DEC-003`
- `candidateDispositionProblem` → `null`

## 本该红的检查

有状态多步序列测试未覆盖 `candidates`（含 `validated` H2）切回 `finalize` 的失效不变量。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `clears candidate-bound validated H2 disposition after review_route switches to finalize`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "clears candidate-bound validated H2 disposition after review_route switches to finalize" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1096-disposition-in-force-leaks-validated-h2-after-finalize-switch` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

```diff
diff --git b/packages/bizsim-pack/src/lib/decisions.ts a/packages/bizsim-pack/src/lib/decisions.ts
index 7133ee85..60846427 100644
--- b/packages/bizsim-pack/src/lib/decisions.ts
+++ a/packages/bizsim-pack/src/lib/decisions.ts
@@ -59,9 +59,9 @@ function pevAttempts(runDir: string, candidate: string): PevAttempt[] {
     if (iteration === null) continue
     // The retry cap counts rounds, not directories: a duplicate number is one round.
     if (seenIterations.has(iteration)) continue
+    seenIterations.add(iteration)
     const validate = path.join(lane, name, 'VALIDATE.md')
     if (!files.exists(validate)) continue
-    seenIterations.add(iteration)
     let verdict = 'unreadable'
     try {
       const raw = topHeaderValue(files.read(validate), 'validation_verdict')
@@ -131,7 +131,7 @@ function dispositionInForce(rows: readonly DecisionRow[], row: DecisionRow): boo
     if (entry.type === 'candidate_selection' && entry.option === 'select' && entry.candidate !== 'none') setIndex = index
   }
   if (route === 'stop') return false
-  if (route !== 'candidates') return row.phase !== 'validated'
+  if (route !== 'candidates') return true
   if (row.phase !== 'validated') return false
   const rowIndex = rows.indexOf(row)
   if (setIndex < 0 || rowIndex < setIndex) return false
@@ -287,8 +287,7 @@ export function decisionRejection(
   } else if (state.status === 'blocked') {
     return 'run is blocked; record block_disposition resume first'
   }
-  const allowed = Object.hasOwn(DECISION_PHASES, type) ? DECISION_PHASES[type] : undefined
-  if (!allowed && type !== 'block_disposition') return `unknown decision type: ${type}`
+  const allowed = DECISION_PHASES[type]
   if (allowed && (!state.phase || !allowed.includes(state.phase))) {
     return `${type} is recorded at ${allowed.join(' or ')} (current: ${String(state.phase)})`
   }
```

## 修复关联

- `packages/bizsim-pack/src/lib/decisions.ts` (`dispositionInForce`, `latestDecision`, `candidateDispositionProblem`)
- 来源：Round 7 Hunter #3（RE-31 有状态序列审计）。
