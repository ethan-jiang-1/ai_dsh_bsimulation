---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-state-owner-parity
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1004-digest-key-order-and-swallowed-grammar-error: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1004: digest.ts canonicalLedger is JSON key-order sensitive and canonicalBasisText swallows GrammarError

## 症状

1. 仅重排 `basis/sources.json` 中对象字段的顺序（语义完全相同）会改变 `basisDigest(runDir)` 的返回值，导致冻结期后的 `basis_digest` 校验误报变更。
2. 当 `basis/BASIS.md` 的 `## Sources` 节包含第二张 Markdown 表格（触发语法错误）时，`basisDigest(runDir)` 静默吞掉 `GrammarError` 并返回一个未规范化的哈希，而不是显式失败。

## 根因

Trigger → mechanism → symptom：
- `canonicalLedger`（`packages/bizsim-pack/src/lib/digest.ts`）使用普通 `JSON.stringify({ schema: data.schema, sources })`，未使用仓库已有的确定性序列化器 `stableStringify`（`packages/bizsim-pack/src/shared/contracts.ts`）。
- `canonicalBasisText`（`packages/bizsim-pack/src/lib/digest.ts`）用 bare `catch { return text }` 吞掉了 `tableOf(findSection(doc, 'Sources'))` 抛出的 `GrammarError`，在文档违反语法时仍静默产出 digest。

Owner：`packages/bizsim-pack/src/lib/digest.ts`（`canonicalLedger`、`canonicalBasisText`、`basisDigest`）。

Boundary：
- 仅在 `basis_digest_version: 2`（或按兼容规则保留 v1 已冻结哈希兼容）下规范化，避免误伤历史 v1 已冻结案件；`readiness`/`reviewed_by` 字段变更继续不改变 digest。
- 没有 `## Sources` 节或没有表格的合法文档仍按原样计算 digest，不抛错。

## 复现

在隔离临时目录用真实 `initRun` 创建案件，写入合法 `basis/basis.json`、`basis/BASIS.md` 和 `basis/sources.json`（`laneC-repro.ts` C-8 & C-8c）：
1. 保持字段值完全不变，仅反转 `sources.json` 中单条 source 对象的键顺序，对比前后 `basisDigest(runDir)`。
2. 在 `basis/BASIS.md` 的 `## Sources` 节末尾追加第二张表格 `| a | b |\n|---|---|\n| 1 | 2 |`，调用 `basisDigest(runDir)`。

观察输出：

```text
C-8 OBSERVED: {
  readinessHeaderCaseChangedDigest: false,
  sourcesKeyReorderChangedDigest: true
}
C-8c OBSERVED (second table in ## Sources silently swallowed): { returnedDigest: '7301bffe0b0b' }
```

预期输出：
- 键顺序重排不改变 canonical digest（`sourcesKeyReorderChangedDigest: false`）。
- `## Sources` 存在第二张表格等语法错误时，`basisDigest` 应显式抛出 `GrammarError` / 数据错误，而不是静默返回未规范化哈希。

## 本该红的检查

**缺失检查面：断言/语法负控**。`tests/lib/run/round1-protocol-evidence.spec.ts` 覆盖了 `BASIS.md` 列重排，未覆盖 `sources.json` 对象键重排与 `## Sources` 双表 `GrammarError`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/run/round1-protocol-evidence.spec.ts` :: `basisDigest ignores sources.json key order and refuses malformed Sources tables`
- boundary：`readiness` 与 `reviewed_by` 变更仍不改变 `basisDigest`；无 `## Sources` 表时行为保持不变。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/run/round1-protocol-evidence.spec.ts -t "basisDigest ignores sources.json key order and refuses malformed Sources tables"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/run/round1-protocol-evidence.spec.ts -t "basisDigest ignores sources.json key order and refuses malformed Sources tables"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1004-digest-key-order-and-swallowed-grammar-error` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/digest.ts a/packages/bizsim-pack/src/lib/digest.ts
index f6c6f1d2..8c07a2f6 100644
--- b/packages/bizsim-pack/src/lib/digest.ts
+++ a/packages/bizsim-pack/src/lib/digest.ts
@@ -1,5 +1,5 @@
 import path from 'node:path'
-import { findSection, parseDocument, splitRow, tableOf } from './document.ts'
+import { findSection, parseDocument, splitRow, tableOf, type DocumentTable } from './document.ts'
 import { readState, sha256 } from './state.ts'
 import {
   caseFiles,
@@ -9,7 +9,6 @@ import {
   readJsonObject,
   readTextResult,
 } from './read.ts'
-import { stableStringify } from '../shared/contracts.ts'
 import { isRecord } from './value.ts'
 
 /** A malformed or unreadable Basis digest input is gate data, not a crash. */
@@ -41,7 +40,7 @@ function canonicalLedger(text: string): string {
     delete identity.reviewed_by
     return identity
   })
-  return stableStringify({ schema: data.schema, sources })
+  return JSON.stringify({ schema: data.schema, sources })
 }
 
 /**
@@ -51,7 +50,12 @@ function canonicalLedger(text: string): string {
  */
 function canonicalBasisText(text: string, version = 1): string {
   const doc = parseDocument(text)
-  const table = tableOf(findSection(doc, 'Sources'))
+  let table: DocumentTable | null = null
+  try {
+    table = tableOf(findSection(doc, 'Sources'))
+  } catch {
+    return text
+  }
   if (!table) return text
   const lines = [...doc.lines]
   const readinessIndex = version >= 2 ? table.headers.indexOf('readiness') : -1
```

## 修复关联

- `packages/bizsim-pack/src/lib/digest.ts`（`canonicalLedger`、`canonicalBasisText`、`basisDigest`）
- `packages/bizsim-pack/src/shared/contracts.ts`（`stableStringify`）
- `tests/lib/run/round1-protocol-evidence.spec.ts`
