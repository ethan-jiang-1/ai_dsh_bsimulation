# Tasks

## 1. Cockpit Route Guards & Closed Stage Parity

- [x] 1.1 Add red regression tests in `tests/lib/cockpit/routes-adversarial.spec.mjs` (`BUG-452/475`, `BUG-453`, `BUG-454`) and `tests/lib/cockpit/cockpit-process.spec.mjs` (`BUG-436`); confirm RED before fixing.
- [x] 1.2 Implement `symlinkedRunRefusal`, single-owner `isDshDefaultWorkspace` in `host/default-workspace.mjs` + `new-case.mjs` + `routes.mjs`, POST `locale` validation in `routes.mjs`, and `closed_unpublished` stage `'done'` in `process.mjs`.
- [x] 1.3 Run cockpit/run-settings suites, `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red` x5, and independent subagent review.

## 2. Sighting

- [x] 2.1 Real entry: `/bizsim/projection`, `/bizsim/final`, `/bizsim/cases/new`, `/bizsim/run-settings`, and `buildProcessDetail`.
- [x] 2.2 Falsifier: remove each guard/check; corresponding `routes-adversarial` or `cockpit-process` test and `backlog:prove-red` fail red.

## Delivery Record

- 外部行为: `/bizsim/projection` and `/bizsim/final` refuse symlinked `run`/`runs/` dirs (`400`); `/bizsim/cases/new` refuses DSH default workspace (`400 dsh-default-workspace`); `POST /bizsim/run-settings` rejects invalid `locale` (`400 invalid-settings-value`); `buildProcessDetail` marks `closed_unpublished` as `done`.
- 影响面: `packages/bizsim-pack/src/host/default-workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/cockpit/new-case.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / cockpit route symlink containment, workspace isolation, settings validation, stage parity
- 选层理由: `routes-adversarial.spec.mjs` and `cockpit-process.spec.mjs` run the exact registered cockpit HTTP handlers and `buildProcessDetail` projection on real temp run bundles.
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/cockpit/*.spec.mjs tests/lib/cockpit/new-case.e2e.mjs tests/lib/run/run-settings.spec.mjs tests/lib/host/host-default-workspace.spec.mjs` (pass), `pnpm verify:fast` (pass)
- 证据坐标: `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`
- 先红检查: All 4 regression tests confirmed RED before fixes (`active !== done`, `200 !== 400`, `201 !== 400`, `200 !== 400`)
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: scoped cleanly to cockpit route handlers and process projection.
