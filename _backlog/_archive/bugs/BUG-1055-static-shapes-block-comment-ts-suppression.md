---
status: 已修
opened: 2026-12-23
severity: P1
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
review: agent
reviewed: 2026-12-23
reviewer: subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
review_note: pnpm backlog:prove-red BUG-1055-static-shapes-block-comment-ts-suppression -> RED (Expected values to be strictly equal) / GREEN (tests/checks/gates/static-shapes.test.ts :: static-shapes rejects block-comment ts-ignore, ts-expect-error, and ts-nocheck suppressions); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
---

# BUG-1055: static-shapes FORBIDDEN_SUPPRESSION misses block-comment @ts-ignore and @ts-expect-error honored by tsc

## 症状

`checks/gates/static-shapes.ts` (`FORBIDDEN_SUPPRESSION`) bans inline TypeScript suppression directives. However, block-comment `/* @ts-ignore */` and `/** @ts-expect-error */` pass both `FORBIDDEN_SUPPRESSION` and `tsc` — silently suppressing real `TS2322` type errors.

## 根因

`FORBIDDEN_SUPPRESSION` only matches single-line `\/\/\s*@ts-(?:ignore|expect-error|nocheck)\b` comments, omitting block comments (`/* ... */`, `/** ... */`, and JSX `{/* ... */}`). TypeScript itself honors `/* @ts-ignore */` and `/** @ts-expect-error */` directives.

Boundary: prose mentioning `@ts-ignore` inside ordinary string literals or doc examples without directive syntax should be handled thoughtfully, while any comment directive honored by `tsc` (`//`, `/*`, `/**`, `{/*`) must be rejected.

## 复现

Run `checkStaticShapes(tmp, { files: ['packages/bizsim-pack/src/a.ts','packages/bizsim-pack/src/b.ts','packages/bizsim-pack/src/c.ts','packages/bizsim-pack/src/d.ts'], types: [] })` where:
- `a.ts`: `/* @ts-ignore */\nexport const x: number = "oops"\n`
- `b.ts`: `/** @ts-expect-error */\nexport const y: number = "oops"\n`
- `c.ts`: `/* @ts-nocheck */\nexport const z: number = "oops"\n`
- `d.ts`: `/* @ts-ignore */\nexport const ok: number = 1\n`

Observed output:
```json
{"ok":false,"errors":["[strict] packages/bizsim-pack/src/c.ts(2,14): error TS2322: Type 'string' is not assignable to type 'number'."]}
```

`a.ts`, `b.ts`, and `d.ts` all silently passed both `FORBIDDEN_SUPPRESSION` and `tsc`.

Expected output: `static-shapes` rejects `a.ts`, `b.ts`, `c.ts`, and `d.ts` with `forbidden type/lint suppression`.

## 本该红的检查

检查面：静态抑制指令门禁（语法覆盖）。`static-shapes` 已有 `FORBIDDEN_SUPPRESSION` 对 `eslint-disable`/`oxlint-disable`/`v8 ignore` 同时匹配 `//` 与 `/*`，但唯独对 `@ts-*` 漏掉了块注释形式。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/static-shapes.test.ts :: static-shapes rejects block-comment ts-ignore, ts-expect-error, and ts-nocheck suppressions
- 必须保持：`M33`（`--strictNullChecks` ratchet）单点匹配不受影响；既有合法代码与注释保持绿色。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/gates/static-shapes.test.ts :: static-shapes rejects block-comment ts-ignore, ts-expect-error, and ts-nocheck suppressions` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1055-static-shapes-block-comment-ts-suppression`（反向补丁见下）。

```diff
diff --git b/checks/gates/static-shapes.ts a/checks/gates/static-shapes.ts
index 8712ffa6..c24226a2 100644
--- b/checks/gates/static-shapes.ts
+++ a/checks/gates/static-shapes.ts
@@ -153,7 +153,7 @@ function runTscAsync(
  */
 const FORBIDDEN_SUPPRESSION = new RegExp(
   [
-    String.raw`(?:\/\/|\/\*\*?)\s*@ts-(?:ignore|expect-error|nocheck)\b`,
+    String.raw`\/\/\s*@ts-(?:ignore|expect-error|nocheck)\b`,
     String.raw`\/\*\s*eslint-disable\b`,
     String.raw`\/\/\s*eslint-disable(?:-next-line|-line)?\b`,
     String.raw`\/\*\s*oxlint-disable\b`,
```

## 修复关联

- `checks/gates/static-shapes.ts`
