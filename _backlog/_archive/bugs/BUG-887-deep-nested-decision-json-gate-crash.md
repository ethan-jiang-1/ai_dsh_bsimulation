---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-887-deep-nested-decision-json-gate-crash RED then GREEN
---

# BUG-887: deeply nested DECISION.json makes brief and final gate crash with a stack overflow

## 症状

在合法 reviewed case 的 assessment/DECISION.json 里加一个 20,000 层嵌套的额外字段后：

```text
runGate('all') crashed rows: ["brief: gate crashed: Maximum call stack size exceeded",
                              "final: gate crashed: Maximum call stack size exceeded"]
```

违反 gates spec「SHALL NOT surface … a `gate crashed:` prefix」。

## 根因

`brief-core.ts` 的 `checkScalarLines` / `validatePlaceholders` 递归遍历 JSON；`withoutBriefDigest` 在 final 的 `briefDigest` 路径里同样递归。`RangeError: Maximum call stack size exceeded` 不是 GrammarError/ArtifactReadError，`checkBrief`/`checkFinal` 的 catch 不接，`evaluateGate` 落到 `gate crashed:`。hostile-artifact 矩阵没有深嵌套形状。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F5 段）

## 本该红的检查

JSON fuzz/矩阵只覆盖 wrong types/null，没有深嵌套（stack overflow）形状，也没有「任何 gate 结果不含 gate crashed」的断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/gates/round2-gate-totality.spec.ts :: `a deeply nested DECISION.json is contained gate data`
- 必须保持：正常 DECISION.json 的 brief/final 判定。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "a deeply nested DECISION.json is contained gate data" tests/lib/gates/round2-gate-totality.spec.ts` -> `pnpm exec vitest run --config vitest.config.ts -t "a deeply nested DECISION.json is contained gate data" tests/lib/gates/round2-gate-totality.spec.ts` -> runGate all surfaced brief/final gate crashed: Maximum call stack size exceeded
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-887-deep-nested-decision-json-gate-crash` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/brief-core.ts a/packages/bizsim-pack/src/lib/brief-core.ts
index 209662a9..218fe1e0 100644
--- b/packages/bizsim-pack/src/lib/brief-core.ts
+++ a/packages/bizsim-pack/src/lib/brief-core.ts
@@ -159,5 +159,2 @@ const INLINE_PLACEHOLDER = [
   /^Cited\s+[A-Z]+-\d+\.?$/i,
-  // checkBrief.isPlaceholderLine rejects rendered `- pending: ...` option
-  // lines; the writer must refuse the same value before rendering (BUG-884).
-  /^\(?pending\s*:/i,
 ]
@@ -201,18 +198,2 @@ export function briefDigest(runDir: string, brief: unknown): string {
 
-/** Bound JSON nesting so recursive brief validation never overflows the stack. */
-function exceedsJsonDepth(value: unknown, max = 64): boolean {
-  const stack: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }]
-  while (stack.length > 0) {
-    const current = stack.pop()
-    if (!current) break
-    if (current.depth > max) return true
-    if (Array.isArray(current.value)) {
-      for (const item of current.value) stack.push({ value: item, depth: current.depth + 1 })
-    } else if (isRecord(current.value)) {
-      for (const item of Object.values(current.value)) stack.push({ value: item, depth: current.depth + 1 })
-    }
-  }
-  return false
-}
-
 export function readBrief(runDir: string): { brief: DecisionBrief | null; text: string | null } {
@@ -226,5 +207,2 @@ export function readBrief(runDir: string): { brief: DecisionBrief | null; text:
   if (!isRecord(brief)) throw new Error('assessment/DECISION.json must contain a JSON object')
-  if (exceedsJsonDepth(brief)) {
-    throw Object.assign(new Error('assessment/DECISION.json nesting depth exceeds 64'), { code: 'EINVAL', syscall: 'read' })
-  }
   return { brief, text: rawText }
```

## 修复关联

- `packages/bizsim-pack/src/lib/brief-core.ts`（`checkScalarLines` / `validatePlaceholders` / `withoutBriefDigest`）
- `packages/bizsim-pack/src/lib/gates/brief.ts` / `final.ts`（catch 分类）
- 契约：`openspec/specs/run/gates/spec.md`
