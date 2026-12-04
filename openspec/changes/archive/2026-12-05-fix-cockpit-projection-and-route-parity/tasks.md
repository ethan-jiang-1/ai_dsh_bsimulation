# Tasks: fix-cockpit-projection-and-route-parity

## 1. Cockpit projection, route, process, and oracle parity

- [x] 1.1 Write RED regression tests in `tests/lib/cockpit/consistency-oracle.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, and `tests/lib/cockpit/cockpit-process.spec.mjs` covering `BUG-533`..`BUG-537`
- [x] 1.2 Implement fixes in `packages/bizsim-pack/src/cockpit/{projection,routes,process}.mjs` and `probes/e2e/consistency.mjs`
- [x] 1.3 Run `pnpm test:census -- --update` and verify cockpit + defensive-coverage tests pass GREEN

## 2. Sighting & Falsification

- [x] 2.1 Real entry: `GET /bizsim/projection`, `GET /bizsim/projection?detail=process`, `POST /bizsim/cases`, and `probes/e2e/consistency.mjs` against real `initRun` case bundles
- [x] 2.2 Falsifier: Verified all 5 regressions RED before fix, and verified each `BUG-533..537` individually via `pnpm backlog:prove-red`

## Delivery Record

- 外部行为: `pendingHitl` keeps offering `candidate_selection` after `build_alternatives`; `POST /bizsim/cases` sets `currentRun` for live `owner` sessions; `buildProcessDetail` clears stale `publish` fails on `advance:closed PASS`, binds `pev/c` fails to `candidates`, and rejects non-object JSON verdicts.
- 影响面: `packages/bizsim-pack/src/cockpit/projection.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `probes/e2e/consistency.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: state / protocol projection mismatch, route resolution drift, oracle omission
- 选层理由: Unit/in-process `.spec.mjs` and `.e2e.mjs` directly invoke `pendingHitl`, `oracleProblems`, `casesRoute`, and `buildProcessDetail` against real run fixtures; full browser E2E adds no signal for pure JSON/HTTP projection logic.
- 台阶: 2
- 实际跑了什么:
  - `node --test tests/lib/cockpit/*.spec.mjs tests/lib/cockpit/*.e2e.mjs tests/contracts/defensive-coverage.spec.mjs` -> 164/164 passed (0 fail)
  - `pnpm verify:fast`
  - `pnpm backlog:prove-red BUG-533` .. `BUG-537`
- 证据坐标:
  - `tests/lib/cockpit/consistency-oracle.spec.mjs` (`pendingHitl offers candidate_selection after build_alternatives and oracle flags hidden ask`)
  - `tests/lib/cockpit/cockpit-cases.e2e.mjs` (`cases route returns currentRun for live session owning case without workingDirectory binding`)
  - `tests/lib/cockpit/cockpit-process.spec.mjs` (3 new tests for `BUG-535`, `BUG-536`, `BUG-537`)
- 先红检查: Observed 5/5 targeted tests fail RED (`E1=1..E5=1`) prior to applying source edits.
- 未执行的检查: full suite `pnpm test` and `pnpm test:mutants` deferred to final settlement after all bug clusters land.

## Deviation Register

- none: `--skip-specs` cluster landing restoring parity against existing `openspec/specs/cockpit/projection/spec.md` without adding new spec clauses.
