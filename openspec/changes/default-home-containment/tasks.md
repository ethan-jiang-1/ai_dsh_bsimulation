# Tasks

## 1. Default home

- [ ] 1.1 Red: `tests/cli/init-workspace.e2e.mjs` :: `init refuses the default global DSH home when DSH_HOME is unset`
- [ ] 1.2 Add `dshHomeRoots()`; use it in `protectedCaseRoots` and `assertCaseRoot`
- [ ] 1.3 Use the same roots in `refuseProtected` alongside the caller's home

## 2. Setup

- [ ] 2.1 Red: `tests/cli/setup.e2e.mjs` :: `setup refuses the default global DSH home as a workspace`
- [ ] 2.2 Confirm the setup workspace guard refuses before writing the record

## 3. Sighting

- [ ] 3.1 Real entry: run `bsim init` and `bsim setup` with `HOME` faked, `DSH_HOME` unset, and `$HOME/.dsh` as the workspace; record the refusal; then initialize a sibling project
- [ ] 3.2 Falsifier: return only the explicit environment home from `dshHomeRoots()`; both named tests must go red; restore the fix

## 4. Landing

- [ ] 4.1 `pnpm backlog:prove-red BUG-078-init-writes-default-global-home`; record RED/GREEN
- [ ] 4.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`, `pnpm verify:fast`

## Delivery Record

- 外部行为: `bsim init` and `bsim setup` refuse a workspace under the resolved default `~/.dsh` when `DSH_HOME`/`BSIM_HOME` is unset, while a sibling project under the OS home still works.
- 影响面: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `tests/cli/init-workspace.e2e.mjs`, `tests/cli/setup.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new init and setup cases (RED before the resolver, GREEN after); `pnpm backlog:prove-red BUG-078-init-writes-default-global-home`; `pnpm test:spec`; `pnpm test:checks`; `pnpm test:e2e`; `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `tests/cli/init-workspace.e2e.mjs` :: `init refuses the default global DSH home when DSH_HOME is unset`; `tests/cli/setup.e2e.mjs` :: `setup refuses the default global DSH home as a workspace`; prove-red output
- 先红检查: before the fix init exited 0 and wrote `$HOME/.dsh/runs/case-...`; setup returned 0 and wrote a record naming `$HOME/.dsh` as the workspace.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
