# Tasks

## 1. Doctor says what the guide promises

- [x] 1.1 Red: `tests/cli/doctor-checks.e2e.mjs` :: `doctor names the profile mode and warns when a shared profile is unconfined`
- [x] 1.2 `mode` and `confinement` checks in `doctor.mjs` (shared + unconfined = warning)
- [x] 1.3 Update `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `bsim doctor --json` on a shared/unconfined record shows both checks; a dedicated record has no warning
- [x] 2.2 Falsifier: remove the two `add(...)` calls; the regression goes red

## Delivery Record

- 外部行为: `bsim doctor` reports the recorded profile mode and warns when a shared profile has no workspace confinement, as its guide documents; every existing check, id, and the exit code are unchanged.
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `tests/cli/doctor-checks.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红：`doctor --json` 里没有 mode/confinement 两项；修复后测试绿，setup/doctor 16/16；`--json` 多两项；既有检查与退出码不变。
- 证据坐标: `tests/cli/doctor-checks.e2e.mjs` :: `doctor names the profile mode and warns when a shared profile is unconfined`
- 先红检查: doctor printed neither check
- 未执行的检查: none

## Deviation Register

- none: no deviation
