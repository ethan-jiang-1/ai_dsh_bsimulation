---
status: 已修
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: round7-fail-open-enum-coercion
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1121-coverage-gate-nan-floor-and-dup-sf-overwrite RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1121: coverage-gate skips branchFloor when NaN/null and lets duplicate SF: records overwrite uncovered lines

## 症状

`coverageProblems` silently skips branch floor enforcement when `branchFloor`/`clientBranchFloor` is `NaN`/`null`/`undefined`, and `new Map(records.map(r => [r.file, r]))` lets a later passing duplicate `SF:` overwrite an earlier failing record.

## 根因

`checks/quality/coverage-gate.ts` (`byFile`, `branchFloor`) checks `typeof branchFloor === "number" && Number.isFinite(branchFloor)` without failing on non-finite floors, and uses last-write-wins for duplicate `SF:`. Boundary: valid finite floors and unique `SF:` entries stay unchanged.

## 复现

- `branchFloor: Number.NaN` with `0%` branch coverage (`brf: 10, brh: 0`) → `[]`.
- Duplicate `SF:` (1st `DA:1,0; DA:2,0`, 2nd `DA:1,1; DA:2,1`) with `maxUncovered: 0` → drops the 2 uncovered lines from record #1.

## 本该红的检查

`coverage-gate.test.ts` 未覆盖 `NaN` floor 与重复 `SF:` 覆盖场景。

## 修复编组

- 编组: cluster
- 共同契约: Harness quality gates and test runners must fail closed on numeric/unknown enum values, missing/NaN thresholds, and unresolved lane identifiers.
- 同组: BUG-1114, BUG-1120, BUG-1121

## 修好判据

- 永久回归: `tests/checks/quality/coverage-gate.test.ts` :: `rejects non-finite branch floors and duplicate SF records`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects non-finite branch floors and duplicate SF records" tests/checks/quality/coverage-gate.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1121-coverage-gate-nan-floor-and-dup-sf-overwrite`（反向补丁见下）

```diff
diff --git b/checks/quality/coverage-gate.ts a/checks/quality/coverage-gate.ts
index 9d796abc..033a4d81 100644
--- b/checks/quality/coverage-gate.ts
+++ a/checks/quality/coverage-gate.ts
@@ -116,14 +116,7 @@ export function coverageProblems(
   const entries = scopeEntries(baseline, scope)
   if (entries === null) return [`coverage baseline has no ${scope === 'client' ? 'client' : ''} entries`]
   const exempt = baseline.exempt ?? {}
-  const byFile = new Map<string, LcovRecord>()
-  for (const record of records) {
-    if (byFile.has(record.file)) {
-      errors.push(`${record.file}: duplicate coverage SF record`)
-      continue
-    }
-    byFile.set(record.file, record)
-  }
+  const byFile = new Map(records.map(record => [record.file, record]))
 
   for (const file of productFiles) {
     if (exempt[file]) continue
@@ -168,9 +161,7 @@ export function coverageProblems(
     ? records.filter(record => productFiles.includes(record.file))
     : records
   const branchFloor = scope === 'client' ? baseline.clientBranchFloor : baseline.branchFloor
-  if (typeof branchFloor !== 'number' || !Number.isFinite(branchFloor) || branchFloor < 0 || branchFloor > 100) {
-    errors.push(`coverage baseline ${scope === 'client' ? 'clientBranchFloor' : 'branchFloor'} must be a finite number in 0..100`)
-  } else {
+  if (typeof branchFloor === 'number' && Number.isFinite(branchFloor)) {
     const total = totalBranch(scoped)
     if (total < branchFloor) errors.push(`total branch coverage ${total}% is below floor ${branchFloor}%`)
   }
```

## 修复关联

- `tests/checks/quality/coverage-gate.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `checks/quality/coverage-gate.ts` (`byFile`, `branchFloor`)
- 来源：Round 7 Hunter #5。
