---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-research-markdown-table-escaping
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d17da5aa-1dd7-49ff-85da-fb5cfac40664
review_note: backlog:prove-red BUG-462 RED then GREEN; 10/10 research tests + verify:fast pass
---

# BUG-462: research.mjs writePlan 与 writeResults 未转义表格单元格中的 | 和换行符，导致生成的 Markdown 触发 G11 语法错误

## 症状

调用 `writePlan` 或 `writeResults`（`packages/bizsim-pack/src/lib/research.mjs`）写入研究计划或结果时，若 `urls[i].purpose` 或 `results[i].note` 中包含管道符 `|` 或换行符 `\n`（如 `"A | B competitor"` 或 `"Q1 | Q2\nInjected"`），生成的 `research/RESEARCH_PLAN.md` 与 `research/RESULTS.md` 表格直接被拆裂；用项目自身的 `parseDocument` 解析即报 `G11: table under document header row 1 has 3 cells, header has 2`（以及 `has 9 cells, header has 8`）结构错误。

## 根因

`packages/bizsim-pack/src/lib/research.mjs` 中 `writePlan` 和 `writeResults` 将字段直接字符串插值拼接进 Markdown 表格行（如 `| ${entry.url} | ${entry.purpose} |`、`row.note` 等所有列），既未转义 `|` 为 `\|`，也未将 `\r`/`\n` 规范化为空格（对比 `brief-render.mjs` 的 `cell()`）。trigger 为研究计划用途或来源备注中出现 `|` 或换行符，mechanism 为 Markdown 表格生成器未执行单元格转义，symptom 为自身生成的 Markdown 工件违反文档语法规则 G11。Adjacent boundary：不含特殊字符的正常 URL/备注的表格输出以及表头列定义不得改变；可通过对比传入 `'A | B'` 后 `parseDocument` 的 `documentTableIssues` 证伪。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import { writeResults } from "./packages/bizsim-pack/src/lib/research.mjs";
import { parseDocument } from "./packages/bizsim-pack/src/lib/document.mjs";
// 在任意初始化的 caseDir 上写入含 | 与 \n 的 note：
// writeResults(runDir, { schema: 1, results: [{ source_id: "S-1", url: "https://example.com", retrieved_at: "2026-12-01T00:00:00Z", sha256: "a".repeat(64), license: "public", freshness: "2026", quality: "high", note: "Q1 | Q2\nInjected" }] });
// parseDocument(fs.readFileSync(`${runDir}/research/RESULTS.md`, "utf8")).documentTableIssues
// => [{ rule: "G11", message: "table under document header row 1 has 9 cells, header has 8" }]
'
```

## 本该红的检查

`tests/` 对 `research.mjs` 的测试仅使用无 `|` / 换行的简单字符串，且未对生成的 `RESEARCH_PLAN.md` / `RESULTS.md` 回跑 `parseDocument` 检查 `documentTableIssues`。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 不并组: BUG-467（`calc` 域校验，不同契约）。

## 修好判据

- 永久回归: tests/lib/method/research.e2e.mjs :: writePlan and writeResults escape pipes and newlines inside markdown tables
- 边界保持绿色: 不含特殊字符的正常 URL、备注与 `RESEARCH_PLAN.md` / `RESULTS.md` 表头格式保持不变，且 `sources` 门禁继续通过。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="writePlan and writeResults escape pipes and newlines inside markdown tables" tests/lib/method/research.e2e.mjs` -> `AssertionError [ERR_ASSERTION]` (`G11`, `G12`)
- 后绿: 同一命令 -> pass (`10/10` pass in `tests/lib/method/research.e2e.mjs`)
- 变异: `pnpm backlog:prove-red BUG-462-research-markdown-tables-unescaped-pipe-newline`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/research.mjs
+++ b/packages/bizsim-pack/src/lib/research.mjs
@@ -20,14 +20,6 @@ function writeJson(runDir, relFile, data) {
   writeAtomic(runDir, relFile, `${JSON.stringify(data, null, 2)}\n`);
 }
 
-function escapeMdCell(value) {
-  return String(value ?? '').replaceAll('\\', '\\\\').replaceAll('|', '\\|').replaceAll(/[\r\n]+/g, ' ');
-}
-
-function tableRow(cells) {
-  return `| ${cells.map(escapeMdCell).join(' | ')} |`;
-}
-
 export function readPlan(runDir) {
   return readJson(runDir, PLAN_FILE);
 }
@@ -46,7 +38,7 @@ export function writePlan(runDir, plan) {
     '',
     '| url | purpose |',
     '|---|---|',
-    ...(plan.urls ?? []).map((entry) => tableRow([entry.url, entry.purpose])),
+    ...(plan.urls ?? []).map((entry) => `| ${entry.url} | ${entry.purpose} |`),
     '',
     `Limits: ${JSON.stringify(plan.limits ?? {})}`,
     '',
@@ -88,7 +80,7 @@ export function writeResults(runDir, data) {
     '',
     '| source_id | url | retrieved_at | sha256 | license | freshness | quality | note |',
     '|---|---|---|---|---|---|---|---|',
-    ...(data.results ?? []).map((row) => tableRow([row.source_id, row.url, row.retrieved_at, row.sha256, row.license, row.freshness, row.quality, row.note ?? ''])),
+    ...(data.results ?? []).map((row) => `| ${row.source_id} | ${row.url} | ${row.retrieved_at} | ${row.sha256} | ${row.license} | ${row.freshness} | ${row.quality} | ${row.note ?? ''} |`),
     '',
   ];
   writeAtomic(runDir, 'research/RESULTS.md', lines.join('\n'));
@@ -103,5 +95,5 @@ export function writeSources(runDir, data) {
 }
 
 function sourceRow(source) {
-  return tableRow([source.source_id, source.kind, source.locator, source.owner, source.sha256, source.readiness, source.sensitivity, source.note ?? '']);
+  return `| ${source.source_id} | ${source.kind} | ${source.locator} | ${source.owner} | ${source.sha256} | ${source.readiness} | ${source.sensitivity} | ${source.note ?? ''} |`;
 }
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/research.mjs` (`escapeMdCell` + `tableRow` 统一应用于 `writePlan`、`writeResults`、`sourceRow`)
- 回归测试: `tests/lib/method/research.e2e.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-research-markdown-table-escaping/` (commit `6df20a10`)
- 同类位置检查: `packages/bizsim-pack/src/lib/ledger.mjs` 和 `packages/bizsim-pack/src/lib/brief-render.mjs` 已有 `cell()` 转义；`updateSourceReadiness` 从 `splitRow` 读取已转义单元格故保持 `lines[i]` 不重复转义。
