---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-ingest-truth
family: hostile-format-heuristic-parse
---

# BUG-1168: stripXmlComments deletes <!-- --> inside CDATA before CDATA-aware entity decoding runs

## 症状

`<w:t><![CDATA[Revenue <!-- prior year --> 10]]></w:t>` 被抽成 `Revenue  10`（CDATA 里的字面文本丢失）。
期望保留 `Revenue <!-- prior year --> 10`。对照 `<![CDATA[Next line &amp; untouched]]>` 正确保持字面。
契约 lifecycle spec:101-103（“without XML comments”指真 XML 注释，不是 CDATA 文本）。

```text
"Revenue  10\n\nNext line &amp; untouched\n"
```

## 根因

`ingest-ooxml.ts` 的 `stripXmlComments` 在 raw XML 上扫描、不认识 CDATA；CDATA 感知的 branch 只在后面的
`decodeXmlEntities` 里。`preprocessDocxXml` 先调 `stripXmlComments`。

owner: `packages/bizsim-pack/src/lib/ingest-ooxml.ts`（`stripXmlComments`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/ingest-parsers/t-cdata-comment.ts
```

## 本该红的检查

没有 DOCX fixture 用 CDATA。

## 修复编组

- 编组: cluster
- 共同契约: Ingest and session evidence readers must read their formats faithfully: goal clear tombstones, indirect PDF content arrays, multiline quoted TSV, escaped GFM cells, fat zstd headers, frozen summary shape, BP budget and CDATA text.
- 同组: BUG-1161, BUG-1162, BUG-1163, BUG-1164, BUG-1165, BUG-1166, BUG-1167, BUG-1168
- 类别: hostile-format-heuristic-parse
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/lib/run/round8-ingest-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— CDATA 里的 `<!-- -->` 必须原样保留。
- 保持绿色: 真 XML 注释仍被删除；其他 CDATA 文本不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`
- 来源：Round 8 ingest-parsers hunter。
