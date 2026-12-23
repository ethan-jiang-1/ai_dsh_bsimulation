---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-cli-json-contract
---

# BUG-1084: bsim brief <runDir> --json exits 0 on missing or invalid DECISION.json

## 症状

In read mode, `bsim brief <runDir> --json` returns exit `0` even when `assessment/DECISION.json` is missing (`errors: ["brief: missing assessment/DECISION.json"]`), whereas plain mode throws and exits `2`.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/brief.ts` (`brief.run`) unconditionally returns `0` inside `if (flags.json)` before checking `!status.brief`. Boundary: valid `DECISION.json` continues returning `0` with identical JSON.

## 复现

Fresh run without `assessment/DECISION.json`:
- `brief.run({ positional: ["brief", runA], flags: { json: true } })` → exit `0`, `errors: ["brief: missing assessment/DECISION.json"]`
- `brief.run({ positional: ["brief", runA], flags: {} })` → throws (exit `2`).

## 本该红的检查

缺少 `bsim brief --json` 与普通模式的退出码一致性测试。

## 修复编组

- 编组: cluster
- 共同契约: CLI commands invoked with `--json` must preserve non-zero exit codes on failure and emit structured JSON on stdout rather than empty stdout.
- 同组: BUG-1084, BUG-1085

## 修好判据

- 永久回归: `tests/cli/brief.e2e.ts` :: `exits non-zero under --json when DECISION.json is missing or invalid`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/brief.ts` (`brief.run`)
- 来源：Round 7 Hunter #2。
