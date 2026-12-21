---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
---

# BUG-930: PDF long bfrange target × codes amplifies decoded output to OOM

## 症状

Shared parser contract — "output stays within the parser budget, never amplifies unbounded"; run/lifecycle spec:97 — budget overflows must fail closed.

A 1 MB PDF with a 1 MB hex CMap target and 2000 content codes produces 500,000,001 characters and dies with SIGABRT under `--max-old-space-size=128`; a 200 KB PDF already produces 50 M chars. `bsim ingest` would write that markdown to extracted/*.md and BP.md. Observed textLen 500000001, rssMB 668.

## 根因

`lookupFontCMap` (ingest-pdf.ts:487-489) calls `incrementCMapTarget(found.target, delta)` and `hexToUtf16String` for every content code; both are O(target length) and there is no per-lookup or total extracted-text budget. `decodeHexPayload` (L750-760) appends it all; the standalone ingest path has no maxAssembledChars.

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-03-pdf-long-target-amp.ts`

## 本该红的检查

No budget assertion on decoded text from one CMap lookup / total extracted text; round-1 CMap tests only bounded map entries and ASCII85/flate memory.

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: a long PDF bfrange target cannot amplify decoded output past the budget
- 必须保持：Normal short targets still decode correctly.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts` (`lookupFontCMap` / `decodeHexPayload`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

