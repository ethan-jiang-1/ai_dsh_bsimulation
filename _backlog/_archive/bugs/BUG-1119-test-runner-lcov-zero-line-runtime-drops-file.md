---
status: 已修
opened: 2026-12-23
severity: P1
source: toolchain
fix: round7-harness-gates-and-runners
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
review_note: backlog:prove-red BUG-1119-test-runner-lcov-zero-line-runtime-drops-file RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1119: combineLcovRuntimes lets a 0-DA runtime record wipe executable line coverage to LF:0

## 症状

When two runtimes emit LCOV records for the same file and one emits 0 `DA:` lines (e.g., `FN:`/`FNDA:`-only block), `combineLcovRuntimes` picks `lines.size === 0` and silently erases every executable line (`LF:0, LH:0`).

## 根因

`checks/test/run.ts` (`combineLcovRuntimes`, `mergeLcovTexts`) selects `entry.lines.size < best.lines.size` without skipping `entry.lines.size === 0`. Boundary: smaller non-empty line sets from a more precise runtime keep winning.

## 复现

Merge `r1` (`DA:1,1`, `DA:2,0`, `DA:3,0`) with `r2` (`FN:1,foo`, `FNDA:0,foo`, zero `DA:`):
- Output: `SF:packages/bizsim-pack/src/a.ts ... LF:0 LH:0 end_of_record`.

## 本该红的检查

LCOV 合并测试未覆盖某个 runtime 产出 0 条 `DA:` 的退化记录。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/test/coverage-scope.test.ts` :: `ignores zero-DA runtime records when merging LCOV coverage`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "ignores zero-DA runtime records when merging LCOV coverage" tests/checks/test/coverage-scope.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1119-test-runner-lcov-zero-line-runtime-drops-file`（反向补丁见下）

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
- `checks/test/run.ts` (`combineLcovRuntimes`)
- 来源：Round 7 Hunter #5。
