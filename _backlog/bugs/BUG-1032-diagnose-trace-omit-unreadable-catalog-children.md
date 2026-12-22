---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-session-trace-fidelity
---

# BUG-1032: `diagnoseRun` and `trace.childSessionsForRun` silently omit corrupt, missing, and BOM-header cataloged children

## 症状

当 Lead 的 `subagent/catalog` 明确记录了子会话 ID，但子会话日志损坏、缺失或因 BOM 导致 header 为 `null` 时：
1. `diagnoseRun`（`loadBucketTree`）同时静默吞掉损坏的 `.zstd` 子日志与缺失的子目录，报告 `{ sessionsCount: 1, sessionIds: ['session-lead-1'], smells: [], consistency: [] }`（零警告、零 smell、零 consistency 问题，对比缺失 Lead 时会发出 `unreadable-session` smell）。
2. `trace.childSessionsForRun` 仅返回损坏的 `.zstd` 子会话（`unavailable: 'bad zstd framing'`），但静默丢弃了缺失的子目录以及 header 无法解析（BOM 首行）的子会话。

## 根因

1. `loadBucketTree`（`packages/bizsim-pack/src/lib/trajectory-diagnose.ts`）遇到 `!childDir`、`!childLog` 或 `readEvents(childLog)` 抛错时均直接 `continue` / 空 `catch` 忽略，不向上返回不可读子会话记录。
2. `childSessionsForRun`（`packages/bizsim-pack/src/lib/trace.ts`）依赖的 `childSessionCandidates` 会过滤掉目录不存在的 catalog 子项；且在 `if (!header || header.origin !== 'subagent' || header.parentSession !== leadSessionId) continue` 处将 `!header` 与非子会话混为一谈，静默跳过。

边界：真正的 `mode: 'external'` catalog 条目仍不得被当作缺失本地日志误报；可读子会话行为保持不变。`BUG-964` 处理的是不可读额外子目录，未覆盖 `diagnoseRun`、缺失 catalog 子目录与 `header === null`。

## 复现

创建有效 v12 run（`session_id: 'session-lead-1'`），Lead 日志 `subagent/catalog` 记录三个子 ID：损坏 `.zstd` 的 `11111111-...`、目录缺失的 `22222222-...`、首行带 `\uFEFF` 的 `33333333-...`：
- `diagnoseRun(runDir, { home: fakeHome })`:
  - Observed: `{ sessionsCount: 1, sessionIds: ['session-lead-1'], smells: [], consistency: [] }`
  - Expected: 对不可读/缺失的本地 cataloged 子会话发射显式 smell（或 `unavailable` 诊断）。
- `trace.childSessionsForRun(runDir, 'session-lead-1')`:
  - Observed: 仅返回 `11111111-...`（`unavailable: 'bad zstd framing'`），静默丢弃 `22222222-...` 与 `33333333-...`
  - Expected: 三者均应以 `unavailable` 记录或显式报错，不得静默消失。

## 本该红的检查

现有 `trace` 与 `trajectory-diagnose` 测试未对本地 cataloged 子会话缺失目录或 `header === null` 做覆盖断言。

## 修复编组

- 编组: cluster
- 共同契约: 会话日志、trace 与轨迹诊断（`session-log.ts`、`trace.ts`、`trajectory-diagnose.ts`）必须容错解析边界输入、一致统计错误与时间指标，不得静默丢弃子会话故障。
- 同组: BUG-1020, BUG-1030, BUG-1031, BUG-1032, BUG-1033
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-whatif-math-parity（不同 owner 与契约）

## 修好判据

- 永久回归: `tests/lib/run/trajectory-diagnose.e2e.ts :: diagnoseRun flags corrupt and missing cataloged children`
- 永久回归: `tests/lib/run/trace.e2e.ts :: childSessionsForRun reports missing and unreadable-header cataloged children as unavailable`
- 必须保持：`mode: 'external'` catalog 条目不会产生本地缺失告警。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`（`loadBucketTree`, `diagnoseRun`）
- `packages/bizsim-pack/src/lib/trace.ts`（`childSessionsForRun`）
- `packages/bizsim-pack/src/lib/session-log.ts`（`childSessionCandidates`）
- 本轮来源：Round 6 Lane D（BUG-964 follow-up）。
