---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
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

`tests/` 对 `ingest-pdf.mjs` 的测试未覆盖同一 PDF 内“跨页复用相同字体资源名 `/F1`，一页带 `ToUnicode`、另一页为标准无 `ToUnicode` 字体”的场景。

## 修复编组

- 编组: solo

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
