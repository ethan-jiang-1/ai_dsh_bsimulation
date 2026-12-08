---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-pdf-extraction-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:d5191591-9102-4fbe-a16f-f29d914e6827
review_note: backlog:prove-red BUG-442-pdf-inherited-resources-and-font-collision RED then GREEN; archived in 2026-12-04-fix-pdf-extraction-fidelity
---

# BUG-442: PDF extractor ignores inherited /Pages /Resources and collides /F1 CMap across pages

## 症状

在多页 PDF 中，若第 1 页从父级 `/Pages` 节点继承 `/Resources`（常见于 ReportLab/PDFKit/Word 导出），而第 2 页在自身 `/Page` 字典覆盖了同名子集字体（如 `/F1` 绑定不同的 `ToUnicode` CMap），`extractPdfText` 会把第 1 页全部字符错译成第 2 页字体码表（如 `AAAA...` 变成 `ZZZZ...`）。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（多页 PDF 提取必须保持每页各自的字体 ToUnicode CMap 映射隔离与文本保真）

## 根因

- **Trigger**：某页 `/Page` 省略 `/Resources`（按 PDF 规范从 `/Parent` `/Pages` 继承），且其它页面存在同名的 `/F1` 字体。
- **Mechanism**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs` 中 `resolvePageFontCMaps` 只检查当前 `pageDict` 自身，未沿 `/Parent` 向上继承 `/Resources`，导致 `pageCMaps` 为空并回退到全局 `byFontName`；而 `buildFontCMapIndex` 将所有对象的 `/F1` 写入同一个 `Map`，后者覆盖前者。
- **Owner**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs`（`resolvePageFontCMaps`、`buildFontCMapIndex`）。
- **Boundary**：各页显式声明 `/Resources` 时保持隔离；跨页同名 `/F1` 在继承路径下也必须分别绑定各自 `/Parent` 的字体对象。
- **Falsifier**：第 1 页从 `/Pages` 继承 `/F1 -> cmap1('A')`，第 2 页覆盖 `/F1 -> cmap2('Z')`，`extractPdfText` 输出第 1 页为 `A...`、第 2 页为 `Z...`。

## 复现

构造 2 页 PDF：`/Pages`（`2 0 obj`）声明 `/Resources << /Font << /F1 10 0 R >> >>`（`cmap1` 映射 `0001 -> A`），Page 1 省略 `/Resources`，Page 2 声明 `/Resources << /Font << /F1 20 0 R >> >>`（`cmap2` 映射 `0001 -> Z`）。
实测 `extractPdfText` 输出：`{"status":"ok","text":"ZZZZZZZZZZZZZZZZZZZZZZZZZ\n\nZZZZZZZZZZZZZZZZZZZZZZZZZ\n","pageCount":2,"charCount":50}`。

## 本该红的检查

`tests/lib/run/ingest.spec.mjs` 仅测试了每页直接带 `/Resources` 的情形，未覆盖 PDF 树从 `/Pages` `/Parent` 继承 `/Resources` 的标准结构。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-437-pdf-et-in-string-truncates-text
- 同组: BUG-437, BUG-442, BUG-443, BUG-444, BUG-445, BUG-450, BUG-466, BUG-473

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPdfText inherits /Pages /Resources along /Parent while isolating page /F1 CMaps
- 边界保持绿色: 页内显式 `/Resources` 仍覆盖父级继承资源且跨页不串码。

## 红绿证据

- 先红: `node --test --test-name-pattern="extractPdfText inherits /Pages /Resources along /Parent while isolating page /F1 CMaps" tests/lib/run/ingest.spec.mjs` -> `AssertionError: AAAAAAAAAAAAAAAAAAAAAAAAA missing (collided with Z)`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-442-pdf-inherited-resources-and-font-collision`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-pdf.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.mjs
@@ -464,16 +464,3 @@ function parseFontDictIntoMap(fontText, pageMap, byObjId, cmapByStreamId) {
 function resolvePageFontCMaps(pageDict, objects, byObjId, cmapByStreamId) {
   const chain = [pageDict];
-  const seen = new Set();
-  let cur = pageDict;
-  for (let depth = 0; depth < 32; depth += 1) {
-    const parentRef = /\/Parent\s+(\d+)\s+\d+\s+R/.exec(cur);
-    if (!parentRef) break;
-    const pid = Number.parseInt(parentRef[1], 10);
-    if (seen.has(pid)) break;
-    seen.add(pid);
-    const parentObj = objects.get(pid);
-    if (!parentObj) break;
-    chain.push(parentObj.dict);
-    cur = parentObj.dict;
-  }
   const pageMap = new Map();
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-pdf-extraction-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-pdf.mjs`
- `tests/lib/run/ingest.spec.mjs`
