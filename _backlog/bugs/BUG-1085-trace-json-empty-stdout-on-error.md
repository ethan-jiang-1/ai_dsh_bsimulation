---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-cli-json-contract
---

# BUG-1085: bsim trace --events/--orphans --json emits empty stdout on error branches

## 症状

When `DSH_HOME` is unset, the session log is missing/unreadable, or `findWorkspaceSessions` fails, `bsim trace --events --json` and `--orphans --json` emit plain-text stderr and empty stdout, breaking JSON-parsing callers.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/ledger.ts` (`trace.run`) emits JSON for `!facts.state.session_id` but forgets the `flags.json` path on the subsequent `logError`, `!lookup?.home`, `!lookup.log`, and `--orphans` failure branches. Boundary: exit code remains non-zero.

## 复现

With `state.session_id = "session-123"` and `DSH_HOME`/`BSIM_HOME` unset:
- `trace.run({ positional: ["trace", runA], flags: { events: true, json: true } })` → exit `2`, `stdout: ""`, `stderr: "bsim: DSH_HOME is unset..."`.

## 本该红的检查

`trace --json` 测试未覆盖 `DSH_HOME` 缺失与日志不可读分支的 stdout JSON 合法性。

## 修复编组

- 编组: cluster
- 共同契约: CLI commands invoked with `--json` must preserve non-zero exit codes on failure and emit structured JSON on stdout rather than empty stdout.
- 同组: BUG-1084, BUG-1085

## 修好判据

- 永久回归: tests/cli/trace.e2e.ts（待修时落测） :: `emits valid JSON error payload on stdout for all trace --json failures`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/ledger.ts` (`trace.run`)
- 来源：Round 7 Hunter #2。
