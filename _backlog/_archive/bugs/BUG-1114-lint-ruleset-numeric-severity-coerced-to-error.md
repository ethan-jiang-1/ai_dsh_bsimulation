---
status: 已修
opened: 2026-12-23
severity: P0
source: gate
fix: round7-harness-gates-and-runners
family: round7-fail-open-enum-coercion
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1114-lint-ruleset-numeric-severity-coerced-to-error RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61; 13 suites 233/233 pass + verify:fast pass.
---

# BUG-1114: lint-ruleset levelOf coerces numeric ESLint severities (0, 1, [1]) to error, hiding silent downgrades

## 症状

Oxlint honors numeric ESLint severities (`0` = off, `1` = warn, `2` = error, including `[1]`). Changing `.oxlintrc.json` rules from `"error"` to `0` or `[1]` silences real diagnostics (`exit=0`) while `rulesetProblems` reports `[]`.

## 根因

`checks/quality/lint-ruleset.ts` (`levelOf`, `normalizeRuleset`, `readLiveRuleset`, `rulesetProblems`) returns `"error"` whenever `typeof value !== "string"`. Boundary: standard string severities `"off"`/`"warn"`/`"error"` keep their exact mapping.

## 复现

- Real `oxlint` on `var x = 1; let y = 2; console.log(x, y);` with `{"rules":{"no-var":0,"prefer-const":[1]}}` → `no-var` emits 0 diagnostics, `exit=0`.
- `normalizeRuleset` maps both `0` and `[1]` to `"error"`; `rulesetProblems(tracked, live)` → `[]`.

## 本该红的检查

`lint-ruleset` 测试未覆盖数字/数组严重度（`0`/`1`/`[0]`/`[1]`）。

## 修复编组

- 编组: cluster
- 共同契约: Harness quality gates and test runners must fail closed on numeric/unknown enum values, missing/NaN thresholds, and unresolved lane identifiers.
- 同组: BUG-1114, BUG-1120, BUG-1121

## 修好判据

- 永久回归: `tests/checks/gates/lint-ruleset.test.ts` :: `maps or rejects numeric ESLint rule severities instead of coercing to error`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "maps or rejects numeric ESLint rule severities instead of coercing to error" tests/checks/gates/lint-ruleset.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1114-lint-ruleset-numeric-severity-coerced-to-error`（反向补丁见下）

```diff
diff --git b/checks/quality/lint-ruleset.ts a/checks/quality/lint-ruleset.ts
index b89af59a..d93a8b39 100644
--- b/checks/quality/lint-ruleset.ts
+++ a/checks/quality/lint-ruleset.ts
@@ -28,14 +28,7 @@ const RANK: Record<string, number> = { error: 2, warn: 1, off: 0 }
 
 function levelOf(raw: unknown): string {
   const value = Array.isArray(raw) ? (raw as unknown[])[0] : raw
-  if (typeof value === 'number') {
-    if (value === 0) return 'off'
-    if (value === 1) return 'warn'
-    if (value === 2) return 'error'
-    return `invalid:${String(value)}`
-  }
-  if (typeof value === 'string') return value
-  return `invalid:${String(value)}`
+  return typeof value === 'string' ? value : 'error'
 }
 
 function filesOf(raw: unknown): string {
```

## 修复关联

- fix change: `round7-harness-gates-and-runners`
- `checks/quality/lint-ruleset.ts` (`levelOf`, `normalizeRuleset`, `readLiveRuleset`, `rulesetProblems`)
- 来源：Round 7 Hunter #5（RE-51 Gate 05 元校验审计）。
