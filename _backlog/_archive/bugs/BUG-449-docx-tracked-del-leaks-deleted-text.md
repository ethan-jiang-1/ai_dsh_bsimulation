---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-ooxml-and-folder-ingest-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:09af8835-3ed0-468c-a39c-6caf1cf85586
review_note: backlog:prove-red BUG-449-docx-tracked-del-leaks-deleted-text RED then GREEN; archived in 2026-12-04-fix-ooxml-and-folder-ingest-fidelity
---

# BUG-449: DOCX 修订删除标签 <w:del> 内的文本被 extractDocxMarkdown 当作正文提取进 BP

## 症状

将开启 Word 修订模式（Track Changes）且包含删除块 `<w:del><w:r><w:t>...</w:t></w:r></w:del>` 的 `.docx` 文件传入 `extractDocxMarkdown`（或通过 `bsim ingest` / `POST /bizsim/intake/import` / `bsim init --bp <docx>` 导入）时，已删除文本被直接拼接进了提取出的 Markdown 正文（实测 `<w:p><w:r><w:t>Keep $10M revenue</w:t></w:r><w:del ...><w:r><w:t>Deleted w:t inside w:del</w:t></w:r></w:del></w:p>` 提取输出为 `Keep $10M revenueDeleted w:t inside w:del`）。

## 根因

`packages/bizsim-pack/src/lib/ingest-ooxml.mjs` 中 `extractInlineText` 直接在 `<w:p>` 内部 XML 上正则扫描全部 `<w:t>` 节点，未先剥离 Word 修订删除容器 `<w:del>...</w:del>` 与移动源容器 `<w:moveFrom>...</w:moveFrom>`（以及 `<w:rPrChange>`/`<w:pPrChange>` 等历史快照标签）。trigger 为用户提交带未接受/未清理修订历史的 Word BP，mechanism 为全局 `<w:t>` 匹配忽略修订包裹元素语义，symptom 为已删除的旧数字或废弃条款重新混入 `BP.md` 并误导后续取数与推演。Adjacent boundary：`<w:ins>` 插入修订中的有效 `<w:t>` 及表格/标题等正常 `<w:t>` 须照常提取；可通过构造同时含 `<w:ins>` 与 `<w:del>` 的 `.docx` 并比对 `extractDocxMarkdown` 输出证伪。

## 复现

```sh
node --input-type=module -e '
import zlib from "node:zlib";
import { extractDocxMarkdown } from "./packages/bizsim-pack/src/lib/ingest-ooxml.mjs";
const xml = Buffer.from(`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Keep $10M revenue</w:t></w:r><w:del w:id="1" w:author="A"><w:r><w:t>Deleted $999M</w:t></w:r></w:del></w:p></w:body></w:document>`);
// 将 xml 作为 word/document.xml 写入无压缩 zip 后调用 extractDocxMarkdown(buf)
'
# 输出包含 "Keep $10M revenueDeleted $999M"
```

## 本该红的检查

`tests/lib/intake/` 对 DOCX 的单测仅覆盖常规 `<w:p>`、表格与标题，未包含带 `<w:del>` / `<w:moveFrom>` 修订历史的 Word 文档。

## 修复编组

- 编组: cluster
- 共同契约: `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox`
- 同组: BUG-440

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractDocxMarkdown excludes tracked w:del and w:moveFrom deletions while keeping w:ins text
- 边界保持绿色: 已接受的 `<w:ins>` 插入文本及普通段落提取保持不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractDocxMarkdown excludes tracked w:del and w:moveFrom deletions while keeping w:ins text" tests/lib/run/ingest.spec.mjs` -> `AssertionError: did not exclude 40%/OLD-MOVED`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-449-docx-tracked-del-leaks-deleted-text`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
@@ -122,7 +122,4 @@
 function preprocessDocxXml(xml) {
   let clean = unwrapAlternateContent(stripXmlComments(xml));
-  for (const tag of TRACKED_DELETION_TAGS) {
-    if (clean.includes(`<${tag}`)) clean = stripBalancedTagBlocks(clean, tag);
-  }
   return clean;
 }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ooxml-and-folder-ingest-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`
- `tests/lib/run/ingest.spec.mjs`
