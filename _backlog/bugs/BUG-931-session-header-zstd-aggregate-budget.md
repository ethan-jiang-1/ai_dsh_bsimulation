---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
---

# BUG-931: readSessionHeader has no zstd aggregate budget (BUG-860 fix not applied here)

## 症状

Round-2 BUG-860 — "concatenated zstd frames share one output budget"; shared parser contract — "every untrusted ... session decoder is bounded".

A 1 MB session log of 17k tiny frames (59 B compressed → 1 MiB decompressed each) makes `readSessionHeader` decompress 17 GiB in ~9.5 s; `readSessionText` and `forEachSessionEvent` correctly reject the same file at the 64 MiB aggregate budget. Observed frames=17000 fileBytes=1003000 decompressedMiB=17000 header=null ms=9487; readSessionText rejected.

## 根因

Round 2 added MAX_ZSTD_TOTAL_BYTES / decompressFrameWithinBudget to readSessionText and forEachSessionEvent, but `readSessionHeader`'s zstd loop (session-log.ts:620-628) still calls `zstdDecompressBounded(frame, HEADER_HEAD_BYTES)` (1 MiB per frame) for every frame returned by `readHeadFrames` (first 1 MiB of the file, ~17k 59-byte frames) with no running total. `childSessionsForRun` (trace.ts:666) calls this overload directly.

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-04-session-header-multiframe.ts`

## 本该红的检查

The round-2 aggregate-budget test asserts only readSessionText and forEachSessionEvent. `readSessionHeader`'s multi-frame path has no aggregate assertion (round 1 only tested one 4 MiB frame → null).

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: readSessionHeader shares the zstd aggregate budget
- 必须保持：A normal header frame still returns the header; readSessionText rejection stays.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts` (`readSessionHeader`)
- `packages/bizsim-pack/src/lib/trace.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

