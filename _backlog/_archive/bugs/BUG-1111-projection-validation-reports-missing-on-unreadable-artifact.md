---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: round7-cockpit-lossy-projection
review: agent
reviewed: 2026-12-23
reviewer: subagent:437a3ca9-025b-4f4e-9e04-47a522547a94
review_note: pnpm backlog:prove-red BUG-1111-projection-validation-reports-missing-on-unreadable-artifact -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)
---

# BUG-1111: buildProjection reports reliability.validation as missing on oversized/unreadable VALIDATE.md

## 症状

When the newest `VALIDATE.md` is oversized (>1MB), non-regular, or unreadable, `reliability.validation` reports `{ state: "missing" }` instead of `{ state: "unreadable" }` (contradicting `reliability.panel`).

## 根因

`packages/bizsim-pack/src/cockpit/projection.ts` (`latestValidation`, `reliability`) collapses `!picked.verdict` to `null` even when `selectLatestPevLane` recorded a read error. Boundary: truly absent PEV lanes remain `{ state: "missing" }`.

## 复现

Write `pev/a/iter-1/VALIDATE.md` (>1MB) and corrupt `panel/verdicts/bad.json`:
- `validation: { state: "missing" }` (with error logged in `errors`)
- `panel: { state: "unreadable" }`

## 本该红的检查

`round2-projection-truth.spec.ts` 未覆盖超限/不可读 `VALIDATE.md` 的 `reliability.validation.state`。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit backend projections (`studio.ts`, `cases.ts`, `projection.ts`) must surface malformed or unreadable artifact errors instead of silently folding them into empty/missing healthy states.
- 同组: BUG-1108, BUG-1110, BUG-1111

## 修好判据

- 永久回归: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `reports reliability.validation as unreadable instead of missing on oversized VALIDATE.md`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "reports reliability.validation as unreadable instead of missing on oversized VALIDATE.md" tests/lib/cockpit/round7-cockpit-and-client.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1111-projection-validation-reports-missing-on-unreadable-artifact` -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)

```diff
diff --git b/packages/bizsim-pack/src/cockpit/projection.ts a/packages/bizsim-pack/src/cockpit/projection.ts
index c859131c..fdd4e1b9 100644
--- b/packages/bizsim-pack/src/cockpit/projection.ts
+++ a/packages/bizsim-pack/src/cockpit/projection.ts
@@ -132,7 +132,7 @@ export interface RunProjection {
       | { readonly seats: number; readonly distribution: PanelDistribution; readonly state: 'ok' }
       | { readonly state: 'unreadable' | 'missing' }
     readonly validation:
-      | { readonly state: 'na' | 'missing' | 'unreadable' }
+      | { readonly state: 'na' | 'missing' }
       | {
         readonly verdict: string
         readonly iteration: string
@@ -431,12 +431,8 @@ export function selectLatestPevLane(
  * protocol, gates, and scaffold write.
  */
 function latestValidation(runDir: string, state: RunState, errors: string[]) {
-  const before = errors.length
   const picked = selectLatestPevLane(runDir, state, errors)
-  const readFailed = errors.length > before
-  if (!picked || !picked.verdict) {
-    return readFailed ? { unreadable: true as const } : null
-  }
+  if (!picked || !picked.verdict) return null
   return {
     verdict: picked.verdict,
     iteration: picked.iteration,
@@ -461,7 +457,7 @@ function reliability(runDir: string, state: RunState, errors: string[], panel: P
     validation: quick
       ? { state: 'na' }
       : validation
-        ? ('unreadable' in validation ? { state: 'unreadable' } : { ...validation, state: validation.verdict })
+        ? { ...validation, state: validation.verdict }
         : { state: 'missing' },
   }
 }
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection.ts` (`latestValidation`, `reliability`)
- 来源：Round 7 Hunter #4。
