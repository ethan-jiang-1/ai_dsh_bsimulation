---
status: 已修
opened: 2026-12-22
severity: P2
source: contract
fix: 2026-12-22-placeholder-field-semantics
family: placeholder-field-semantics
review: agent
reviewed: 2026-12-22
reviewer: subagent:review-placeholders
review_note: Independent blocker-only review APPROVED; backlog:prove-red for the scenario Driver Tree regression RED then GREEN.
---

# BUG-962: Scenario gate accepts TBD as a driver formula

## 症状

真实 seeded quick_review 的 `scenarios/SCENARIOS.md` `## Driver Tree` 中，把一个本来合法的 driver 的 `formula` 单元格改成 `TBD`，实际 `runGate(runDir,'scenario')` 返回 `ok:true, errors:[]`。空公式 `""` 被 gate 正确拒绝为 `driver D1 has no formula`，具有真实公式的正控通过；把同一节点改成无 B-* 依据、未知 B-999 的负控也都会失败。因此缺口是公式单元格只判空，没有拒绝占位文本。

违反 [Scenario 合同：Every driver SHALL cite a `B-*` reference and formula，且缺失 drivers 或 placeholders 须让 scenario gate 失败](../../openspec/specs/artifacts/scenarios/spec.md#L9-L25)。`TBD` 不是该 driver 的公式，产品却把带占位公式的 matrix 标为 PASS；不是声称任何具体数值被错误计算或模型已运行。

## 根因

`lib/methods/what-if.ts` 的 `checkDriverTree` 只做 `if (!row[formulaCol])` 的 truthy 检查；`TBD`、`TODO` 或其它占位文本是非空字符串，因而通过。同模块其它 gate 已使用共享占位谓词针对普通字段；driver 的 formula 没有同样执行。该函数对 input_basis_refs 做 B-* 存在性和 knownBasis 检查，反而证明场景对象本身装载正确，问题不是 input basis 或表格 parser 失效。

边界：真实公式（如 `D2 x 10`）和带简要说明的公式仍应通过；完全缺失公式继续失败；input_basis_refs 的 B-001 有效和 B-999 未知对照保持。此处是公式字段的非空冒充有效，不是要求验证公式表达式可计算（公式语义由方法自身定义）。另探针还见 derived Markdown 的额外未知 basis refs 等，另行研判，不并入此卡。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。探针用真实 `initRun(quick_review)`、frame/Basis/Scenarios 合法 seeded fixtures，逐次只改 `Driver Tree` 一个单元格并调用真实 `runGate(dir,'scenario')`：

```sh
pnpm exec tsx runtime/tmp/round4-hunt/grammar-gates/scenario-pass2-probe.ts
```

`runtime/tmp/round4-hunt/grammar-gates/scenario-pass2-probe.log` 与 `runtime/tmp/round4-hunt/grammar-gates/lead-scenario-pass2.log`：

```text
baseline                                       ok=true
base trigger "TBD"                             ok=false "scenario base has no trigger"
driver formula ""                              ok=false "driver D1 has no formula"
driver formula "D2 x 10"                       ok=true
driver formula "D2 x 10 (see B-001)"           ok=true
driver formula "TBD"                           ok=true, errors=[]
driver D1 input_basis_refs "B-999"             ok=false "cites unknown basis id B-999"
```

见证与正负控都是实际 gate 输出，fixtures 仅在系统临时目录；未改 product/真实 case。没有运行 model LLM 或声称 scenarios 比真实模型更有效。

## 本该红的检查

**缺失检查面：断言**。现有 scenario tests 覆盖 driver 空 formula、缺 B-*、未知 basis，但只有空串和占位 trigger 的反例，没有把 TBD 等占位文本放入 formula 单元格。回归应要求 `TBD`、`TODO`、`待定` 等非具体公式失败（或先明确哪些公式允许），并保留真实公式、含说明的真实公式、空 formula、B-* 存在性对照。

## 修复编组

- 编组: cluster
- 共同契约: 必填语义字段必须验证实际值；占位文本或只有标签没有内容不得当作已填写。
- 同组: BUG-951, BUG-952, BUG-956, BUG-962
- 不并组: BUG-954 是 ingest 列截断；BUG-953/960/961 是引用解析与文件种类，BUG-957 是 Coverage 路由闭集。

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `scenario Driver Tree rejects placeholder formulas`
- boundary：空 formula 原诊断、真实公式正控、baseline 及 B-* 存在性既有测试保持；不改变语义公式校验。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "scenario Driver Tree rejects placeholder formulas" tests/lib/gates/round4-field-semantics.spec.ts`（修复前/反向补丁）→ formula `TBD` 被接受；见 `runtime/logs/remediation-placeholder-red.log`。
- 后绿: 同一标题命令 → 1 passed / 3 skipped；完整文件 4 passed、test:spec 1699 passed、test:e2e 644 passed。
- 变异: `pnpm backlog:prove-red BUG-962-scenario-driver-formula-tbd-passes` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/methods/what-if.ts a/packages/bizsim-pack/src/lib/methods/what-if.ts
--- b/packages/bizsim-pack/src/lib/methods/what-if.ts
+++ a/packages/bizsim-pack/src/lib/methods/what-if.ts
@@ -15,7 +15,6 @@ import {
   type ComputeMetricResult,
 } from '../calc.ts'
 import { stateSchemaVersion } from '../compat.ts'
-import { isPlaceholderText } from '../document.ts'
 import type { GateCheckResult } from '../gates/read-state.ts'
 import { columnIndex, sectionContentLines, sectionTable } from '../md.ts'
 import { caseFiles, describeArtifactProblem, readJsonObject } from '../read.ts'
@@ -279,7 +278,7 @@ function checkDriverTree(text: string, errors: string[], knownBasis: ReadonlySet
   if (rows.length === 0) errors.push('Driver Tree has no driver rows')
   for (const row of rows) {
     const name = idCol >= 0 && row[idCol] ? row[idCol] : '?'
-    if (isPlaceholderText(row[formulaCol])) errors.push(`driver ${name} has no formula`)
+    if (!row[formulaCol]) errors.push(`driver ${name} has no formula`)
     if (!/B-\d+/.test(row[refsCol] ?? '')) errors.push(`driver ${name} has no B-* basis ref`)
     for (const ref of (row[refsCol] ?? '').match(/B-\d+/g) ?? []) {
       if (knownBasis !== null && !knownBasis.has(ref)) errors.push(`driver ${name} cites unknown basis id ${ref}`)
```

## 修复关联

- fix change: `2026-12-22-placeholder-field-semantics`。`packages/bizsim-pack/src/lib/methods/what-if.ts` 的 `checkDriverTree`（复用 `packages/bizsim-pack/src/lib/document.ts` 的共享 placeholder 谓词）、`openspec/specs/artifacts/scenarios/spec.md`。其它 Driver Tree 字段如 trigger 的占位既有检查保持，不以本卡另计。
