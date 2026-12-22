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
review_note: pnpm backlog:prove-red BUG-954-ingest-columns-truncated-without-note → RED then GREEN（反向补丁见下）。
---

# BUG-954: CSV and XLSX ingest silently drop columns after 64

## 症状

一个含 65 个命名列的合法 CSV 或 XLSX 被真实 folder ingest 转成 `extracted/*.md` 后，第 65 列 `COL65_MARKER` 在提取文本中消失。再检查 `manifest.json` 的转换记录、警告、`truncated` 字段及提取文件的截断注记，全部没有说列被丢弃。64 列对照完整保留 `COL64_MARKER`。给 65 列 CSV 同时放 250 行时，才会出现“Truncated to first 200 rows”的注记及 `truncated:true`，但该注记只解释行数，仍不提第 65 列；65 列 XLSX 仍无任何注记／flag。

违反 [可读电子表格须转换为提取文本与有界 BP 的总合同](../../openspec/specs/run/lifecycle/spec.md#L112) 以及其下已接受的 Round 3 parser-bound 契约：**每个 untrusted decoder bounded、对 well-formed 输入无损，截断必须显式记录**（[proposal](../../openspec/changes/archive/2026-12-21-round3-untrusted-parser-bounds/proposal.md#L7-L25)、[design 的 CSV/文本边界行](../../openspec/changes/archive/2026-12-21-round3-untrusted-parser-bounds/design.md#L53)）。同一轮已修的 `BUG-936` 只记录了行维度，这次遗漏的是列维度。原始文件保留在 raw/ 不等同于从 Lead 实际读取的提取文本中静默删列有告知。

## 根因

两条转换路径各自硬性裁掉了超出列数的单元格，而截断状态只由行截断设置：

- CSV/TSV 的 `convertFolderSpreadsheetBuffer` 把表宽计算成 `Math.min(64, max row length)`，再只按该宽度铺格；`parseDelimitedTextRows` 返回的 `truncated` 只取决于行数上限。因此多出的 header 和数据列既不在 Markdown，也不在注记/manifest。
- XLSX/XLSM 的 `extractXlsxMarkdown` 遍历单元格时对 `col >= XLSX_MAX_COLS` 直接 `continue`，返回的 `truncated` 仅反映行数上限；`convertFolderSpreadsheetBuffer` 也只把该值放进提取注记与 manifest 记录。

边界：64 列输入和少量行必须继续无损、转换成功；行数 200 的上限与已有 note/flag 保持；bounded 解析可继续限流，但不能让合法文档唯一超标维度的数据静默消失。JSON 原始工作表/输入仍未被改写；缺陷是实际给 Lead 阅读的 `extracted/*.md` 和机器记录不提列截断。不把单纯性能上限或保留 raw 的策略当 bug。

## 复现

2026-12-22、`0fe378a5`、Node `v24.23.0`。在隔离临时输入目录生成一份叙述 Markdown、合法 CSV 和由真实 XLSX 库标准写出的一份 65 列表；调用真实 `ingestToInbox` 后读取 `manifest.json`、转换的 `extracted/*.md` 与直接 `extractXlsxMarkdown` 结果：

```sh
node --import tsx runtime/tmp/round4-hunt/readers2/probe-column-truncation.ts
```

主要实跑结果（`runtime/tmp/round4-hunt/readers2/probe-column-truncation.out.txt`、`runtime/tmp/round4-hunt/readers2/lead-column-truncation.log` 一致）：

```text
cols64-control   CSV marker retained, XLSX marker retained; header=64; no truncation note; manifestTruncated=null
cols65-probe     CSV marker LOST, XLSX marker LOST; header=64; no truncation note; manifestTruncated=null; warnings=[]
cols65-rows250   CSV row note/flag=true but COL65 still LOST; XLSX no note/flag
```

`probe-column-truncation.ts` 的 64 列正控、65 列实际丢失以及直接 XLSX decoder 的 `truncated=false` 相互独立。只写 owned 临时目录，不触碰真实用户文件；未改 tracked 代码。

## 本该红的检查

**缺失检查面：断言**。`BUG-936` 的回归只断言 200 行 CSV 的注记和 `record.truncated`，没有断言超过 64 列时数据是否保留或至少显式 flagged；XLSX 测试也是少量列。需要 64/65 列的 CSV、TSV、XLSX 真实转换对照，断言截断 note、manifest `truncated` 或其它书面约定告知，不能只测逐行边界。不能仅检查返回值类型或输出非空。

## 修复编组

- 编组: cluster
- 不并组: BUG-958 已复核撤卡（未解决条件与已解决标记不同）；占位值四卡 BUG-951/952/956/962 已由前一 change 修复归档。

## 修好判据

- 永久回归: `tests/lib/run/ingest.spec.ts` :: `CSV and XLSX folder ingestion preserves columns past 64`
- boundary：原有正控与负控由同名回归及现有 suites 覆盖，修复不改变已接受输入。

## 红绿证据

- 先红: 按本卡反向补丁回退生产修复后，`tests/lib/run/ingest.spec.ts` :: `CSV and XLSX folder ingestion preserves columns past 64` 失败（断言非导入错误）。
- 后绿: 恢复修复后同一测试通过；类型检查与受影响套件通过。
- 变异: `pnpm backlog:prove-red BUG-954-ingest-columns-truncated-without-note` → RED then GREEN（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/ingest-ooxml.ts a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
index d37bf5d3..2e8a1fad 100644
--- b/packages/bizsim-pack/src/lib/ingest-ooxml.ts
+++ a/packages/bizsim-pack/src/lib/ingest-ooxml.ts
@@ -493,6 +493,7 @@ export function extractPptxMarkdown(buf: Buffer): PptxExtractionResult {
 }
 
 const XLSX_MAX_ROWS = 200
+const XLSX_MAX_COLS = 64
 
 function parseSharedStringsXml(xml: string): string[] {
   const clean = stripXmlComments(stripXmlTagPrefixes(xml))
@@ -563,6 +564,7 @@ function parseXlsxSheetRows(xml: string, sharedStrings: readonly string[]): { ro
       const ref = /\br=["']([^"']+)["']/.exec(attrs)?.[1]
       const idx = colIndexFromCellRef(ref)
       const col = idx >= 0 ? idx : row.length
+      if (col >= XLSX_MAX_COLS) continue
       while (row.length <= col) row.push('')
       row[col] = parseXlsxCellValue(attrs, body, sharedStrings)
     }
diff --git b/packages/bizsim-pack/src/lib/ingest.ts a/packages/bizsim-pack/src/lib/ingest.ts
index 891932d0..ed72b100 100644
--- b/packages/bizsim-pack/src/lib/ingest.ts
+++ a/packages/bizsim-pack/src/lib/ingest.ts
@@ -323,7 +323,7 @@ function convertFolderSpreadsheetBuffer(buf: Buffer, ext: string, relPath: strin
     const { rows, truncated } = parseDelimitedTextRows(rawText, ext === '.tsv' ? '\t' : ',')
     const headerRow = rows[0]
     if (!headerRow) return { status: 'empty_document', format: ext.slice(1), markdown: '', meta: {} }
-    const width = Math.max(...rows.map(r => r.length))
+    const width = Math.min(64, Math.max(...rows.map(r => r.length)))
     const pad = (r: readonly string[]): string[] => Array.from({ length: width }, (_, idx) => escapeGfmCell(r[idx] ?? '').trim())
     const lines = [
       `| ${pad(headerRow).join(' | ')} |`,
```

## 修复关联

- `packages/bizsim-pack/src/lib/ingest.ts` 的 `convertFolderSpreadsheetBuffer`/`parseDelimitedTextRows`（CSV/TSV 列宽）及 `packages/bizsim-pack/src/lib/ingest-ooxml.ts` 的 `extractXlsxMarkdown` 列上界；上游 `ingestToInbox` 的 manifest 投影需要同修。既有 `tests/lib/run/ingest.spec.ts` 的截断回归作为边界。fix change: `2026-12-22-round4-contract-truth-remediation`。
