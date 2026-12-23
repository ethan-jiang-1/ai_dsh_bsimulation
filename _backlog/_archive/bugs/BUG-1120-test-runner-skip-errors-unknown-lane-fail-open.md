---
status: 已修
opened: 2026-12-23
severity: P1
source: toolchain
fix: round7-harness-gates-and-runners
family: round7-fail-open-enum-coercion
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1120-test-runner-skip-errors-unknown-lane-fail-open RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1120: skipErrors silently ignores skipped tests when laneOf(file) returns null

## 症状

Whenever JUnit `classname` fails to resolve to a known lane (display name, unnormalized path), `laneOf(file)` returns `null` and `skipErrors` skips it instead of failing the run.

## 根因

`checks/test/run.ts` (`skipErrors`) writes `if (!spec?.required) continue`, treating unknown lane (`undefined`) identically to optional lane. Boundary: explicit non-required lanes keep existing policy.

## 复现

XML `<testsuite name="display-name"><testcase classname="display-name" name="a"><skipped/></testcase></testsuite>`:
- `skippedByFile(xml)` → `[["display-name", 1]]`, `laneOf("display-name")` → `null` → silently ignored.

## 本该红的检查

缺少针对 `skipErrors` 未知/无法解析 `classname` 的 fail-closed 测试。

## 修复编组

- 编组: cluster
- 共同契约: Harness quality gates and test runners must fail closed on numeric/unknown enum values, missing/NaN thresholds, and unresolved lane identifiers.
- 同组: BUG-1114, BUG-1120, BUG-1121

## 修好判据

- 永久回归: `tests/checks/test/coverage-scope.test.ts` :: `fails closed on skipped cases with unresolved lane identity`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "fails closed on skipped cases with unresolved lane identity" tests/checks/test/coverage-scope.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1120-test-runner-skip-errors-unknown-lane-fail-open`（反向补丁见下）

```diff
diff --git b/checks/test/run.ts a/checks/test/run.ts
index 0fb119fd..cc912b1b 100644
--- b/checks/test/run.ts
+++ a/checks/test/run.ts
@@ -143,9 +143,7 @@ function combineLcovRuntimes(perText: Array<Map<string, MergedLcovFile>>): Map<s
     // The most precise report (fewest listed lines: V8/istanbul reports only executable
     // lines, Node's reporter lists every line of the file) defines the executable set;
     // hits still sum across every runtime, so a line any runtime executed stays covered.
-    const nonEmptyEntries = entries.filter(entry => entry.lines.size > 0)
-    const pool = nonEmptyEntries.length > 0 ? nonEmptyEntries : entries
-    const precise = pool.reduce((best, entry) => (entry.lines.size < best.lines.size ? entry : best))
+    const precise = entries.reduce((best, entry) => (entry.lines.size < best.lines.size ? entry : best))
     for (const lineNo of precise.lines.keys()) lines.set(lineNo, 0)
     for (const entry of entries) {
       for (const [lineNo, hits] of entry.lines) {
@@ -448,16 +446,12 @@ function runVitest(files: string[], {
 }
 
 /** Fail when a required lane skipped a case: a skip is a hole, not a pass. */
-export function skipErrors(junitXml: string | null, junitPath: string): string[] {
+function skipErrors(junitXml: string | null, junitPath: string): string[] {
   if (junitXml === null) return [`no JUnit report at ${junitPath}`]
   const byFile = skippedByFile(junitXml)
   const errors: string[] = []
   for (const [file, count] of byFile) {
     const lane = laneOf(file)
-    if (lane === null) {
-      errors.push(`${file}: ${count} skipped case(s) in unresolved lane`)
-      continue
-    }
     const spec = LANES.find(entry => entry.id === lane)
     if (!spec?.required) continue
     errors.push(`${file}: ${count} skipped case(s) in lane ${lane}`)
```

## 修复关联

- `tests/checks/test/coverage-scope.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `checks/test/run.ts` (`skipErrors`)
- 来源：Round 7 Hunter #5（RE-51 Gate 05 未知枚举审计）。
