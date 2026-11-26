# Tasks

## 1. Preview selected Cases detail directly by run path

- [x] 1.1 Write red test `CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale` in `tests/contracts/cockpit-cases-client.spec.mjs`
- [x] 1.2 Update `CaseDetailPane` in `packages/bizsim-pack/src/client/surfaces/cases.mjs` to query `useProjection(selected.row.path)`, omit stale `sessionId` on `FINAL` link, surface `view.error`, and rebuild `client.js`
- [x] 1.3 Update `checks/test/suite-census.json` (`pnpm test:census`) and add `docs/spec-trace.md` row on archive closeout

## 2. Sighting

- [x] 2.1 Real entry: selecting a `Cases` row whose `session_id` is stale or rebound loads its own `/bizsim/projection?run=<path>` brief and shows readable errors on projection failures
- [x] 2.2 Falsifier: revert via `pnpm backlog:prove-red BUG-284-cases-preview-breaks-on-stale-session-id` and verify RED then GREEN

## Delivery Record

- 外部行为: `Cases` 右侧 `CaseDetailPane` 始终按选中案件 `selected.row.path` 查询 `/bizsim/projection?run=<path>` 并生成 `/bizsim/final?run=<path>` 链接，不受失效或改绑 `session_id` 影响；`view.error` 时呈现本地化错误态。
- 影响面: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-cases-client.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/client-modules.spec.mjs`
- 证据坐标: `tests/contracts/cockpit-cases-client.spec.mjs` (`CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale`)
- 先红检查: RED observed (`AssertionError: detail preview loads brief by run path...`), re-verified via `pnpm backlog:prove-red BUG-284-cases-preview-breaks-on-stale-session-id`
- 未执行的检查: none (L0 detail-preview contract scope)

## Deviation Register

- none: scoped strictly to read-only `CaseDetailPane` preview without altering session-bound views.
