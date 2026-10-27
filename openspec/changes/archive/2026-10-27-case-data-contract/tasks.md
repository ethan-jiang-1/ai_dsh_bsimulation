# Tasks

## 1. Data card and default root

- [x] 1.1 Add `docs/design/80-case-data.md` with one row per case fact and per deployment fact; verify README, guide 67, and the install manual link to it and the doc-contract test covers both lists.
- [x] 1.2 Change the setup default to `<OS home>/BizSim/cases`, honor `BSIM_CASES`, keep an existing record's root, and warn for an inside-home root; verify a temp-home setup, the env override, and a rerun with an existing record.
- [x] 1.3 Update the deployment spec scenarios and the README/manual data sections; verify `pnpm openspec:check` and `pnpm verify`.

## 2. Data inventory and cleanup

- [x] 2.1 Add `bsim doctor --data` (human and JSON) with path, existence, mode, owner, and delete rows; verify a clean setup and a missing record.
- [x] 2.2 Add `bsim clean --home <dir> [--profile <p>] --yes` that removes only `$DSH_HOME/bizsim`; verify a case and a session survive and that `--yes` is required.
- [x] 2.3 Add `cases-root-in-home` to `doctor` and cover it with a test; verify the warning text names the deletion risk.

## 3. Documentation and closeout

- [x] 3.1 Update `README.md` Data, `docs/guides/67-dsh-pack-conformance.md` §3, and the generated install manual; verify the documented `setup`/`doctor --data`/`clean` commands run as written.
- [x] 3.2 Add the delivery record and deviation register after the narrowest checks run.


## Delivery Record

- 外部行为: `bsim setup` defaults the case root to `<home>/../BizSim/cases`; `doctor --data` prints the deployment inventory; `bsim clean` removes only the setup record; README/guide 67/manual link one data card.
- 影响面: setup/doctor/clean/env; README, guide 67, manual generator, docs/design/80; deployment delta.
- 实际跑了什么: `pnpm verify` (13 gates PASS), `pnpm test` (515 pass), `pnpm test:coverage` (94.32 lines / 78.60 branches / 95.26 functions), `pnpm openspec:check` PASS, `pnpm run release:smoke` (profile/shared/standalone PASS), `pnpm export-dist` (0.1.6 tarball + manual); focused `tests/cli/setup-data.test.mjs` (8 pass), `tests/cli/setup.test.mjs` (15 pass).
- 未执行的检查: a real Web/model turn under the new default root; Windows path behavior.

## Deviation Register

- none: no case deletion command; the data card documents manual deletion, and an explicit inside-home root is a warning rather than a refusal.
