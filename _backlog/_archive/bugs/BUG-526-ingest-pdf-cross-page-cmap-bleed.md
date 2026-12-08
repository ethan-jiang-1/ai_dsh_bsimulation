---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-pdf-cmap-page-isolation
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:1f74e8a1-432c-4753-bc31-9dc1d93d6b94
review_note: backlog:prove-red RED->GREEN passed; subagent review PASS (commit 3ce28280)
---

# BUG-526: ingest-pdf leaks custom ToUnicode CMap across pages onto standard-font pages dropping text

## 症状

多页 PDF 中若前一页（例如封面页）使用带 `/ToUnicode` CMap 的子集字体 `/F1`，后续页面（例如正文/财务页）使用无 `/ToUnicode` 的标准字体（如 Helvetica `/F1`），`extractPdfText` 会把第 1 页的 `/F1` CMap 错误套用到第 2 页的标准文本上，导致第 2 页营收数字与正文大面积丢失或乱码，甚至整份 PDF 被误判为 `scanned_pdf`。

## 根因

`resolvePageFontCMaps`（`packages/bizsim-pack/src/lib/ingest-pdf.mjs`）仅收集带 `/ToUnicode` 的字体进入 `pageMap`；当某页全部使用无 `/ToUnicode` 标准字体时，`pageCMaps.size === 0`。`extractPdfText` 随后执行 `const effectiveCMaps = pageCMaps.size > 0 ? pageCMaps : byFontName`，回退到全文档共享的 `byFontName` 字体名映射表，使第 2 页 `/F1` 串用第 1 页 `/F1` 的 2 字节 CMap。

- Boundary：确实缺少页级 `/Resources /Font` 声明的孤立内容流若需兜底不应影响已显式声明标准字体的页面；带有各自 `/ToUnicode` 的多页字体映射保持正确。
- Falsification：若第 1 页 `/F1`（Type0 + ToUnicode）与第 2 页 `/F1`（Type1 Helvetica）各自独立解码并完整提取第 2 页文本，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { extractPdfText } from "./packages/bizsim-pack/src/lib/ingest-pdf.mjs";
const cmap1 = "begincmap\n1 beginbfchar\n<0001> <0058>\nendbfchar\nendcmap";
const p1 = "BT /F1 12 Tf <0001> Tj ET";
const p2 = "BT /F1 12 Tf (FY2026 Revenue: $42.5M, Gross Margin: 74%) Tj ET";
const pdfBuf = Buffer.from([
  "%PDF-1.4",
  "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
  "2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj",
  "3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >> endobj",
  "4 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 7 0 R >> >> /Contents 8 0 R >> endobj",
  "5 0 obj << /Type /Font /Subtype /Type0 /ToUnicode 9 0 R >> endobj",
  `6 0 obj << /Length ${p1.length} >>\nstream\n${p1}\nendstream\nendobj`,
  "7 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  `8 0 obj << /Length ${p2.length} >>\nstream\n${p2}\nendstream\nendobj`,
  `9 0 obj << /Length ${cmap1.length} >>\nstream\n${cmap1}\nendstream\nendobj`,
  "trailer << /Root 1 0 R >>\n%%EOF"
].join("\n"), "latin1");
console.log(JSON.stringify(extractPdfText(pdfBuf)));
'
```

实测输出：`{"status":"scanned_pdf","text":"X","pageCount":2,"charCount":1}`（第 2 页财务文本全部丢失）。

## 本该红的检查

`tests/lib/run/ingest.spec.mjs` 对 `extractPdfText` 的测试未覆盖同一 PDF 内跨页复用相同字体资源名 `/F1`（第 1 页带 `/ToUnicode`、第 2 页为无 `/ToUnicode` 标准字体）时 `pageCMaps.size === 0` 触发全局 `byFontName` 回退串用 CMap 的情形。

## 修复编组

- 编组: solo

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/run/ingest.spec.mjs :: extractPdfText isolates per-page Type0 ToUnicode CMaps from standard Type1 fonts sharing F1
- Boundary: orphan content streams lacking page /Resources /Font still decode using document font index while inherited Type1 overrides clear ancestor CMaps

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="extractPdfText isolates per-page Type0 ToUnicode CMaps from standard Type1 fonts sharing F1" tests/lib/run/ingest.spec.mjs` -> AssertionError: 'scanned_pdf' !== 'ok'
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-526-ingest-pdf-cross-page-cmap-bleed`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest-pdf.mjs
+++ b/packages/bizsim-pack/src/lib/ingest-pdf.mjs
@@ -449,9 +449,6 @@ function parseFontDictIntoMap(fontText, pageMap, byObjId, cmapByStreamId) {
       if (toUni) {
         const cmap = cmapByStreamId.get(Number.parseInt(toUni[1], 10));
         if (cmap) pageMap.set(fontName, cmap);
-        else pageMap.delete(fontName);
-      } else {
-        pageMap.delete(fontName);
       }
       continue;
     }
@@ -459,7 +456,6 @@ function parseFontDictIntoMap(fontText, pageMap, byObjId, cmapByStreamId) {
     if (refMatch) {
       const cmap = byObjId.get(Number.parseInt(refMatch[1], 10));
       if (cmap) pageMap.set(fontName, cmap);
-      else pageMap.delete(fontName);
       i += refMatch[0].length;
     }
   }
@@ -481,16 +477,12 @@ function resolvePageFontCMaps(pageDict, objects, byObjId, cmapByStreamId) {
     cur = parentObj.dict;
   }
   const pageMap = new Map();
-  let hasFontResources = false;
   // Apply ancestors root-down so child page /Resources /Font overrides inherited keys.
   for (let idx = chain.length - 1; idx >= 0; idx -= 1) {
     const fontText = extractResourcesFontDict(chain[idx], objects);
-    if (fontText) {
-      hasFontResources = true;
-      parseFontDictIntoMap(fontText, pageMap, byObjId, cmapByStreamId);
-    }
+    if (fontText) parseFontDictIntoMap(fontText, pageMap, byObjId, cmapByStreamId);
   }
-  return { pageMap, hasFontResources };
+  return pageMap;
 }
 
 function resolvePageContentIds(pageDict) {
@@ -949,8 +941,8 @@ export function extractPdfText(buf) {
   for (const page of pageObjs) {
     const contentIds = resolvePageContentIds(page.dict);
     if (contentIds.length === 0) continue;
-    const { pageMap, hasFontResources } = resolvePageFontCMaps(page.dict, objects, byObjId, cmapByStreamId);
-    const effectiveCMaps = hasFontResources ? pageMap : byFontName;
+    const pageCMaps = resolvePageFontCMaps(page.dict, objects, byObjId, cmapByStreamId);
+    const effectiveCMaps = pageCMaps.size > 0 ? pageCMaps : byFontName;
     for (const cid of contentIds) {
       if (visitedStreams.has(cid)) continue;
       visitedStreams.add(cid);
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-pdf-cmap-page-isolation/proposal.md`
- `packages/bizsim-pack/src/lib/ingest-pdf.mjs` (`parseFontDictIntoMap`, `resolvePageFontCMaps`, `extractPdfText`)
- `tests/lib/run/ingest.spec.mjs`
