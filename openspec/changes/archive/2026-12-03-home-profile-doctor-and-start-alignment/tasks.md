# Tasks: home-profile-doctor-and-start-alignment

## 1. RED Regressions & Implementation

- [x] 1.1 Add 7 RED regression tests across `tests/cli/doctor-checks.e2e.mjs` (`BUG-397`, `BUG-399`), `tests/cli/start.e2e.mjs` (`BUG-400`, `BUG-401`), `tests/lib/host/host-default-workspace.spec.mjs` (`BUG-402`, `BUG-406`), and `tests/checks/dev/fresh-start.test.mjs` (`BUG-403`) and observe 7/7 RED before implementation.
- [x] 1.2 Fix `doctor.mjs` structured `setup-record` error reporting and direct `isWritableDir` (`W_OK | X_OK`) checks (`BUG-397`, `BUG-399`), and keep `readSetup(home)` inside `try/catch` in `runs.mjs::resolveWorkspace` (`BUG-397`).
- [x] 1.3 Align `start.mjs` with `doctor.mjs` on sole profile/port/dsh from `setup.json`, enforce `assertWorkspace` validation, and scrub `BSIM_WORKSPACE`/`BSIM_HOME` in child `env` (`BUG-400`, `BUG-401`).
- [x] 1.4 Introduce `resolveHostHomeAndProfile` and `resolveConfiguredStartupWorkspace` in `default-workspace.mjs` and wire `cockpit/routes.mjs` (`workspaceRoute`, `workspaceOfRequest`) to use them (`BUG-402`, `BUG-403`, `BUG-406`), plus `unset BSIM_HOME` in `tools/dev/env.sh` (`BUG-403`).

## 2. Sighting & Closeout

- [x] 2.1 Refresh `checks/test/suite-census.json`, verify all C6a + boundary/setup/cockpit/fresh-start suites GREEN, and pass `pnpm verify:fast`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on all 7 cards, move to `已落修`, verify 7/7 `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: `bsim doctor --json` 在损坏/不可读/目录型 `setup.json` 下输出结构化 `FAIL setup-record` JSON，在只读 `0555` 工作区与 `runs/` 下标红 `run-set`；`bsim list` 在合法工作区内可回退祖先工作区；`bsim start` 拒绝 run-set/run-bundle/受保护根、清零未解析环境 `BSIM_WORKSPACE` 并遵循 `setup.json` 唯一 profile/port/dsh；宿主 `bootstrapDefaultWorkspace` 与 `GET /bizsim/workspace` 共用 `resolveHostHomeAndProfile`/`resolveConfiguredStartupWorkspace` 遵循 `profileContext` 与 `assertWorkspace`；`tools/dev/env.sh` 显式清除 `BSIM_HOME`。
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`, `packages/bizsim-pack/scripts/bsim/commands/start.mjs`, `packages/bizsim-pack/src/host/default-workspace.mjs`, `packages/bizsim-pack/src/host/trace-log.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/cockpit/new-case.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `tools/dev/env.sh`, `tests/cli/doctor-checks.e2e.mjs`, `tests/cli/start.e2e.mjs`, `tests/cli/setup.e2e.mjs`, `tests/lib/host/host-default-workspace.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/checks/dev/fresh-start.test.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: cli-host-boundary / home, profile, setup-record, and workspace single-truth alignment (F2a)
- 选层理由: 覆盖真实 CLI 子进程、POSIX 权限位、bash/zsh 真实 shell 隔离以及宿主 Cordis `profileContext` 与 `/bizsim/workspace` 路由一致性。
- 台阶: 2
- 实际跑了什么: `node checks/test/census.mjs --write` (229 suites); `node --test` across `doctor-checks`, `start`, `setup`, `setup-data`, `setup-doctor-boundaries`, `cross-consumer-dirty-home`, `host-default-workspace`, `cockpit`, `routes-adversarial`, `fresh-start`, `defensive-coverage` (all pass); `pnpm verify:fast` (21/21 PASS); `pnpm backlog:prove-red` 7/7 RED -> GREEN
- 证据坐标: `tests/cli/doctor-checks.e2e.mjs` (`BUG-397`, `BUG-399`); `tests/cli/start.e2e.mjs` (`BUG-400`, `BUG-401`); `tests/lib/host/host-default-workspace.spec.mjs` (`BUG-402`, `BUG-406`); `tests/checks/dev/fresh-start.test.mjs` (`BUG-403`)
- 先红检查: 7/7 FAIL before implementation (`doctor exit 2`, `run-set true`, `start exit 0`, `profile bizsim`, `ws-bizsim !== ws-custom`, `BSIM_HOME leaked`, `GET /bizsim/workspace returned env`)
- 未执行的检查: Cluster C6 full `pnpm test:spec` (run after C6b completes)

## Deviation Register

- none: landed as scoped without modifying `vendor/dsh`, `setup --create` order (`2026-12-03-setup-create-spec-vs-test-contradiction`), or `tools/dev/gui.sh` (C6b).
