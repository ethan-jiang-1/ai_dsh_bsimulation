---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-gate-column-lookup
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-975-basis-hardcoded-id-column-zero: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-975: `basis.ts` hardcodes `basis_id` at column 0 in cross-table parity check

## 症状

在 `basis/BASIS.md` 的 `## Basis Items` 表中合法重排列顺序（将 `basis_id` 与 `role` 互换）后，`runGate(runDir, 'basis')` 误报 `B-001 is missing from the Markdown tables`。

## 根因

`packages/bizsim-pack/src/lib/gates/basis.ts` 的 `checkBasisInner` 在主表循环中已按表头名称正确解析 `basis_id` 并收集到 `markdownIds`；但跨表一致性检查却调用 `registerRows(parseDocument(text), /^B-\d+$/).map(cells => cells[0] ?? '')`，硬编码了 `cells[0]` 为 `basis_id`，忽略了表头列位置。

Boundary：规范列顺序下跨表（例如冲突表）对 `B-*` 的检查必须继续生效。

## 复现

在一个正常通过 `basis` 门禁的 case 上：
- 重排前（`| basis_id | role | ...`）：`runGate(dir, 'basis')` → `ok=true, errors=[]`
- 将 `## Basis Items` 表头与数据行的第 0 列、第 1 列互换（`| role | basis_id | ...`）：
  `runGate(dir, 'basis')` → 观察：`ok=false, errors=["B-001 is missing from the Markdown tables"]`（预期：`ok=true`）

## 本该红的检查

现有 `basis` 测试未覆盖重排 `## Basis Items` 列顺序的场景。

## 修复编组

- 编组: cluster
- 共同契约: 所有读取 Markdown 登记表/台账表的 gate 与 readiness 计算必须按表头名称解析列索引，禁止硬编码列位置。
- 同组: `BUG-971`, `BUG-975`

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `basis gate accepts reordered Basis Items columns`

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/gates/round4-field-semantics.spec.ts -t "basis gate accepts reordered Basis Items columns"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/gates/round4-field-semantics.spec.ts -t "basis gate accepts reordered Basis Items columns"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-975-basis-hardcoded-id-column-zero` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/basis.ts a/packages/bizsim-pack/src/lib/gates/basis.ts
index 93c2be84..0a11cf63 100644
--- b/packages/bizsim-pack/src/lib/gates/basis.ts
+++ a/packages/bizsim-pack/src/lib/gates/basis.ts
@@ -255,12 +255,8 @@ function checkBasisInner(runDir: string): GateCheckResult {
   }
 
   // A conflict register may be a second human table; the id must still be a
-  // full basis.json item, so cross-check against header-resolved Basis Items ids
-  // plus every other table row carrying a B-* id.
-  const allMarkdownIds = new Set(markdownIds)
-  for (const cells of registerRows(parseDocument(text), /^B-\d+$/)) {
-    if (cells[0]) allMarkdownIds.add(cells[0])
-  }
+  // full basis.json item, so cross-check against every table row in the file.
+  const allMarkdownIds = new Set(registerRows(parseDocument(text), /^B-\d+$/).map(cells => cells[0] ?? ''))
 
   const { jsonIds, jsonItems } = checkJsonView(runDir, errors, frame, requireFrame)
 
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/basis.ts` (`checkBasisInner`)
- `packages/bizsim-pack/src/lib/document.ts` (`registerRows`, `registerTable`)
