# Tasks

## 1. Session-scoped single-run ownership guard

- [x] 1.1 Write red test `unbound fresh session in single-run workspace does not project unrelated single run` in `tests/lib/host/host-workspace.spec.mjs` and route test in `tests/lib/cockpit/cockpit.e2e.mjs`
- [x] 1.2 Add `allowSingle` + `sessionOwnerOf` check in `packages/bizsim-pack/src/host/workspace.mjs` and pass `allowSingle: false` in `bindRoute` (`packages/bizsim-pack/src/cockpit/routes.mjs`)
- [x] 1.3 Update `checks/test/suite-census.json` (`pnpm test:census`); add `docs/spec-trace.md` row on archive closeout

## 2. Sighting

- [x] 2.1 Real entry: `GET /bizsim/projection?session=<fresh>` on a 1-run workspace returns `404 no-run` while `?run=<ws>` and bound/owned sessions return `200`
- [x] 2.2 Falsifier: revert `allowSingle: false` / `resolveRunForSession` guard via `pnpm backlog:prove-red BUG-282-new-session-h0-projects-unrelated-single-run` and verify RED then GREEN

## Delivery Record

- 外部行为: session-scoped `/bizsim/projection?session=<id>` in a 1-run workspace no longer projects an unrelated foreign-owned or unowned run onto an unbound session; explicit binding or matching `state.session_id` ownership still projects the run, and `?run=<workspace>` retains single-run lookup.
- 影响面: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/host/host-workspace.spec.mjs tests/lib/host/host-session-link.spec.mjs tests/lib/host/host-directory.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs` (55/55 PASS); `pnpm typecheck` (PASS); `pnpm test:census`
- 证据坐标: `tests/lib/host/host-workspace.spec.mjs :: unbound fresh session in single-run workspace does not project unrelated single run`; `tests/lib/cockpit/cockpit.e2e.mjs :: session-scoped projection returns 404 no-run for an unbound session in a single-run workspace`
- 先红检查: `AssertionError: foreign single run must not project onto fresh session` (`host-workspace.spec.mjs`); `200 !== 404` (`cockpit.e2e.mjs`)
- 未执行的检查: full browser L3/L4 walkthrough and `pack-install` deferred to post-batch full verification

## Deviation Register

- none: fixed directly on the host resolver and cockpit session bind route as planned.
