---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-ooxml-and-folder-ingest-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:09af8835-3ed0-468c-a39c-6caf1cf85586
review_note: backlog:prove-red BUG-476-docx-extract-drops-footnotes-and-endnotes RED then GREEN; archived in 2026-12-04-fix-ooxml-and-folder-ingest-fidelity
---

# BUG-476: extractDocxMarkdown ignores word/footnotes.xml and word/endnotes.xml silently dropping caveats

## 症状

商业计划书 Word（`.docx`）文档正文中常见的财务口径限定、租约前提、口径例外等脚注（`word/footnotes.xml`）与尾注（`word/endnotes.xml`）在导入后被 `extractDocxMarkdown` 静默丢弃，正文中仅保留裸数字/结论而没有任何脚注文本或提示。

## 根因

`extractDocxMarkdown`（`packages/bizsim-pack/src/lib/ingest-ooxml.mjs`）只读取 `word/document.xml`，从未读取同归档内的 `word/footnotes.xml` 与 `word/endnotes.xml`（排除内置分隔符 `w:type="separator"` / `"continuationSeparator"`）。

- Boundary：正文段落抽取顺序和无脚注 `.docx` 输出保持不变；内置空分隔符节点（`id <= 0` 或 `separator` 类型）不得作为真实内容输出。
- Falsification：若导入带 `word/footnotes.xml` 非空用户脚注的 `.docx` 后，`extractDocxMarkdown` 输出包含该脚注文本，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { extractDocxMarkdown } from "./packages/bizsim-pack/src/lib/ingest-ooxml.mjs";

const tmp = fs.mkdtempSync("/tmp/docx-fn-");
fs.mkdirSync(path.join(tmp, "word"), { recursive: true });
fs.writeFileSync(path.join(tmp, "word/document.xml"), `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Projected ARR is $10M by Year 2.</w:t></w:r><w:r><w:footnoteReference w:id="1"/></w:r></w:p></w:body></w:document>`);
fs.writeFileSync(path.join(tmp, "word/footnotes.xml"), `<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:footnote w:id="1"><w:p><w:r><w:t>CRITICAL FOOTNOTE: Assumes 80% renewal rate.</w:t></w:r></w:p></w:footnote></w:footnotes>`);
execFileSync("zip", ["-rq", tmp + ".docx", "."], { cwd: tmp });
console.log(JSON.stringify(extractDocxMarkdown(fs.readFileSync(tmp + ".docx"))));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`"Projected ARR is $10M by Year 2.\n"`，`CRITICAL FOOTNOTE: Assumes 80% renewal rate.` 完全消失。

## 本该红的检查

`tests/` 中 DOCX 抽取测试仅包含 `word/document.xml`，未构造带 `word/footnotes.xml` 或 `word/endnotes.xml` 的商业文档夹具。

## 修复编组

- 编组: cluster
- 共同契约: `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox`
- 同组: BUG-440

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractDocxMarkdown appends user footnotes and endnotes while skipping separator entries
- 边界保持绿色: 不含 `word/footnotes.xml` / `word/endnotes.xml` 的普通 DOCX 输出与原有一致。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractDocxMarkdown appends user footnotes and endnotes while skipping separator entries" tests/lib/run/ingest.spec.mjs` -> `AssertionError: false == true`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-476-docx-extract-drops-footnotes-and-endnotes`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
@@ -327,6 +327,2 @@
   }
-  const footnotes = extractDocxNotesSection(entries, 'word/footnotes.xml', 'w:footnote', 'Footnotes');
-  if (footnotes) blocks.push(footnotes);
-  const endnotes = extractDocxNotesSection(entries, 'word/endnotes.xml', 'w:endnote', 'Endnotes');
-  if (endnotes) blocks.push(endnotes);
   return `${blocks.join('\n\n').trim()}\n`;
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ooxml-and-folder-ingest-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`
- `tests/lib/run/ingest.spec.mjs`
