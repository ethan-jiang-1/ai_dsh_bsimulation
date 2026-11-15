# Tasks

## 1. Default home

- [x] 1.1 Red: `tests/cli/init-workspace.e2e.mjs` :: `init refuses the default global DSH home when DSH_HOME is unset`
- [x] 1.2 Add `dshHomeRoots()`; use it in `protectedCaseRoots` and `assertCaseRoot`
- [x] 1.3 Use the same roots in `refuseProtected` alongside the caller's home

## 2. Setup

- [x] 2.1 Red: `tests/cli/setup.e2e.mjs` :: `setup refuses the default global DSH home as a workspace`
- [x] 2.2 Confirm the setup workspace guard refuses before writing the record

## 3. Sighting

- [x] 3.1 Real entry: run `bsim init` and `bsim setup` with `HOME` faked, `DSH_HOME` unset, and `$HOME/.dsh` as the workspace; record the refusal; then initialize a sibling project
- [x] 3.2 Falsifier: return only the explicit environment home from `dshHomeRoots()`; both named tests must go red; restore the fix

## 4. Landing

- [x] 4.1 `pnpm backlog:prove-red BUG-078-init-writes-default-global-home`; record RED/GREEN
- [x] 4.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`, `pnpm verify:fast`

## Delivery Record

- 外部行为: `bsim init` and `bsim setup` refuse a workspace under the resolved default `~/.dsh` when `DSH_HOME`/`BSIM_HOME` is unset, while a sibling project under the OS home still works.
- 影响面: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `tests/cli/init-workspace.e2e.mjs`, `tests/cli/setup.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new init and setup cases (RED before the resolver, GREEN after); the affected boundary batch (`init-workspace`, `setup`, `setup-boundaries`, `setup-data`, `setup-doctor-boundaries`, `workspace-resolve`, `case-boundaries`, `adopt`, `trace`, `commands-errors`) 120/120 pass; `pnpm test:spec` (66 files), `pnpm test:checks` (53 files), `pnpm test:e2e` (48 files); `pnpm backlog:prove-red BUG-078-init-writes-default-global-home` (RED then GREEN); `pnpm openspec:check`; `pnpm verify:fast` (18 gates, pack-artifact/pack-install skipped).
- 证据坐标: `tests/cli/init-workspace.e2e.mjs` :: `init refuses the default global DSH home when DSH_HOME is unset`; `tests/cli/setup.e2e.mjs` :: `setup refuses the default global DSH home as a workspace`; prove-red output.
- 先红检查: before the fix init exited 0 and wrote `$HOME/.dsh/runs`; setup returned 0 and wrote a record naming `$HOME/.dsh` as the workspace. The reverse patch reproduces both and `prove-red` reports RED on the named init test.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
