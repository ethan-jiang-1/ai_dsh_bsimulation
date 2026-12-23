---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-prototype-key-lookup
review: agent
reviewed: 2026-12-23
reviewer: subagent:3434cba0-db99-4c49-9e42-1dea8af9bf6e
review_note: pnpm backlog:prove-red BUG-1093-prototype-key-bare-bracket-lookup-phase-gates-decisions -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)
---

# BUG-1093: Bare bracket lookups in phase-gates.ts and decisions.ts throw or return false on prototype keys

## 症状

`phaseGates("quick_review", "constructor")` throws `TypeError: row.all is not iterable`, `gateApplies("toString", 9)` returns `false` (instead of `true`), and `decisionRejection(..., "constructor", "x")` throws `TypeError: allowed.includes is not a function`.

## 根因

`packages/bizsim-pack/src/lib/gates/phase-gates.ts` (`GATE_MIN_SCHEMA[gate]`, `PHASE_GATES[target]`) and `packages/bizsim-pack/src/lib/decisions.ts` (`DECISION_PHASES[type]`) use bare bracket indexing on plain objects without `Object.hasOwn`. Boundary: valid gate/phase/decision names remain unchanged.

## 复现

- `phaseGates("quick_review", "constructor")` → throws `TypeError: row.all is not iterable`
- `gateApplies("toString", 9)` → `false` (expected `true`)
- `gateApplies("valueOf", 9)` → `false`
- `decisionRejection(..., "constructor", "x")` → throws `TypeError: allowed.includes is not a function`

## 本该红的检查

缺少针对 `phaseGates`、`gateApplies`、`decisionRejection` 的原型键属性测试。

## 修复编组

- 编组: cluster
- 共同契约: Keyed lookups against untrusted or external string keys (`question.id`, gate/phase/decision names) must use `Object.hasOwn` or `Map` rather than bare object bracket indexing.
- 同组: BUG-1073, BUG-1093

## 修好判据

- 永久回归: `tests/lib/gates/round7-gates-and-unit.spec.ts` :: `uses Object.hasOwn guards against prototype keys in phase-gates and decisions`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "uses Object.hasOwn guards against prototype keys in phase-gates and decisions" tests/lib/gates/round7-gates-and-unit.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1093-prototype-key-bare-bracket-lookup-phase-gates-decisions` -> RED (reverse patch) -> GREEN (clean HEAD at 88186969)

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
diff --git b/packages/bizsim-pack/src/lib/gates/phase-gates.ts a/packages/bizsim-pack/src/lib/gates/phase-gates.ts
index a96615f2..69dcbc8e 100644
--- b/packages/bizsim-pack/src/lib/gates/phase-gates.ts
+++ a/packages/bizsim-pack/src/lib/gates/phase-gates.ts
@@ -32,8 +32,7 @@ export const GATE_MIN_SCHEMA: Readonly<Record<string, number>> = {
  */
 export function gateApplies(gate: string, version: number | null | undefined): boolean {
   if (version === null || version === undefined) return true
-  const min = Object.hasOwn(GATE_MIN_SCHEMA, gate) ? (GATE_MIN_SCHEMA[gate] ?? 0) : 0
-  return min <= version
+  return (GATE_MIN_SCHEMA[gate] ?? 0) <= version
 }
 
 /**
@@ -58,7 +57,7 @@ const PHASE_GATES: Readonly<Record<string, { readonly all: readonly string[]; re
  * silently passed.
  */
 export function phaseGates(runType: string, target: string, version: number | null = RUN_SCHEMA_VERSION): string[] {
-  const row = Object.hasOwn(PHASE_GATES, target) ? PHASE_GATES[target] : undefined
+  const row = PHASE_GATES[target]
   if (!row) return []
   const gates = PANEL_RUN_TYPES.includes(runType) ? [...row.all, ...(row.long ?? [])] : [...row.all]
   return gates.filter(name => gateApplies(name, version))
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/phase-gates.ts`
- `packages/bizsim-pack/src/lib/decisions.ts`
- 来源：Round 7 Hunter #3。
