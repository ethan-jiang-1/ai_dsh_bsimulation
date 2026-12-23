---
status: 修就绪
opened: 2026-12-23
severity: P1
source: toolchain
fix: round7-harness-gates-and-runners
family: none
---

# BUG-1127: runtime-clean coerces empty --ttl-days "" / --keep-logs "" to 0, disabling cleanup retention

## 症状

Passing `--ttl-days "" --keep-logs ""` silently coerces both flags to `0` (`Number("") === 0`), disabling TTL and log retention and scheduling all `tmp/` entries and logs for deletion (also accepts fractional values like `1.5`).

## 根因

`tools/dev/runtime-clean.ts` (`parseCli`) uses `Number(argv[idx + 1])` without rejecting blank strings or non-integers. Boundary: explicit `0` or positive integers stay accepted per CLI contract.

## 复现

`node tools/dev/runtime-clean.ts --ttl-days "" --keep-logs ""` exited `0` (dry-run) accepting both empty flags (`573 target(s), 139.0 MB`).

## 本该红的检查

`runtime-clean.test.ts` 缺少空串与非整数数值参数反例。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/dev/runtime-clean.test.ts` :: `rejects empty or non-integer --ttl-days and --keep-logs flags`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `tools/dev/runtime-clean.ts` (`parseCli`)
- 来源：Round 7 Hunter #5。
