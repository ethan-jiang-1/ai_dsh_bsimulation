---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-doctor-and-setup-parity
---

# BUG-1081: readSetupRegistry accepts ./../node_modules profile names and crashes doctor --json

## 症状

A `setup.json` containing profile name `".."`, `"."`, or `"node_modules"` passes `readSetupRegistry`, then throws an unhandled `Error: invalid profile name: ".."` in `doctor --json` outside its structured `setupError` catch.

## 根因

`packages/bizsim-pack/src/lib/setup-record.ts` (`readSetupRegistry`, `validateSetupRecord`) only forbids `""`, `"/"`, and `"\\"`, while `packages/bizsim-pack/scripts/bsim/env.ts` (`profileDir`) also rejects `"."`, `".."`, and `"node_modules"`. Boundary: valid profile slugs remain accepted.

## 复现

Write `setup.json` with `schema: 2, profiles: { "..": { ... profile: ".." } }`:
- `readSetupRegistry(home)` accepts `[".."]`
- `doctor.run({ flags: { home, "no-port": true, json: true } })` throws unhandled `Error: invalid profile name: ".."` (exit `2`, empty stdout).

## 本该红的检查

`setup-record` schema 与 `profileDir` 之间缺少共享校验及 `doctor --json` 负向用例。

## 修复编组

- 编组: cluster
- 共同契约: `doctor`, `start`, and `setup-record` must agree with `profileDir` and `vendor/dsh` on `dshArgs`, profile keys, `dsh.bundle.patch`, and `lstat` symlink reporting.
- 同组: BUG-1080, BUG-1081, BUG-1087, BUG-1088

## 修好判据

- 永久回归: `tests/cli/doctor.e2e.ts` :: `reports invalid setup profile names as structured setup-record failure`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/lib/setup-record.ts` (`readSetupRegistry`, `validateSetupRecord`)
- `packages/bizsim-pack/scripts/bsim/env.ts` (`profileDir`)
- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`doctor.run`)
- 来源：Round 7 Hunter #2。
