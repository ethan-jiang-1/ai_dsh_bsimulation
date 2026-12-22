---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cli-flags-contract
---

# BUG-1007: CLI --json flag silently ignored by trace --events, trace --write, and brief --write

## 症状

以下三个公开 CLI 命令组合都接受 `--json` 且退出码为 `0`，但实际向 stdout 输出非 JSON 纯文本，且没有任何互斥或忽略提示：
1. `bsim trace <runDir> --events --json` 输出 `'no session log to replay'` 或纯文本时间线行。
2. `bsim trace <runDir> --write --json` 输出 `wrote <path>/TRACE.md`。
3. `bsim brief <runDir> --write --json` 输出裸 64 位 hex digest。

这与 `bsim trace --orphans --json`、`bsim pack --out ... --json`（`BUG-966` 修复后的契约）等 CLI JSON 输出契约不一致。

## 根因

Trigger → mechanism → symptom：
- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` 的 `trace.run` 在 `else if (flags.json)` 之前优先匹配 `if (flags.events)` 与 `else if (flags.write)`，直接写出纯文本并返回 `0`。
- `packages/bizsim-pack/scripts/bsim/commands/brief.ts` 的 `brief.run` 在 `if (flags.write)` 分支内直接输出 `${result.digest}\n` 并返回 `0`，忽略了 `flags.json`。

Owner：`packages/bizsim-pack/scripts/bsim/commands/ledger.ts`（`trace`）与 `packages/bizsim-pack/scripts/bsim/commands/brief.ts`（`brief`）。

Boundary：
- 不带 `--json` 的 `trace --events`、`trace --write` 与 `brief --write` 输出保持不变。
- 单独的 `trace --json`、`trace --orphans --json` 与 `brief --json` 输出保持不变。

## 复现

1. `trace --events --json` 与 `trace --write --json`（`laneC-repro2.ts` C-11）：创建带有效 `sessions/grp-1/session-c11/session.v4.jsonl` 的案件，分别调用：
   - `trace.run({ positional: ['trace', runDir], flags: { events: true, json: true } })`
   - `trace.run({ positional: ['trace', runDir], flags: { write: true, json: true } })`

观察输出：

```text
C-11 REAL OBSERVED: {
  traceEventsJsonValid: false,
  traceEventsOut: 'no session log to replay',
  traceWriteJsonValid: false,
  traceWriteOut: 'wrote /var/folders/.../ws-c11/runs/case-c11/TRACE.md'
}
```

2. `brief --write --json`：在含合法 `assessment/DECISION.json` 和 `<!-- bizsim:brief:start -->` 标记的 `ASSESSMENT.md` 案件上调用 `brief.run({ positional: ['brief', runDir], flags: { write: true, json: true } })`。

观察输出：

```text
BRIEF_OUT="de289b5bf7583d607c03a3113c22b3c387df4ebb5748997ec65591cbd63db7ca\n"
```

预期输出：传入 `--json` 时输出合法 JSON（或明确以非零退出码拒绝不支持的标志组合）。

## 本该红的检查

**缺失检查面：CLI 参数组合/执行断言**。现有测试只覆盖了 `trace --json`、`trace --orphans --json` 与 `brief --json` 单独使用，未覆盖与 `--events` / `--write` 的组合。

## 修复编组

- 编组: cluster
- 共同契约: CLI 参数解析与 `--json` / 路径标志合同不得静默忽略、覆盖或篡改调用方显式传入的参数。
- 同组: BUG-1007, BUG-1014, BUG-1015

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `trace --events/--write and brief --write honor --json or reject it explicitly`
- boundary：无 `--json` 的既有输出与单独 `--json` 行为保持不变。

## 红绿证据

待修复阶段补齐（当前状态：`调查中`）。

- 先红: pending
- 后绿: pending
- 变异: pending

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`（`trace`）
- `packages/bizsim-pack/scripts/bsim/commands/brief.ts`（`brief`）
- `tests/cli/commands.spec.ts`
- 相关历史卡：`BUG-966`
