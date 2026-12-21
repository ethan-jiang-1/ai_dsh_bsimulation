---
status: 修就绪
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-860: zstd bound is per-frame only: concatenated frames decompress without a total budget

## 症状

一份 4 帧、5,196 字节的 zstd 会话日志经 `readSessionText` 解出 **167,772,160 字符**（约 160 MiB）并在约 0.2 s 内返回；`--max-old-space-size=128` 下进程 exit 134（OOM）。`forEachSessionEvent` 同样消费 4 个 40 MiB 帧（events 0, skipped 0）。Round 1 的「每个 untrusted 解码器有固定预算」只把单帧上限设为 64 MiB，没有任何跨帧总量上限。

## 根因

`session-log.ts` 的 `MAX_ZSTD_FRAME_BYTES = 64 MiB` 只作为每一帧 `zstdDecompressSync` 的 `maxOutputLength` 传入 `decompressZstdFrames()` / `forEachSessionEvent()`；N 个各 ≤64 MiB 的帧被逐帧全部解压并 `Buffer.concat`（或累积进 `carry`），总输出无上限。boundary: 单帧超限仍必须拒绝，合法多帧日志的完整内容必须保持可读。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-02-zstd-multiframe-total.ts 4`

```text
frames 4 compressedBytes 5196 expectedDecompressed 167772160
readSessionText chars 167772160 ms 183
node --max-old-space-size=128 ... 4  -> exit 134 (OOM)
```

## 本该红的检查

Round 1 回归只断言「单帧 >64 MiB 抛错」；没有「两帧 40 MiB 的总预算必须失败或截断」的聚合断言。缺的是跨帧总预算（aggregate budget）这一检查面。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: `concatenated zstd frames share one output budget`
- 必须保持：单帧超限拒绝、合法多帧的尾部窗口读取。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts`（`decompressZstdFrames` / `forEachSessionEvent` / `readSessionText` / `readSessionTailText`）
- 契约：`openspec/changes/archive/2026-12-20-bounded-untrusted-parsing/proposal.md`「每一个 untrusted input 解码器都有固定预算」
