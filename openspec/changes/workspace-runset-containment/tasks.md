# Tasks

## 1. Lock the run-set path

- [x] 1.1 Red: `tests/cli/init-workspace.e2e.mjs` :: `a symlinked runs directory is refused before the first write`
- [x] 1.2 Red: `tests/lib/cockpit/new-case.e2e.mjs` :: `cases/new does not write through a symlinked runs`
  (plus `createCase` refusing the same input)
- [x] 1.3 Red: `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: `the cases route refuses a symlinked runs`
- [x] 1.4 Red: `tests/lib/run/run-settings.spec.mjs` :: `the settings write refuses a symlinked runs`
  (and the `/bizsim/run-settings` route refusal)
- [x] 1.5 Implement `runSetDir(workspace)` in `lib/workspace.mjs` (missing/dir allowed;
  symlink and non-directory refused with the link and target named)
- [x] 1.6 Route `assertWorkspace`, `workspaceOfInput`, `resolveTarget`, `ensureRunsDir`,
  `runSettingsPath`, `readWorkspace`, and `bsim adopt` through it; the cases read
  route answers 400 with `{ error, code, path }`
- [x] 1.7 Update `checks/test/suite-census.json` for the new cases
- [x] 1.8 Confirm `docs/spec-trace.md`: both modified requirements keep their existing rows (no requirement was added, no row edit); record the confirmation in the Delivery Record

## 2. Sighting

- [x] 2.1 Real entry: `bsim init` on a workspace whose `runs` is a symlink exits
  non-zero naming the link and target, and the outside directory receives no case;
  `POST /bizsim/cases` on the same workspace answers 400; an ordinary workspace
  still creates its case
- [x] 2.2 Falsifier: delete the symlink refusal in `runSetDir`; the named CLI case
  goes red and the outside directory receives `case-symlink-write`; restore it

## Delivery Record

- 外部行为: a workspace whose `runs` is a symlink or a non-directory is refused before the first write or read, naming the link and its target; `bsim init`, `bsim adopt`, the new-case route, the settings route, and the cases read route all refuse; an ordinary workspace and an absent `runs` keep their behavior.
- 影响面: `packages/bizsim-pack/src/lib/workspace.mjs`, `packages/bizsim-pack/src/lib/case-create.mjs`, `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`, `tests/cli/init-workspace.e2e.mjs`, `tests/cli/workspace-resolve.spec.mjs`, `tests/lib/cockpit/new-case.e2e.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `tests/lib/run/run-settings.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 先红 `43ef396`：`a symlinked runs must be refused`（`expected 0`, `actual 0`），`cases/new` 201、settings 200、cases 200；修复 `06bf66a`；`92c178c` 重切 artifact record。定向 104/104（`init-workspace`、`new-case`、`cockpit-cases`、`run-settings`、`workspace-resolve`、`adopt`、`doctor`、`runs`）；`pnpm verify` 21 gates PASS；`pnpm test` 181 files / 0 fail（56.6s）；`prove-red` RED then GREEN；同一反向补丁下 `workspace-resolve.spec.mjs` 的 resolver 用例也 RED。
- 证据坐标: `tests/cli/init-workspace.e2e.mjs` :: `a symlinked runs directory is refused before the first write`；附加 `tests/lib/cockpit/new-case.e2e.mjs` :: `cases/new does not write through a symlinked runs`、`tests/lib/cockpit/cockpit-cases.e2e.mjs` :: `the cases route refuses a symlinked runs`、`tests/cli/workspace-resolve.spec.mjs` :: `a symlinked run set is refused by the resolver and the write guard`
- 先红检查: `bsim init` exits 0 on a symlinked `runs` and writes the case outside the workspace
- 未执行的检查: J18 page observation — controlled observation only; no page behavior changes (the client is untouched), so the deterministic claim does not need it

## Deviation Register

- none: the artifact record was re-cut inside this change (`06bf66a` fix → `92c178c` cut), so the release gate is green; no deviation
