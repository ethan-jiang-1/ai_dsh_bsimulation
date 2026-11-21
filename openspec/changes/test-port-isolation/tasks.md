# Tasks

## 1. Own the port

- [x] 1.1 Red: `tests/cli/setup.e2e.mjs` :: `the doctor command setup prints for a no-workspace setup exits 0` fails with `FAIL port: 3132 is in use`
- [x] 1.2 Hold or detect `127.0.0.1:3132` and append `--no-port` to the printed doctor command
- [x] 1.3 Keep `doctor` and `setup` product behavior unchanged

## 2. Sighting

- [ ] 2.1 Real entry: `node checks/test/run.mjs --all` with the dev GUI on 3132; record the case result
- [ ] 2.2 Falsifier: remove `doctorArgs.push('--no-port')`; the targeted test must go red; restore it

## Delivery Record

- 外部行为: the setup doctor case passes while 3132 is busy; doctor's explicit port check is unchanged.
- 影响面: `tests/cli/setup.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: targeted case RED (with the test holding 3132, before the append) and GREEN (after); `node checks/test/run.mjs --all` (pending); `prove-red` (pending)
- 证据坐标: `tests/cli/setup.e2e.mjs` :: `the doctor command setup prints for a no-workspace setup exits 0`
- 先红检查: the targeted case failed with `FAIL port: 3132 is in use`, `1 !== 0`, while `withPortBusy` held 3132
- 未执行的检查: full suite and `prove-red` recorded below after landing

## Deviation Register

- none: no deviation
