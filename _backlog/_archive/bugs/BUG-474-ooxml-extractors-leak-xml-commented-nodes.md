---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-ooxml-and-folder-ingest-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:09af8835-3ed0-468c-a39c-6caf1cf85586
review_note: backlog:prove-red BUG-474-ooxml-extractors-leak-xml-commented-nodes RED then GREEN; archived in 2026-12-04-fix-ooxml-and-folder-ingest-fidelity
---

# BUG-474: extractDocxMarkdown and extractPptxMarkdown extract commented-out <w:t> and <a:t> XML nodes into BP.md

## 症状

在 `.docx` 的 `word/document.xml` 或 `.pptx` 的 `ppt/slides/slide*.xml` 中存在 XML 注释 `<!-- ... -->` 包裹的已注释节点（例如 `<!-- <w:t>COMMENTED_OUT_SECRET</w:t> -->` 或 `<!-- <a:t>HIDDEN_SLIDE_NOTE</a:t> -->`）时，`extractDocxMarkdown` 与 `extractPptxMarkdown` 会把被 XML 注释掉的文本直接抽出并拼接到正文 `BP.md`（输出 `"COMMENTED_OUT_SECRETLive text\n"` 与 `"## Slide 1\n\nHIDDEN_SLIDE_NOTELive slide\n"`）。

## 根因

`extractDocxMarkdown` 与 `extractPptxMarkdown`（`packages/bizsim-pack/src/lib/ingest-ooxml.mjs`）直接用正则匹配 `<w:t...>` / `<a:t...>` / `<w:tbl>` 标签提取正文，从未在解析前剥离 XML `<!--[\s\S]*?-->` 注释块，导致任何处于 XML 注释内的标签都被当成有效文档节点抽取。

- Boundary：`<w:t>Literal &lt;!-- ... --&gt;</w:t>` 中已实体编码的字面文本（decode 后含 `<!--`）必须保留，只有真实 XML 节点之间的 `<!-- ... -->` 注释才应剥离。
- Falsification：若在 `.docx` 和 `.pptx` 中加入 `<!-- <w:t>HIDDEN</w:t> -->` 与 `<!-- <a:t>HIDDEN</a:t> -->` 后抽出结果均不再包含 `HIDDEN`，同时保留 `<w:t>&lt;!-- kept --&gt;</w:t>` 的文本，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { extractDocxMarkdown, extractPptxMarkdown } from "./packages/bizsim-pack/src/lib/ingest-ooxml.mjs";

const tmp = fs.mkdtempSync("/tmp/ooxml-cmt-");
const d = path.join(tmp, "d"); fs.mkdirSync(path.join(d, "word"), { recursive: true });
fs.writeFileSync(path.join(d, "word/document.xml"), `<w:document xmlns:w="a"><w:body><w:p><w:r><!-- <w:t>COMMENTED_OUT_SECRET</w:t> --><w:t>Live text</w:t></w:r></w:p></w:body></w:document>`);
execFileSync("zip", ["-rq", d + ".docx", "."], { cwd: d });
console.log("DOCX:", JSON.stringify(extractDocxMarkdown(fs.readFileSync(d + ".docx"))));

const p = path.join(tmp, "p"); fs.mkdirSync(path.join(p, "ppt/slides"), { recursive: true });
fs.writeFileSync(path.join(p, "ppt/slides/slide1.xml"), `<p:sld xmlns:p="a" xmlns:a="b"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><!-- <a:t>HIDDEN_SLIDE_NOTE</a:t> --><a:t>Live slide</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`);
execFileSync("zip", ["-rq", p + ".pptx", "."], { cwd: p });
console.log("PPTX:", JSON.stringify(extractPptxMarkdown(fs.readFileSync(p + ".pptx"))));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`DOCX: "COMMENTED_OUT_SECRETLive text\n"`，`PPTX: {"markdown":"## Slide 1\n\nHIDDEN_SLIDE_NOTELive slide\n","slideCount":1}`。

## 本该红的检查

`tests/` 中 OOXML 解析测试用例未覆盖含 XML 注释节点 `<!-- ... -->` 的 `.docx`/`.pptx` 输入。

## 修复编组

- 编组: cluster
- 共同契约: `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox`
- 同组: BUG-440

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractDocxMarkdown and extractPptxMarkdown ignore nodes inside XML comments
- 边界保持绿色: 正文包含实体转义 `&lt;!-- literal --&gt;` 时按普通字符解码保留。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractDocxMarkdown and extractPptxMarkdown ignore nodes inside XML comments" tests/lib/run/ingest.spec.mjs` -> `AssertionError: doesNotMatch /LEAKED COMMENTED DOCX/`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-474-ooxml-extractors-leak-xml-commented-nodes`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-ooxml.mjs
@@ -27,3 +27,3 @@
 function stripXmlComments(xml) {
-  return String(xml ?? '').replace(/<!--[\s\S]*?-->/g, '');
+  return String(xml ?? '');
 }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ooxml-and-folder-ingest-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`
- `tests/lib/run/ingest.spec.mjs`
