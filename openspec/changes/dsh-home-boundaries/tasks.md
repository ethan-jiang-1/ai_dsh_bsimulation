# Tasks

## 1. Home root set

- [x] 1.1 Red: `tests/cli/init-workspace.e2e.mjs` :: `init refuses the default global home even when another DSH_HOME is configured`
- [x] 1.2 Return the configured home and the default `~/.dsh` from `dshHomeRoots`; consume both in `assertCaseRoot`/`protectedCaseRoots`/`refuseProtected`
- [x] 1.3 Red: `tests/cli/setup.e2e.mjs` :: `setup refuses the default global home when another DSH_HOME is configured`
- [x] 1.4 Red: `tests/cli/setup.e2e.mjs` :: `setup refuses a home nested inside the global DSH home`
- [x] 1.5 Use canonical containment in `isGlobalHome`; keep the exact `--allow-global` path

## 2. Sighting

- [x] 2.1 Real entry: run init/setup with `HOME` faked, a configured `DSH_HOME`, and `$HOME/.dsh` as the workspace; record the refusal; then run a sibling project
- [x] 2.2 Real entry: run `bsim setup --home "$HOME/.dsh/nested"` and record the global-home refusal; run `--allow-global` on the exact home
- [x] 2.3 Falsifier: return one root / use equality; the named tests go red; restore

## 3. Landing

- [x] 3.1 `pnpm backlog:prove-red` for BUG-084 and BUG-093; record each RED/GREEN
- [x] 3.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: with a configured home, the default `~/.dsh` is still refused; a home inside `~/.dsh` is global and needs `--allow-global`; custom-home projects and OS-home workspaces outside `.dsh` still work.
- 影响面: `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/scripts/bsim/env.mjs`, `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `tests/cli/init-workspace.e2e.mjs`, `tests/cli/setup.e2e.mjs`, `tests/cli/setup-data.e2e.mjs`, `tests/cli/uninstall.e2e.mjs`, `tests/cli/env.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the three new cases (RED before the root set/containment, GREEN after); each card's reverse patch re-ran its named test RED and the restored tree GREEN; the affected batch (init-workspace, setup, env, workspace-resolve, setup-doctor-boundaries, setup-data, commands-errors, trace) passed 114/114; the symlink coordinate, the nested `clean`, and the nested `uninstall` boundary tests passed; `pnpm test:spec` (66 files), `pnpm test:checks` (54 files), `pnpm test:e2e` (48 files), `pnpm backlog:prove-red` for BUG-084 and BUG-093 (RED then GREEN), `pnpm openspec:check`, `pnpm verify:fast` (18 gates, pack skipped).
- 证据坐标: `tests/cli/init-workspace.e2e.mjs` :: `init refuses the default global home even when another DSH_HOME is configured`; `tests/cli/setup.e2e.mjs` :: `setup refuses the default global home when another DSH_HOME is configured` / `setup refuses a home nested inside the global DSH home`; prove-red outputs.
- 先红检查: with a configured home, init exited 0 and created `$HOME/.dsh/runs`; setup wrote a record for `$HOME/.dsh`; with a nested home, setup wrote `$HOME/.dsh/nested/bizsim/setup.json`. The reverse patches reproduce each and prove-red reports RED.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
