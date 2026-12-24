---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-ingest-truth
family: session-trace-read-fidelity
---

# BUG-1165: A >1 MiB first zstd frame makes readSessionHeader return null and a catalogued child unavailable

## 症状

合法 log 的 first frame 解压后 1.5 MiB 时：`readSessionHeader` 两个 overload 都返回 null，
而 `summarizeSessionLog` 正常读（cwd/preset/turn-end 都有）。后果：`childSessionsForRun` 把已登记的 child
标成 `unavailable:"session header unreadable or missing"`；`listChildSubagents` → `[]`；
`findWorkspaceSessions` 跳过它。阈值：1,048,102 能读、1,050,102 → null。

```text
decompressed bytes 1500132 compressed 178
readSessionHeader -> null
summarizeSessionLog -> { eventCount: 2, cwd: '/tmp/ws', agentPreset: 'lead', lastTurnOutcome: 'end' }
childSessionsForRun ... "unavailable": "session header unreadable or missing"
```

## 根因

`session-log.ts` 的 `HEADER_HEAD_BYTES=1 MiB`：`readHeadFrames` 会把压缩读扩到 8 MiB，
但 `forEachBoundedZstdFrame` 拿 `maxFrameBytes: HEADER_HEAD_BYTES`；能 fit 已扩 read 的 frame
被拒后静默当作“没有 header”。边界：<1 MiB 的 first frame 正常。

owner: `packages/bizsim-pack/src/lib/session-log.ts`（`HEADER_HEAD_BYTES` / `readHeadFrames`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/ingest-parsers/t-zstd-fat-frame.ts
pnpm exec tsx runtime/bughunt/ingest-parsers/t-zstd-threshold.ts
pnpm exec tsx runtime/bughunt/ingest-parsers/t-zstd-child.ts
```

## 本该红的检查

fat-first-frame 测试只用 ~400 KiB（<1 MiB）；没有 `HEADER_HEAD_BYTES` 边界测试。

## 修复编组

- 编组: cluster
- 共同契约: Ingest and session evidence readers must read their formats faithfully: goal clear tombstones, indirect PDF content arrays, multiline quoted TSV, escaped GFM cells, fat zstd headers, frozen summary shape, BP budget and CDATA text.
- 同组: BUG-1161, BUG-1162, BUG-1163, BUG-1164, BUG-1165, BUG-1166, BUG-1167, BUG-1168
- 类别: session-trace-read-fidelity
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/lib/run/round8-ingest-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— >1 MiB first frame 的合法 log 必须能读 header，不得标 unavailable。
- 保持绿色: <1 MiB 的 header 读取不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts`
- 来源：Round 8 ingest-parsers hunter。
