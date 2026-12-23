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
review_note: backlog:prove-red BUG-1118-prove-red-matches-failure-false-positive-red RED -> GREEN; APPROVED by subagent:1b481974-33d8-4bde-8521-c5dcdcda4b61
---

# BUG-1118: prove-red matchesFailure accepts unrelated ENOENT crashes and passing named Vitest tests as RED

## 症状

For `dom-replay`, any `Error: ENOENT` counts as proving RED for `title`; for `vitest`, a run where the named test PASSED (`counts.failed === 0 && passed === 1`) counts as RED if `FAIL` (e.g. another suite/import error) and `title` both appear in stdout/stderr.

## 根因

`tools/backlog/prove-red.ts` (`matchesFailure`) uses `red.out.includes(title) || /failed|Error/i.test(red.out)` for `dom-replay` and `(counts.failed > 0 || red.out.includes("FAIL")) && red.out.includes(title)` for `vitest`. Boundary: real failures of the named test/view continue returning `true`.

## 复现

- `matchesFailure({ kind: "dom-replay", out: "Error: ENOENT: no such file or directory" }, "my-view")` → `true`
- `matchesFailure({ kind: "vitest", out: "FAIL tests/other.spec.ts\n ✓ my-regression-title\n Tests  1 passed (1)\n" }, "my-regression-title")` → `true`

## 本该红的检查

`prove-red` 自身元测试未包含“同名测试实际通过但别处报错”与“无标题 ENOENT”的负向探针（RE-51 Gate 05 / RE-31 三臂证明）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/backlog/prove-red.test.ts` :: `rejects unrelated ENOENT and passing named tests in matchesFailure`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "rejects unrelated ENOENT and passing named tests in matchesFailure" tests/checks/backlog/prove-red.test.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1118-prove-red-matches-failure-false-positive-red`（反向补丁见下）

```diff
diff --git b/tools/backlog/prove-red.ts a/tools/backlog/prove-red.ts
index d3c2c121..92e49625 100644
--- b/tools/backlog/prove-red.ts
+++ a/tools/backlog/prove-red.ts
@@ -163,16 +163,12 @@ export function vitestCounts(out: unknown): { passed: number; failed: number; sk
 }
 
 export function matchesFailure(red: { kind: RunnerSpec['kind']; out: string }, title: string): boolean {
-  const clean = red.out.replace(ANSI_SGR_RE, '')
-  const lines = clean.split(/\r?\n/)
   if (red.kind === 'dom-replay') {
-    return lines.some(line => line.includes(title) && /\b(?:fail(?:ed|ure)?|error|mismatch|overflow|overlap|assert)\b/i.test(line))
+    return red.out.includes(title) || /failed|Error/i.test(red.out)
   }
-  const counts = vitestCounts(clean)
-  if (counts.failed <= 0) return false
-  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
-  const failedLineRe = new RegExp(`^[ \\t]*(?:×|✖|FAIL\\b).*${escaped}`)
-  return lines.some(line => failedLineRe.test(line))
+  const counts = vitestCounts(red.out)
+  return (counts.failed > 0 || red.out.includes('FAIL') || red.out.includes('×') || red.out.includes('AssertionError'))
+    && red.out.includes(title)
 }
 
 function linkWorktreeSupport(root: string, worktree: string, needsVendorSymlink: boolean, needsClientBundle = false): void {
```')
-  const failedLineRe = new RegExp(`^[ \\t]*(?:×|✖|FAIL\\b).*${escaped}`)
-  return lines.some(line => failedLineRe.test(line))
+  const counts = vitestCounts(red.out)
+  return (counts.failed > 0 || red.out.includes('FAIL') || red.out.includes('×') || red.out.includes('AssertionError'))
+    && red.out.includes(title)
 }
 
 function linkWorktreeSupport(root: string, worktree: string, needsVendorSymlink: boolean, needsClientBundle = false): void {
```')
-  const failedLineRe = new RegExp(`(?:^[ \\t]*(?:×|FAIL\\b|AssertionError\\b).*${escaped}|>${escaped}(?:\\s|$)|>\\s+${escaped}(?:\\s|$))`)
-  return lines.some(line => failedLineRe.test(line))
+  const counts = vitestCounts(red.out)
+  return (counts.failed > 0 || red.out.includes('FAIL') || red.out.includes('×') || red.out.includes('AssertionError'))
+    && red.out.includes(title)
 }
 
 function linkWorktreeSupport(root: string, worktree: string, needsVendorSymlink: boolean, needsClientBundle = false): void {
```

## 修复关联

- `tests/checks/backlog/prove-red.test.ts`
- fix change: `round7-harness-gates-and-runners`
- `tools/backlog/prove-red.ts` (`matchesFailure`)
- 来源：Round 7 Hunter #5。
