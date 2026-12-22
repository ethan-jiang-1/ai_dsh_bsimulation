---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-session-trace-fidelity
---

# BUG-1033: `trajectory-diagnose.ts` drops ISO timestamps, clobbers duplicate `callId`, and hides `data.error.code` without `isError`

## 症状

`diagnoseExportZip` / `diagnoseRun` 在分析会话日志时存在三处指标失真：
1. 忽略 ISO 字符串格式的 `event.time`（`step/start` `"2026-12-01T00:00:00Z"` → `assistant/message` `"2026-12-01T00:00:05Z"`）：`llmMs` 统计为 `0`（预期 `5000`），且 `wallClockMs` 与宿主事件时间窗口过滤一并退化。
2. 相同 `callId` 的并发/重复 `tool/call` 会覆盖 `pendingCalls` Map 中前一条记录，使首个调用永不关联结果、耗时统计丢弃。
3. `tool/result` 包含 `data.error: { code: 'E_CUSTOM' }` 但省略 `isError: true` 时，`errorCodes` 计数为 `{ E_CUSTOM: 1 }` 而 `toolErrors` 仍为 `0`。

## 根因

均位于 `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`：
1. `eventTimeOf` 仅接受 `typeof event.time === 'number'`（对比 `session-log.ts` 明确允许 `string | number`），未解析有效 ISO 时间字符串。
2. `applyToolEvent` 使用 `acc.pendingCalls.set(callId, callRecord)` 直接覆盖既有未决调用，而非队列或仅匹配最先/独立追踪。
3. `applyToolEvent` 仅以 `msg.isError === true || data.isError === true` 判定 `isErr`，未将携带 `errorCode`（`data.error.code`）的错误结果纳入或显式一致性处理。

边界：合法毫秒时间戳、`callId` 唯一且正常配对的调用及普通成功 `tool/result` 统计保持不变。

## 复现

将以下 JSONL 打包为 export ZIP（`session.v4.jsonl`）并调用 `diagnoseExportZip`：

```json
{"type":"session","id":"session-1","cwd":"/tmp/ws","agentPreset":"lead"}
{"type":"step/start","time":"2026-12-01T00:00:00Z"}
{"type":"assistant/message","time":"2026-12-01T00:00:05Z","data":{"usage":{"inputTokens":100,"outputTokens":20}}}
{"type":"tool/call","time":1000,"data":{"callId":"dup","name":"first_tool","arguments":{}}}
{"type":"tool/call","time":2000,"data":{"callId":"dup","name":"second_tool","arguments":{}}}
{"type":"tool/result","time":2500,"data":{"callId":"dup","isError":true,"content":"fail1"}}
{"type":"tool/result","time":2600,"data":{"callId":"dup","error":{"code":"E_CUSTOM"},"content":"no-isError"}}
{"type":"turn/end","time":"2026-12-01T00:00:10Z","data":{"reason":{"kind":"completed"}}}
```

- Observed: `{ toolCalls: 2, toolErrors: 1, errorCodes: { E_CUSTOM: 1 }, llmMs: 0, toolMs: 500, wallClockMs: 1600 }`
- Expected: `llmMs: 5000`；两次重复 `callId` 调用均正确关联结果；`errorCodes` 与 `toolErrors` 计数一致。

## 本该红的检查

现有诊断测试只使用数值毫秒时间戳、唯一 `callId` 以及显式 `isError: true` 的工具错误样本。

## 修复编组

- 编组: cluster
- 共同契约: 会话日志、trace 与轨迹诊断（`session-log.ts`、`trace.ts`、`trajectory-diagnose.ts`）必须容错解析边界输入、一致统计错误与时间指标，不得静默丢弃子会话故障。
- 同组: BUG-1020, BUG-1030, BUG-1031, BUG-1032, BUG-1033
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-whatif-math-parity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/evidence/trajectory-diagnose.spec.ts :: parses ISO timestamps, handles duplicate callId, and aligns errorCode with toolErrors
- 必须保持：毫秒时间戳与唯一 `callId` 统计完全不变。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`（`eventTimeOf`, `applyToolEvent`）
- 本轮来源：Round 6 Lane D（session/trace fuzzing）。
