# Tasks

## 1. Own the port

- [x] 1.1 Red: `tests/cli/setup.e2e.mjs` :: `the doctor command setup prints for a no-workspace setup exits 0` fails with `FAIL port: 3132 is in use`
- [x] 1.2 Hold or detect `127.0.0.1:3132` and append `--no-port` to the printed doctor command
- [x] 1.3 Keep `doctor` and `setup` product behavior unchanged

## 2. Sighting

- [x] 2.1 Real entry: `node checks/test/run.mjs --all` with 3132 held; the setup case passed (full suite had one unrelated doc-contract failure, see Delivery Record)
- [x] 2.2 Falsifier: remove `doctorArgs.push('--no-port')`; the targeted test must go red; restore it
- [x] 2.3 Boundary: `doctor` without `--no-port` exits 1 with `FAIL port: 3132 is in use` while the test holds the port

## Delivery Record

- 外部行为: the setup doctor case passes while 3132 is busy; doctor's explicit port check is unchanged and has its own passing boundary case.
- 影响面: `tests/cli/setup.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: targeted case RED (with the test holding 3132, before the append) and GREEN (after); boundary case `doctor fails its explicit port check when 3132 is in use` 1/1; `node checks/test/run.mjs --all` (180 files, 57.3s; the setup case passed; one unrelated `doc-contract` failure named `openspec/AGENTS.md`, a concurrent edit outside this change); `prove-red` RED then GREEN after the boundary assertion and patch update
- 证据坐标: `tests/cli/setup.e2e.mjs` :: `the doctor command setup prints for a no-workspace setup exits 0` and `doctor fails its explicit port check when 3132 is in use`; `prove-red` output RED `not ok 1` then GREEN
- 先红检查: the targeted case failed with `FAIL port: 3132 is in use`, `1 !== 0`, while `withPortBusy` held 3132
- 未执行的检查: full-suite green is deferred to the Wave 5 re-run because the current failure is in a concurrent `openspec/AGENTS.md` edit, not this change

## Deviation Register

- none: no deviation
