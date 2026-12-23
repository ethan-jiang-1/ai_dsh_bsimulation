---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-doctor-and-setup-parity
---

# BUG-1087: doctor.bundlePatchProblems rejects valid string-form dsh.bundle.patch

## 症状

`doctor.bundlePatchProblems` reports a valid string-form `dsh.bundle.patch` (`"./cordis.patch.yml"`) as undeclared, diverging from upstream `vendor/dsh` `bundlePatchFiles`.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`bundlePatchProblems`) accepts only `Array.isArray(raw)` instead of normalizing string to `[raw]` per `vendor/dsh/packages/boot/app-boot/src/profile.ts:57`. Boundary: missing/invalid patch files still fail.

## 复现

`bundlePatchProblems("/tmp/nonexistent", { dsh: { bundle: { patch: "./cordis.patch.yml" } } })` → `["installed pack declares no dsh.bundle.patch; its presets and host row will not compose"]`.

## 本该红的检查

缺少与 `vendor/dsh` `bundlePatchFiles` 的双向契约测试。

## 修复编组

- 编组: cluster
- 共同契约: `doctor`, `start`, and `setup-record` must agree with `profileDir` and `vendor/dsh` on `dshArgs`, profile keys, `dsh.bundle.patch`, and `lstat` symlink reporting.
- 同组: BUG-1080, BUG-1081, BUG-1087, BUG-1088

## 修好判据

- 永久回归: `tests/cli/doctor.e2e.ts` :: `accepts string-form dsh.bundle.patch matching vendor/dsh`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`bundlePatchProblems`)
- `vendor/dsh/packages/boot/app-boot/src/profile.ts` (read-only authority)
- 来源：Round 7 Hunter #2（RE-51 双向模拟器/契约对齐审计）。
