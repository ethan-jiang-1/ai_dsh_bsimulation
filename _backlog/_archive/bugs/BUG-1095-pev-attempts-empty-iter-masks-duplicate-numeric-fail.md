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
review_note: pnpm backlog:prove-red BUG-1095-pev-attempts-empty-iter-masks-duplicate-numeric-fail -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1095: Empty iter-01/ claims numeric slot in pevAttempts and masks iter-1 fail verdict

## 症状

Adding an empty `candidates/C-1/pev/c/iter-01/` directory alongside `iter-1,2,3/VALIDATE.md` (`fail`) silently drops `iter-1` and flips `retryExhausted` from `true` to `false`.

## 根因

`packages/bizsim-pack/src/lib/decisions.ts` (`pevAttempts`) calls `seenIterations.add(iteration)` before checking `if (!files.exists(validate)) continue`. Boundary: valid non-duplicate iterations retain existing retry counting.

## 复现

Create `iter-01/` (empty) + `iter-1/2/3` (`VALIDATE.md` = `fail`):
- With empty `iter-01/`: `retryExhausted` → `false`
- Without empty `iter-01/`: `retryExhausted` → `true`

## 本该红的检查

`pevAttempts` 测试未覆盖补零重复目录名 `iter-01`（空目录）与 `iter-1` 并存的情况。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `ignores empty iter-01 directory when counting numeric PEV retry slots`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "ignores empty iter-01 directory when counting numeric PEV retry slots" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1095-pev-attempts-empty-iter-masks-duplicate-numeric-fail` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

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

- `packages/bizsim-pack/src/lib/decisions.ts` (`pevAttempts`)
- 来源：Round 7 Hunter #3。
