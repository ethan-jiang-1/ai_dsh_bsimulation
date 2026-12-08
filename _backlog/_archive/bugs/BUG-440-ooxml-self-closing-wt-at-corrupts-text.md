---
status: 已修
opened: 2026-12-04
severity: P0
fix: fix-ooxml-and-folder-ingest-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:09af8835-3ed0-468c-a39c-6caf1cf85586
review_note: backlog:prove-red BUG-440-ooxml-self-closing-wt-at-corrupts-text RED then GREEN; 28/28 ingest tests + complexity + verify:fast pass
---

# BUG-440: OOXML inline extractor matches self-closing <w:t .../> and <a:t .../> as open tags and leaks raw XML

## 症状

当 `.docx` 或 `.pptx` 的 XML 中存在带属性的自闭合空文本标签（Microsoft Word / PowerPoint / LibreOffice 常见导出 `<w:t xml:space="preserve" />` 或 `<a:t xml:space="preserve" />`）时，`extractDocxMarkdown` / `extractPptxMarkdown` 将该自闭合标签误匹配为开启标签，把中间全部 XML 标签（`</w:r><w:r><w:rPr><w:b/></w:rPr><w:t>` 等）一并当成正文输出，并吞掉或破坏后续文本结构。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（纯 Node OOXML 提取器必须输出可读纯文本/Markdown，不得泄漏原始 XML 标签）

## 根因

- **Trigger**：Word/PPTX 中出现带属性的自闭合 `<w:t ... />` 或 `<a:t ... />`。
- **Mechanism**：`packages/bizsim-pack/src/lib/ingest-ooxml.mjs` 中 `extractInlineText` 的正则 `<${textTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${textTag}>` 未排除以 `/>` 结尾的自闭合标签（`[^>]*` 会把 `xml:space="preserve" /` 整个吞入开标签），导致它一直吞并直到下一个 `</w:t>` / `</a:t>` 结束。
- **Owner**：`packages/bizsim-pack/src/lib/ingest-ooxml.mjs`（`extractInlineText` 及 `parseDocxTable` 内 `<w:p\b[^>]*>` 同类匹配）。
- **Boundary**：带普通属性的 `<w:t xml:space="preserve">text</w:t>` 与无属性 `<w:t/>` 仍须正确提取。
- **Falsifier**：传入包含 `<w:t xml:space="preserve" />` 紧接 `<w:t>Clean Business Plan</w:t>` 的 `.docx`（或 `<a:t xml:space="preserve" />` 的 `.pptx`），输出必须仅为 `Clean Business Plan\n`，不含任何 `<w:`/`</w:`/`<a:`/`</a:` XML 片段。

## 复现

使用 Node 调用 `extractDocxMarkdown`（含 `<w:p><w:r><w:t xml:space="preserve" /></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>Clean Business Plan</w:t></w:r></w:p>`）：
实测输出：`"</w:r><w:r><w:rPr><w:b/></w:rPr><w:t>Clean Business Plan\n"`。
`extractPptxMarkdown` 含 `<a:t xml:space="preserve" />` 实测输出：`"## Slide 1\n\n</a:r><a:r><a:t>Real Slide Title\n"`。

## 本该红的检查

`tests/lib/run/ingest.spec.mjs` 未覆盖 OOXML 中带 `xml:space="preserve" />` 的自闭合 `<w:t>` / `<a:t>` 标签。

## 修复编组

- 编组: cluster
- 共同契约: `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox`（OOXML 提取器 `ingest-ooxml.mjs` 与目录摄取 `ingest.mjs` 必须无XML泄漏/无重复/不误丢目录表格地提取可读商业材料）。
- 同组: BUG-440, BUG-438, BUG-441, BUG-446, BUG-449, BUG-465, BUG-474, BUG-476
- 不并组: BUG-437 等 PDF 解析族（不同格式解析器，已在 `2026-12-04-fix-pdf-extraction-fidelity` 归档）

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractDocxMarkdown and extractPptxMarkdown do not leak raw XML on self-closing w:t and a:t tags
- 边界保持绿色: `<w:t xml:space="preserve">text</w:t>` 与无属性 `<w:t/>` 仍正确提取。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractDocxMarkdown and extractPptxMarkdown do not leak raw XML on self-closing w:t and a:t tags" tests/lib/run/ingest.spec.mjs` -> `AssertionError: doesNotMatch /<\/?w:/`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-440-ooxml-self-closing-wt-at-corrupts-text`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
@@ -139,7 +139,6 @@
 function extractInlineText(xml, textTag, breakTag = null) {
-  const selfCloseText = `<${textTag}(?:\\s[^>]*)?\\/>`;
-  const openCloseText = `<${textTag}(?:\\s[^>]*)?>(?<text>[\\s\\S]*?)<\\/${textTag}>`;
-  const pattern = breakTag
-    ? `${selfCloseText}|${openCloseText}|(?<br><${breakTag}(?:\\s[^>]*)?(?:\\/>|>[\\s\\S]*?<\\/${breakTag}>))|(?<tab><w:tab(?:\\s[^>]*)?\\/>)`
-    : `${selfCloseText}|${openCloseText}`;
+  const openCloseText = `<${textTag}(?:\\s[^>]*)?>(?<text>[\\s\\S]*?)<\\/${textTag}>`;
+  const pattern = breakTag
+    ? `${openCloseText}|(?<br><${breakTag}(?:\\s[^>]*)?(?:\\/>|>[\\s\\S]*?<\\/${breakTag}>))|(?<tab><w:tab(?:\\s[^>]*)?\\/>)`
+    : `${openCloseText}`;
   const tokenRe = new RegExp(pattern, 'g');
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ooxml-and-folder-ingest-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`
- `tests/lib/run/ingest.spec.mjs`
