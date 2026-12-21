---
status: 调查中
opened: 2026-12-21
severity: P1
source: contract
fix: none
family: none
---

# BUG-933: PDF trailer scan is O(stream objects × trailer occurrences)

## 症状

Shared parser contract — "linear in its input class"; round-2 design — object bounds precomputed endstream/endobj positions.

64k objects + 32k `trailer` tokens (2.37 MB) takes 2.38 s; 64k objects with 10 trailers takes 136 ms. Scaling 8k/4k → 16k/8k → 32k/16k → 64k/32k is ~1.1s→2.4s. Observed `objects=64000 trailers=32000 ... ms=2380` vs `trailers=10 ... ms=136`.

## 根因

`hasEncryptedTrailerOrDict` (ingest-pdf.ts:424-435) loops every `trailer` occurrence and calls `streamRanges.some(...)` (L428) to decide whether the occurrence is inside a stream. `streamRanges` has one entry per stream object; with S objects and T trailer tokens this is O(S×T). Round 2's occurrence index made object bounds linear but left this nested scan.

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-06-pdf-trailer-quadratic.ts`

## 本该红的检查

`tests/lib/run/round2-parser-budgets.e2e.ts :: PDF object bounds do not rescan the file per object` repeats objects with no trailer token, so hasEncryptedTrailerOrDict's `.some` loop is never timed.

## 修复编组

- 编组: solo
- 不并组: PB-1/PB-2 (same parser, different quadratic scan)

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: the PDF trailer scan stays linear in objects and trailer tokens
- 必须保持：Normal encrypted-trailer detection and unencrypted PDFs stay the same.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts` (`hasEncryptedTrailerOrDict`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

