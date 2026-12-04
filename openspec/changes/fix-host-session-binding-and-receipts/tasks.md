# Tasks

## 1. Host Session Recovery & Relative Receipts

- [x] 1.1 Add red regression tests in `tests/lib/host/host-workspace.spec.mjs` (BUG-458) and `tests/lib/host/host-receipt.spec.mjs` (BUG-468) and confirm RED first.
- [x] 1.2 Implement `resolveSessionRun` + dormant `enterSession` in `packages/bizsim-pack/src/host/workspace.mjs`, wire `bindRoute` / `casesRoute` in `packages/bizsim-pack/src/cockpit/routes.mjs`, and resolve relative paths against session cwd/workingDirectory in `packages/bizsim-pack/src/host/receipts.mjs`.
- [x] 1.3 Run host, route, and defensive-coverage suites, `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red` x2, and independent subagent review.

## 2. Sighting

- [x] 2.1 Real entry: `registerCockpitRoutes` + `enterSession` resolve persisted session via `sessionQuery`; `recordPresentEvent` writes `logs/present.jsonl` for relative `"deliverables/FINAL.md"`.
- [x] 2.2 Falsifier: restore `!agent` fail in `enterSession`/`bindRoute` or restore raw `findCaseRootForFile(entry.path)`; tests and `backlog:prove-red` fail red.

## Delivery Record

- 外部行为: Reopened persisted BizSim sessions resolve `/bizsim/projection`, `/bizsim/cases`, and `/bizsim/session/enter` after host restarts via `sessionQuery`, and `recordPresentEvent` stamps `logs/present.jsonl` for session-relative `deliverables/presented` paths.
- 影响面: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/host/receipts.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-receipt.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / host session lifecycle & relative receipt resolution
- 选层理由: `host-workspace.spec.mjs` and `host-receipt.spec.mjs` exercise real `registerCockpitRoutes`, `enterSession`, and `recordPresentEvent` handlers directly against temp run bundles.
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/host/host-workspace.spec.mjs tests/lib/host/host-receipt.spec.mjs tests/contracts/defensive-coverage.spec.mjs tests/lib/cockpit/*.spec.mjs tests/contracts/cockpit-*.spec.mjs` (282/282 pass), `pnpm verify:fast` (pass)
- 证据坐标: `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-receipt.spec.mjs`
- 先红检查: Both regression tests confirmed RED (`no-run` / `0 !== 1`) before implementation
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: scoped strictly to `host/workspace.mjs`, `cockpit/routes.mjs`, and `host/receipts.mjs`.
