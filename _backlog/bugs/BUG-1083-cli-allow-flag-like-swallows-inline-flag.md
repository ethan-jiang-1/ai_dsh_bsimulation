---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: none
---

# BUG-1083: parseCommand and isHelpRequest fail to strip =value when checking knownFlag

## 症状

Passing `--text --source=system` swallows `--source=system` as the literal value of `--text`, and `feedback runA --text --source=system --help` prints full help instead of rejecting the missing `--text` value.

## 根因

`packages/bizsim-pack/scripts/bsim/args.ts` (`parseCommand`) and `packages/bizsim-pack/scripts/bsim/cli-main.ts` (`isHelpRequest`) check `Object.hasOwn(schema, next.slice(2))` without stripping `=value`. Boundary: arbitrary non-flag text values starting with `--` remain allowed for `allowFlagLike` flags.

## 复现

- `parseCommand(["--text", "--source=system"], { text: { type: "string", allowFlagLike: true }, source: { type: "string" } })` → `{"positional":[],"flags":{"text":"--source=system"}}`
- `cliMain(["feedback", runA, "--text", "--source=system", "--help"])` → prints help instead of error.

## 本该红的检查

CLI `args.ts` 测试未覆盖 `allowFlagLike` 后紧跟 `--known=value` 的情况。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/cli/args.spec.ts（待修时落测） :: `recognizes --flag=value after allowFlagLike options`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/args.ts` (`parseCommand`)
- `packages/bizsim-pack/scripts/bsim/cli-main.ts` (`isHelpRequest`)
- 来源：Round 7 Hunter #2。
