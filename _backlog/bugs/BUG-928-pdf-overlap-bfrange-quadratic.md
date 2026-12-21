---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
---

# BUG-928: PDF overlapping bfrange ranges re-open O(ranges × codes) lookup

## 症状

BUG-861 accepted requirement — "PDF bfrange lookup stays linear in ranges and codes"; shared parser contract — "every untrusted document/archive/session decoder is bounded, linear in its input class" (bounded-untrusted-parsing change).

Syntactically valid CMap with overlapping ranges (every line `<0000> <FFFF> <0041>`): 8k ranges × 40k codes = 548 ms; the same 64k×320k shape as the Round-2 regression test passes in 35 ms non-overlapping but is still running at the 20 s child timeout when overlapping (SIGTERM). Observed.

## 根因

BUG-861 replaced the linear scan with a per-width index sorted by min plus `prefixMax` (max max seen so far). `lookupFontCMap` (ingest-pdf.ts:483) walks backwards from the rightmost min <= code while `prefixMax[i] >= code`. With overlapping ranges `prefixMax` stays FFFF for the whole list, so every code scans all ranges: O(ranges × codes) again.

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-01-pdf-overlap-bfrange.ts`

## 本该红的检查

`tests/lib/run/round2-parser-budgets.e2e.ts :: PDF bfrange lookup stays linear in ranges and codes` builds only non-overlapping ranges. No time-scaling/red case with overlapping ranges (the prefixMax backward scan is never exercised beyond one step).

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic, BUG-929-pdf-cmap-block-regex-quadratic, BUG-930-pdf-long-bfrange-target-amplification, BUG-931-session-header-zstd-aggregate-budget, BUG-932-session-tail-compressed-window-empty, BUG-933-pdf-trailer-scan-quadratic, BUG-934-tar-dotless-i-overfold, BUG-935-export-zip-attachment-cap, BUG-936-csv-tsv-truncation-no-note, BUG-937-docx-multiple-choice-duplicated-text
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: overlapping PDF bfrange ranges keep lookup linear
- 必须保持：Non-overlapping 64k×320k stays ~35 ms and parses the same text.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts` (`lookupFontCMap`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

