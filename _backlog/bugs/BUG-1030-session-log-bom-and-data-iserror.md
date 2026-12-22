---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-session-trace-fidelity
---

# BUG-1030: `session-log.ts` UTF-8 BOM drops `session` header and misses `data.isError === true`

## 症状

1. 当 JSONL 会话日志首行以 UTF-8 BOM（`\uFEFF`）开头时，`session-log.ts` 静默丢弃 `session` 头事件：
   - `readSessionHeader(bomLog)` → `null`
   - `summarizeSessionLog(bomLog)` → `{ eventCount: 3, skippedLines: 1, cwd: null, agentPreset: null, ... }`
   （直接导致 `attachSession`、`findWorkspaceSessions`、`trace.childSessionsForRun` 丢失会话身份与 cwd。）
2. 当 `tool/result` 事件将 `isError: true` 直接放在 `data` 上（而非 `data.message`）时：
   - `summarizeSessionLog(bomLog)` → `{ toolErrors: 0, lastError: null }`
   - `sessionTimeline(bomLog)` → `[{ type: 'tool/result', time: 1500, detail: 'ok' }]`
   （与 `trajectory-diagnose.ts` 对 `msg.isError === true || data.isError === true` 的统计口径矛盾。）

## 根因

位于 `packages/bizsim-pack/src/lib/session-log.ts`：
1. `createEventLineFeeder` 对 `line.trim()` 判空后将**未 trim 的原始 `line`** 传入 `JSON.parse(line)`，`\uFEFF` 触发 `SyntaxError` 并计入 `skippedLines`。
2. `sessionTimeline` 与 `summarizeSessionLog` 仅检查 `msg?.isError === true`，忽略 `data.isError === true`。

边界：真正损坏的 JSON 行仍必须跳过并计入 `skippedLines`；正常无 BOM 日志与 `data.message.isError === true` 统计不变。

## 复现

写入包含以下 4 行的 `bom.jsonl` 并调用 `readSessionHeader`、`summarizeSessionLog`、`sessionTimeline`：

```text
\uFEFF{"type":"session","id":"session-1","cwd":"/tmp/ws","agentPreset":"lead"}
{"type":"tool/call","time":1000,"data":{"callId":"c1","name":"bash","arguments":{"command":"echo hi"}}}
{"type":"tool/result","time":1500,"data":{"callId":"c1","isError":true,"content":"BOOM"}}
{"type":"turn/end","time":2000,"data":{"reason":{"kind":"completed"}}}
```

- Observed: `readSessionHeader=null`; `summarizeSessionLog={ eventCount: 3, skippedLines: 1, cwd: null, agentPreset: null, toolErrors: 0, lastError: null }`; `sessionTimeline=[{ type: 'tool/result', time: 1500, detail: 'ok' }]`
- Expected: 正确解析 `session` 头（`cwd: '/tmp/ws'`, `agentPreset: 'lead'`, `skippedLines: 0`），且 `toolErrors: 1`, `lastError: 'BOOM'`, timeline 标记 `ERROR BOOM`。

## 本该红的检查

现有 `session-log` 测试未覆盖带 UTF-8 BOM 的日志首行，也未覆盖 `data.isError` 扁平形状的 `tool/result`。

## 修复编组

- 编组: cluster
- 共同契约: 会话日志、trace 与轨迹诊断（`session-log.ts`、`trace.ts`、`trajectory-diagnose.ts`）必须容错解析边界输入、一致统计错误与时间指标，不得静默丢弃子会话故障。
- 同组: BUG-1020, BUG-1030, BUG-1031, BUG-1032, BUG-1033
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-whatif-math-parity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/evidence/session-log.spec.ts :: handles UTF-8 BOM header and flat data.isError tool results
- 必须保持：无 BOM 日志、畸形 JSON 行跳过计数与 `data.message.isError` 行为不变。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts`（`createEventLineFeeder`, `sessionTimeline`, `summarizeSessionLog`, `firstSessionEvent`）
- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`（`applyToolEvent` 口径参考）
- 本轮来源：Round 6 Lane D（session-log fuzzing）。
