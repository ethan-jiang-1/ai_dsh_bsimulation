---
status: 调查中
opened: 2026-12-25
severity: P1
source: contract
fix: none
family: none
---

# BUG-1162: An indirect /Contents array loses page-local font maps: every page decodes with the last /F1 CMap

## 症状

合法 2 页 PDF，每页 `/F1` 指向不同的 `/ToUnicode`，`/Contents 20 0 R` 且 `20 0 obj [22 0 R]`
（indirect array 合法）：解码得到 `text:"BBBB…\n\nBBBB…"`；inline-array 对照是 `"AAAA…\n\nBBBB…"`。
status 仍 `ok`、pageCount 2 —— 静默错文本。契约 lifecycle spec:101-103。

```text
inline /Contents array:   {"status":"ok","text":"AAAAAAAAAAAAAAAAAAAAAAAA\n\nBBBBBBBBBBBBBBBBBBBBBBBB","pageCount":2,...}
indirect /Contents array: {"status":"ok","text":"BBBBBBBBBBBBBBBBBBBBBBBB\n\nBBBBBBBBBBBBBBBBBBBBBBBB","pageCount":2,...}
```

## 根因

`lib/ingest-pdf.ts` 的 `resolvePageContentIds` 单引用分支把对象 20 当 stream id（其实是 array 对象）；
page loop 没访问任何 stream，最后落到 “all remaining streams” fallback，用全局 `byFontName` 抽取，
而 `/F1` 已被第二页字体覆盖。边界：inline `/Contents [..]` 与单个 indirect stream 解码正确。

owner: `packages/bizsim-pack/src/lib/ingest-pdf.ts`（`resolvePageContentIds`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/ingest-parsers/t-pdf-indirect-contents.ts
```

## 本该红的检查

现有 fixture 只有单 stream 或 inline array（`tests/lib/run/ingest.spec.ts`）；status/pageCount 仍绿。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— indirect `/Contents` array 必须得到 `AAAA…\n\nBBBB…`。
- 保持绿色: inline array 与单 stream 解码不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts`
- 来源：Round 8 ingest-parsers hunter。
