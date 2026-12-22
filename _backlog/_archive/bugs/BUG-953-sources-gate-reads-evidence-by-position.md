---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-round4-contract-truth-remediation
family: round4-contract-truth
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-mega
review_note: pnpm backlog:prove-red BUG-953-sources-gate-reads-evidence-by-position → RED then GREEN（反向补丁见下）。
---

# BUG-953: Sources gate misses unknown evidence SRC after legal column reorder

## 症状

相同的合法 `D-001` 记录，表头按名字重排成 `evidence_refs` 在第 3 列、`basis_refs` 在第 4 列。在该 evidence cell 填不存在的 `SRC-999` 后，实际 `runGate(runDir,'sources')` 返回 `ok:true, errors:[]`，而 `assessment` gate 仍正确报 `D-001 evidence SRC-999 is not in basis/sources.json`。按默认列顺序或把 `evidence_refs` 放回位置 4 时，`sources` gate 正确拒绝同一无效引用。重排后的有效 `SRC-1` 正控通过。

违反 [sources 合同：每个 `D-*` evidence 单元格里的 `SRC-*` token 必须解析到 `basis/sources.json` 已知值](../../openspec/specs/artifacts/basis/spec.md#L44-L50)。本合同按字段语义判定，没规定列必须处于固定序号；assessment 的同表读取按表头解析并接受该表。因此这是 sources gate 自身漏报，不是重复的 assessment 缺陷。

## 根因

`gates/sources.ts` 的 `checkDecisionRefs` 用 `registerRows` 取得每行数组后直接把 `cells[3]` 当作 evidence cell；而 `gates/assessment.ts` 的 `checkSettlement` 用 `registerColumn` 按表头名称查找 `evidence_refs` 等九列。重排后 sources 实际检验的是第 4 列的 `basis_refs`，没有看到 evidence 中的 `SRC-999`；有效 SRC-1 那个 scenario 两者都绿，说明表头解析本身被接受。

边界：默认顺序的未知 SRC 必须仍失败，重排但全有效的行必须仍通过。只修 assessment 也无用（它已正确识别），也不能要求用户维持固定列序来替代按名解析。此缺陷只导致 `sources` gate 错误给出 PASS；本卡的实测 `assessment` 同时失败且本探针未直接调用 `advance`，因此不声称此输入已经通过整条 advance 或已成功发布，也不把同一机制拆成多个缺陷。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针用真实 `initRun(quick_review)`、`writeFrame`、`writeBasis`、`writeAssessment` 建隔离 case，再仅把 `assessment/DECISIONS.md` 的九个同名表头重排并保持行数据字段匹配。三种场景都调用真实 `checkSources`、`checkAssessment` 与公开 `runGate(...,'sources')`：

```sh
node --import tsx runtime/tmp/round4-hunt/readers2/probe-decision-column-order.ts
```

`runtime/tmp/round4-hunt/readers2/probe-decision-column-order.ts`、`runtime/tmp/round4-hunt/readers2/probe-decision-column-order.out.txt` 与 `runtime/tmp/round4-hunt/readers2/lead-recheck.log` 一致：

```text
A default order, evidence SRC-999         sources.ok=false ("D-001 evidence cites SRC-999..."), assessment.ok=false
B reordered,      evidence SRC-1           sources.ok=true, assessment.ok=true
C reordered,      evidence SRC-999         sources.ok=true [], publicGateSourcesOk=true, assessment.ok=false
```

探针不保留 fixture，只有上述运行结果；仅写系统临时目录。表头重排是合法的已由 assessment 接受的正控，不依赖破坏 Markdown 表格或跳过 gate 的构造。

## 本该红的检查

**缺失检查面：断言／覆盖**。sources 测试覆盖默认列序的未知 token、无 SRC 的文本与 JSON 来源视图，却未测同一合法表头重排后未知 SRC 的解析；而历史 `BUG-757` 已修过其它消费者按 D-* 列位置取字段的问题，此处 `checkDecisionRefs` 是漏掉的同类消费者。回归应只重排具名表头并同时调用 sources 与 assessment，断言两者一致拒绝坏 SRC、同时接受重排的合法记录，不能只比对 helper 输出。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `sources gate reads D-* evidence_refs by header after column reorder`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖，修复不改变已接受输入。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/gates/round4-field-semantics.spec.ts` :: `sources gate reads D-* evidence_refs by header after column reorder` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过；类型检查与受影响套件通过。
- 变异: `pnpm backlog:prove-red BUG-953-sources-gate-reads-evidence-by-position` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/sources.ts a/packages/bizsim-pack/src/lib/gates/sources.ts
index 6128ed9f..84516cdf 100644
--- b/packages/bizsim-pack/src/lib/gates/sources.ts
+++ a/packages/bizsim-pack/src/lib/gates/sources.ts
@@ -2,7 +2,7 @@ import path from 'node:path'
 import { gateData } from './gate-data.ts'
 import { caseFiles, readJsonObject } from '../read.ts'
 import { hasSectionContent, sectionTable } from '../md.ts'
-import { parseDocument, registerColumn, registerTable } from '../document.ts'
+import { parseDocument, registerRows } from '../document.ts'
 import type { RunState } from '../state.ts'
 import { asText, isRecord } from '../value.ts'
 import { readVersionedGateState, type GateCheckResult } from './read-state.ts'
@@ -35,7 +35,7 @@ function unescapeMdCell(text: string): string {
 
 const SOURCE_COLUMNS = ['source_id', 'kind', 'locator', 'owner', 'sha256', 'readiness', 'sensitivity'] as const
 const COVERAGE_COLUMNS = ['item', 'requirement', 'state', 'route'] as const
-const COVERAGE_ROUTES = /^(?:human_now|hard_stop|research_batch|revisit:\s*\d{4}-\d{2}-\d{2})$/i
+const COVERAGE_ROUTES = /^(human_now|hard_stop|research_batch|revisit:)/i
 
 function tokens(value: unknown): string[] {
   return asText(value)
@@ -295,13 +295,9 @@ function checkDecisionRefs(runDir: string, ids: ReadonlySet<string>, errors: str
   const files = caseFiles(runDir)
   const file = path.join(runDir, 'assessment/DECISIONS.md')
   if (!files.exists(file)) return
-  const table = registerTable(parseDocument(files.read(file)))
-  if (!table) return
-  const evidenceCol = registerColumn(table.headers, 'evidence_refs')
-  if (evidenceCol < 0) return
-  for (const cells of table.data.filter(row => /^D-\d+$/.test((row[0] ?? '').trim()))) {
-    const id = cells[0]?.trim() ?? ''
-    const evidence = cells[evidenceCol] ?? ''
+  for (const cells of registerRows(parseDocument(files.read(file)), /^D-\d+$/)) {
+    const id = cells[0] ?? ''
+    const evidence = cells[3] ?? ''
     for (const token of sourceTokens(evidence)) {
       if (!ids.has(token)) errors.push(`${id} evidence cites ${token}, which is not in basis/sources.json`)
     }
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/sources.ts` 的 `checkDecisionRefs`，对照同域 `packages/bizsim-pack/src/lib/gates/assessment.ts` 的 `registerColumn`；复核其它 `registerRows` 消费方／`D-*` 表解析并复用按表头定位。没有 fix change。
