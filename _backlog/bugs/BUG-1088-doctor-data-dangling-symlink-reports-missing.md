---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-doctor-and-setup-parity
---

# BUG-1088: doctor --data uses fs.existsSync and reports dangling symlinks as exists: false

## 症状

Within the same `doctor --data --json` output for a dangling `.credentials.yaml` symlink, `checks` reports `FAIL: found symlink` while `data` reports `exists: false, mode: null`.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`dataRow`, `statOf`) follows symlinks via `fs.existsSync`/`statSync`, unlike `checkCredentialsStore` which uses `lstatOf`. Boundary: truly absent paths remain `exists: false`.

## 复现

Create dangling symlink `<home>/.credentials.yaml -> /nonexistent/creds` and run `doctor --data --json`:
- `checks`: `credentials ok: false ("found symlink")`
- `data`: `credentials exists: false, mode: null`

## 本该红的检查

`doctor --data` 测试未注入悬空软链验证与 `checks` 的口径一致。

## 修复编组

- 编组: cluster
- 共同契约: `doctor`, `start`, and `setup-record` must agree with `profileDir` and `vendor/dsh` on `dshArgs`, profile keys, `dsh.bundle.patch`, and `lstat` symlink reporting.
- 同组: BUG-1080, BUG-1081, BUG-1087, BUG-1088

## 修好判据

- 永久回归: `tests/cli/doctor.e2e.ts` :: `reports dangling symlinks as existing via lstat in doctor --data`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`dataRow`, `statOf`)
- 来源：Round 7 Hunter #2。
