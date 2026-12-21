---
status: 调查中
opened: 2026-12-21
severity: P0
source: contract
fix: none
family: none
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

- 编组: solo
- 不并组: BUG-861 (same index, overlapping-range regression)

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: overlapping PDF bfrange ranges keep lookup linear
- 必须保持：Non-overlapping 64k×320k stays ~35 ms and parses the same text.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts` (`lookupFontCMap`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

