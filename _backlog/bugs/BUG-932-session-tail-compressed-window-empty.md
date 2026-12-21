---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
---

# BUG-932: The tail window still returns '' when the valid last frame is compressed larger than 128 KiB

## 症状

BUG-864 (P1) — a valid frame over the window must still yield its last committed line (or at least the correct cwd); run/gates spec — the session's last committed working directory is another run ... THEN TRACE.md labels the foreign session as another directory and not this run.

A valid last frame compressed to 205,306 B (raw 273,181 B) with the 128 KiB tail window: `readSessionTailText` returns '' (hasMove=false); a window that reaches the frame start (206330) and `readSessionText` both find the committed `workspace-root/change` line. Observed tail(128KiB) len=0 hasMove=false; tail(206330) len=206330 hasMove=true.

## 根因

BUG-864's fix removed the decompressed-output cap, but `readSessionTailText` (session-log.ts:343-349) still only finds frames whose start is inside the 128 KiB window: it scans the window for ZSTD_MAGIC, takes the last match, and returns '' when there is none. If the last valid frame is larger than the window compressed (e.g. 200 KB incompressible tool result), its start is before the window. `tailWorkingDirectory` then returns null and the head cwd wins.

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-05-session-tail-compressed-window.ts`

## 本该红的检查

The round-2 test asserts `bigFrame.length < 128 * 1024` ("the whole compressed frame must fit the tail window"), so this boundary is excluded by construction. Add a valid frame compressed >128 KiB and assert the tail still has the last cwd line.

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: a compressed frame larger than the tail window still yields its last committed lines
- 必须保持：The existing sub-window big-frame test stays green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts` (`readSessionTailText`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

