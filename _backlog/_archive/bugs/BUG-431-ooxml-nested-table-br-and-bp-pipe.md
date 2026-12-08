---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-intake-ingest-format-fidelity
family: none
review: agent
reviewed: 2026-12-03
reviewer: subagent:d05d00ea-e056-435d-a926-f950d1160061
review_note: backlog:prove-red BUG-431 RED then GREEN; archived with fix-intake-ingest-format-fidelity
---

# BUG-431: OOXML extractor truncates nested DOCX tables, drops typed/PPTX line breaks, and leaves unescaped pipe in BP.md

## 症状

在真实 Word/PowerPoint 文档与多文件目录摄取中出现三处格式保真缺陷：
1. 当 DOCX `<w:tbl>` 单元格内嵌子表 `<w:tbl>` 时，外层表格在子表闭合标签 `</w:tbl>` 处被截断，外层剩余表格行（如 `ARR | $5M`）脱离表格散落为断裂段落。
2. Word 带属性换行标签 `<w:br w:type="textWrapping"/>` 与 PowerPoint 标准非自闭合换行标签 `<a:br><a:rPr .../></a:br>` 均被丢弃，导致相邻行文字粘连（`72%Second line`、`Line OneLine Two`）。
3. 目录摄取文件名含管道符 `|`（如 `01|pipe.md`）时，拼装生成的 `BP.md` 索引表未转义 `|`，破坏 GFM 表格列结构。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（纯 Node OOXML 提取须完整保留 Word 表格与 Word/PPTX 文本行结构；目录摄取生成的 `BP.md` 须为合法确定性 Markdown 表格）

## 根因

- **Trigger**：处理含嵌套表格或带属性 `<w:br>` 的 `.docx`、含 `<a:br><a:rPr/></a:br>` 的 `.pptx`、或含 `|` 字符文件名的资料目录。
- **Mechanism**：
  1. `packages/bizsim-pack/src/lib/ingest-ooxml.mjs` 中 `extractDocxMarkdown` 用非嵌套正则 `/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g` 扫描 `<w:body>`，遇内嵌 `</w:tbl>` 即提前结束匹配；`parseDocxTable` 内 `<w:tr>`/`<w:tc>` 正则同样会被嵌套表干扰。
  2. `extractInlineText` 的 `breakTag` 正则仅匹配无属性自闭合 `<w:br\s*\/>` / `<a:br\s*\/>`，未覆盖带属性或含 `<a:rPr>` 子节点的换行标签。
  3. `packages/bizsim-pack/src/lib/ingest.mjs` 中 `buildDirectoryBpMarkdown` 直接插值 `f.relPath` 到 GFM 表格单元格，未转义 `|`。
- **Owner**：`packages/bizsim-pack/src/lib/ingest-ooxml.mjs`（`extractDocxMarkdown`、`parseDocxTable`、`extractInlineText`）与 `packages/bizsim-pack/src/lib/ingest.mjs`（`buildDirectoryBpMarkdown`）。
- **Boundary**：普通无嵌套 DOCX 表格、标题级别识别、PPTX 幻灯片顺序与备注提取、以及路径安全/ZIP 炸弹防护不受影响。
- **Falsifier**：
  1. 含嵌套 `<w:tbl>` 的 DOCX 提取后外层表格保留全部行（含 `| ARR | $5M |`），且不重复输出断裂段落。
  2. 含 `<w:br w:type="textWrapping"/>` 的 DOCX 与含 `<a:br><a:rPr lang="en-US"/></a:br>` 的 PPTX 均正确输出换行。
  3. 含 `|` 文件名的目录拼装后 `BP.md` 表格单元格转义为 `\|`。

## 复现

1. 构造含嵌套 `<w:tbl>` 与 `<w:br w:type="textWrapping"/>` 的 DOCX ZIP，调用 `extractDocxMarkdown(buf)`。
2. 构造含 `<a:br><a:rPr lang="en-US"/></a:br>` 的 PPTX ZIP，调用 `extractPptxMarkdown(buf)`。
3. 对包含 `01|pipe.md` 的目录调用 `ingestToInbox(...)`，读取 `BP.md` 索引表行。

## 本该红的检查

`tests/lib/run/ingest.spec.mjs` 漏掉了**真实 OOXML 变体与 Markdown 转义边界检查面**：仅测试了简单单层 `<w:tbl>`、无属性 `<w:br/>` 与纯字母文件名，未覆盖嵌套表、带属性/子节点换行标签与 GFM 特殊字符文件名。

## 修复编组

- 编组: cluster
- 共同契约: 纯 Node 多格式摄取转换器（PDF / OOXML / 多文件目录拼装）必须准确提取真实办公文档文本与表格结构，不得丢失或损坏关键商业数字与排版边界。
- 同组: BUG-430

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: OOXML extractor preserves nested DOCX tables and typed/PPTX line breaks, and directory BP.md escapes pipe filenames
- 边界保持绿色: 原有 DOCX 标题/表格、PPTX 顺序/演讲者备注、ZIP 路径穿越与炸弹防护测试全绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="OOXML extractor preserves nested DOCX tables and typed/PPTX line breaks, and directory BP.md escapes pipe filenames" tests/lib/run/ingest.spec.mjs` -> `AssertionError: outer row after nested table spilled outside GFM table & typed/PPTX <br> dropped`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-431-ooxml-nested-table-br-and-bp-pipe`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
@@ -31,6 +31,6 @@
  */
 function extractInlineText(xml, textTag, breakTag = null) {
   const tokenRe = breakTag
-    ? new RegExp(`<${textTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${textTag}>|<${breakTag}(?:\\s[^>]*)?(?:\\/>|>[\\s\\S]*?<\\/${breakTag}>)|<w:tab(?:\\s[^>]*)?\\/>`, 'g')
+    ? new RegExp(`<${textTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${textTag}>|<${breakTag}\\s*\\/>|<w:tab\\s*\\/>`, 'g')
     : new RegExp(`<${textTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${textTag}>`, 'g');
   const parts = [];
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-intake-ingest-format-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`
- `packages/bizsim-pack/src/lib/ingest.mjs`
- `tests/lib/run/ingest.spec.mjs`
