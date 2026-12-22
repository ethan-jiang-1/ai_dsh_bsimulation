---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round6-session-trace-fidelity
---

# BUG-1020: `trajectory-diagnose.ts` `extractText` crashes with stack overflow on deeply nested content

## 症状

调用 `diagnoseExportZip`（或 `diagnoseRun`）分析包含深层嵌套 `content` 数组的 `tool/result` 会话事件时，进程直接崩溃抛出 `RangeError: Maximum call stack size exceeded`。

## 根因

`extractText`（`packages/bizsim-pack/src/lib/trajectory-diagnose.ts`）递归遍历 `Array` 与 `value.content` 时没有深度上限或迭代保护（对比 `packages/bizsim-pack/src/lib/session-log.ts` 中的 `contentText` 已限制 `depth > 5`）。

边界：常规 1–5 层嵌套的文本块（`[{ type: 'text', text: '...' }]`、`{ content: [...] }`）必须保持完全一致的文本提取结果。

## 复现

构建包含 `session.v4.jsonl` 的 export ZIP，内含单行：

```json
{"type":"tool/result","data":{"callId":"c1","isError":true,"content":[[[...12000层... "x" ...]]]}}
```

调用 `diagnoseExportZip(zipPath)`：
- Observed: `depth=12000 CRASHED: RangeError: Maximum call stack size exceeded`
- Expected: 在受控深度上限处截断并返回诊断报告，不崩溃。

## 本该红的检查

现有 `trajectory-diagnose` 测试只使用浅层结构事件，缺少深层嵌套 JSON 负载的 fail-safe 回归测试。

## 修复编组

- 编组: cluster
- 共同契约: 会话日志、trace 与轨迹诊断（`session-log.ts`、`trace.ts`、`trajectory-diagnose.ts`）必须容错解析边界输入、一致统计错误与时间指标，不得静默丢弃子会话故障。
- 同组: BUG-1020, BUG-1030, BUG-1031, BUG-1032, BUG-1033
- 不并组: round6-pdf-parser-bounds / round6-ooxml-zip-ingest / round6-whatif-math-parity（不同 owner 与契约）

## 修好判据

- 永久回归: tests/lib/evidence/trajectory-diagnose.spec.ts :: extractText survives deeply nested tool/result content
- 必须保持：常规嵌套结构的 `tool/result` 文本提取不变。

## 红绿证据

- 待调查/修复后填写（`status: 调查中`）。

## 修复关联

- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`（`extractText`）
- `packages/bizsim-pack/src/lib/session-log.ts`（`contentText` 参考深度限制）
- 本轮来源：Round 6 Lane D（session/trace fuzzing）。
