---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-doctor-and-setup-parity
---

# BUG-1080: doctor and start execute first dshArgs flag string instead of setup.dsh

## 症状

When `setup.json` records any flag in `dshArgs` (e.g. `["--fake-flag"]`), both `bsim doctor` and `bsim start --dry-run` pick `"--fake-flag"` as the executable instead of `setup.dsh` and drop remaining args.

## 根因

`packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`doctor.run`) and `packages/bizsim-pack/scripts/bsim/commands/start.ts` (`start.run`) blindly select `setup?.dshArgs?.find(entry => typeof entry === "string")` as executable without checking whether `setup.dsh` is Node and `dshArgs[0]` is a `.mjs`/`.js` script. Boundary: valid `node <script.mjs>` invocations stay supported.

## 复现

`setup.json` with `dsh: "/bin/echo"`, `dshArgs: ["--fake-flag"]`:
- `doctor.run` → `dsh: ok: false, "--fake-flag --version failed"`
- `start.run({ "dry-run": true })` → `{"file":"--fake-flag","args":["--profile","bizsim",...]}`

## 本该红的检查

`doctor`/`start` 单元测试未覆盖含 flag 的 `setup.dshArgs`。

## 修复编组

- 编组: cluster
- 共同契约: `doctor`, `start`, and `setup-record` must agree with `profileDir` and `vendor/dsh` on `dshArgs`, profile keys, `dsh.bundle.patch`, and `lstat` symlink reporting.
- 同组: BUG-1080, BUG-1081, BUG-1087, BUG-1088

## 修好判据

- 永久回归: tests/cli/doctor-start.e2e.ts（待修时落测） :: `preserves setup.dsh when dshArgs starts with a flag`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/doctor.ts` (`doctor.run`)
- `packages/bizsim-pack/scripts/bsim/commands/start.ts` (`start.run`)
- 来源：Round 7 Hunter #2。
