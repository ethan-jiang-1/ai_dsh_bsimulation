---
status: 修就绪
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: none
---

# BUG-1126: ensureNativeOxlintConfig drops entire override block when jsPlugins is present, losing native Rust rules

## 症状

In `verify:fast` native-only mode, any `.oxlintrc.json` override that declares `jsPlugins` alongside native Rust lint rules (like `no-var`) is dropped entirely, silently skipping all native rules in that override.

## 根因

`checks/gates/lint.ts` (`ensureNativeOxlintConfig`) filters out the whole override object whenever `entry.jsPlugins.length > 0` instead of stripping only `jsPlugins` and plugin-prefixed rules. Boundary: plugin-free overrides remain unchanged.

## 复现

Input `{ overrides: [{ files: ["src/**/*.ts"], jsPlugins: ["./my-plugin.js"], rules: { "no-var": "error", "my-plugin/rule": "error" } }] }`:
- `ensureNativeOxlintConfig` writes `{"overrides": []}`.

## 本该红的检查

`lint.test.ts` 未断言原生 Rust 规则在与 `jsPlugins` 同组时仍被保留。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/lint.test.ts` :: `preserves native Rust rules when stripping jsPlugins overrides`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `checks/gates/lint.ts` (`ensureNativeOxlintConfig`)
- 来源：Round 7 Hunter #5。
