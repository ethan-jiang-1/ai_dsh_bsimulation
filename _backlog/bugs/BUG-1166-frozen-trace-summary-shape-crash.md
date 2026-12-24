---
status: 调查中
opened: 2026-12-25
severity: P2
source: contract
fix: none
family: none
---

# BUG-1166: isFrozenTraceRecord accepts summary:{} and traceRun dies with a TypeError

## 症状

`{"schema":1,"frozen_at":"x","summary":{}}` 被当作 `FrozenTraceRecord` 返回；没有 live log 时
`traceRun` 抛 `TypeError: Cannot read properties of undefined (reading 'turns')`，不是命名的诊断。
`trajectory-diagnose` 的 `checkProjectionConsistency` 同样读 `frozen.summary.counts`。

```text
readTraceSummary: {"schema":1,"frozen_at":"x","summary":{}}
traceRun threw: TypeError Cannot read properties of undefined (reading 'turns')
```

## 根因

`trace.ts` 的 `isFrozenTraceRecord` 只校验 `schema` 与 `isRecord(summary)`，不校验
`TraceSummarySnapshot` 字段（`eventCount`、`skippedLines`、`counts`）。

owner: `packages/bizsim-pack/src/lib/trace.ts`（`isFrozenTraceRecord`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/ingest-parsers/t-frozen-summary.ts
```

## 本该红的检查

没有测试破坏 frozen summary 的形状。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— summary:{} 必须被拒或降级为命名诊断，不得 TypeError。
- 保持绿色: 合法 frozen record 仍可读。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/trace.ts`
- 来源：Round 8 ingest-parsers hunter。
