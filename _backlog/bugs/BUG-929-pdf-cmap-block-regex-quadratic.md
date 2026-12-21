---
status: 调查中
opened: 2026-12-21
severity: P0
source: contract
fix: none
family: none
---

# BUG-929: PDF CMap block regexes are quadratic on an unterminated block

## 症状

Shared parser contract — "every untrusted document/archive/session decoder is bounded, linear in its input class"; run/lifecycle spec:97 — ingest must refuse budget overflows.

A CMap stream repeating `beginbfrange` with no closer: n=16000 → 450 ms, 32000 → 2.1 s, 64000 → 12.6 s (768 KB); doubling n quadruples time. Same for beginbfchar / begincodespacerange. The stream is accepted (status ok) and begincmap is not required to match. Observed.

## 根因

`parseToUnicodeCMap` (ingest-pdf.ts:503,514,519) scans the whole CMap with lazy block regexes: `text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)`, same for beginbfchar and begincodespacerange. An opener with no closer makes every opener re-scan to EOF: O(n²). Round-1/2 linearisations did not touch these three regexes.

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-02-pdf-cmap-block-regex.ts`

## 本该红的检查

No test builds an unterminated CMap block. Existing budget tests cover the bfrange index, object bounds, OOXML unclosed tags and zstd — not these CMap block regexes.

## 修复编组

- 编组: solo
- 不并组: PB-1 (same parser, different mechanism)

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: unterminated PDF CMap blocks stay linear
- 必须保持：Well-formed bfrange/bfchar CMaps still parse the same text.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts` (`parseToUnicodeCMap`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

