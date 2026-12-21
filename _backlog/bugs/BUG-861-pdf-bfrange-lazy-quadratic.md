---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-861: PDF lazy bfrange lookup is O(ranges × codes)

## 症状

`extractPdfText` 的 CMap 查询在 ranges 与 content codes 同时翻倍时耗时约 4 倍：2,000×10,000 → 40 ms，4,000×20,000 → 307 ms，8,000×40,000 → 916 ms，16,000×80,000 → 5,596 ms（PDF 656,444 B）。按 64 MiB 预算外推可到小时级。Round 1 只把 Map 枚举改成懒范围，未消除线性扫描。

## 根因

BUG-824 把 `CMap` 的 `bfrange` 改成 `CMapRangeMapping[]` 懒存储，但 `lookupFontCMap()` 对每个未命中的 code chunk 线性扫描 `cmap.ranges`（`decodeHexPayload` 对每个 key 调用）。ranges 覆盖 0..N-1 而 content 全是 `FFFF` 永不命中时，每次查询扫完全部 ranges → O(ranges × codes)。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-03-pdf-lazy-range-quadratic.ts`

```text
2000×10000=40ms  4000×20000=307ms  8000×40000=916ms  16000×80000=5596ms
```

## 本该红的检查

Round 1 的 CMap 回归只测 1,000 ranges 的堆/OOM；没有「ranges 与 codes 同时翻倍，耗时增长应受控」的时间缩放断言，也没有永不命中 code 的用例。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: `PDF bfrange lookup stays linear in ranges and codes`
- 必须保持：合法 CMap（含 CJK、UTF-16）的解码结果。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-pdf.ts`（`lookupFontCMap` / `decodeHexPayload` / `CMapRangeMapping`）
- 契约：`openspec/changes/archive/2026-12-20-bounded-untrusted-parsing/proposal.md`「固定预算、线性」
