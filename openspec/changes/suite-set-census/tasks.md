# Tasks

## 1. Census

- [x] 1.1 Red: `tests/checks/suite-discovery.test.mjs` :: `the live tree matches the tracked suite census`
- [x] 1.2 Add `censusErrors` / `writeCensus` and `checks/test/suite-census.json`
- [x] 1.3 Add `checks/test/census.mjs` and the `pnpm test:census` script

## 2. Runner

- [x] 2.1 Preflight the census in `checks/test/run.mjs` before `--list` and lane selection
- [x] 2.2 Add the three-direction temp cases (removed, lane change, new suite)

## 3. Docs

- [x] 3.1 State the tracked-baseline rule in `docs/testing.md` and `tests/README.md`

## 4. Sighting

- [x] 4.1 Real entry: hide `tests/lib/run/run.spec.mjs`; `--list` and the live-tree test name it with its lane; restore and confirm `stale`-free
- [x] 4.2 Falsifier: delete one census entry; the named test goes red; restore the census

## 5. Landing

- [x] 5.1 `pnpm backlog:prove-red BUG-079-suite-discovery-no-census`; record RED/GREEN
- [x] 5.2 `pnpm test:checks`, `pnpm test`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: a missing suite, a lane change, or a new suite absent from the tracked census makes `--list` and the suite-discovery guard fail with the path and lane; a matching tree keeps its output; `pnpm test:census` is the deliberate update.
- 影响面: `checks/test/lanes.mjs`, `checks/test/run.mjs`, `checks/test/census.mjs`, `checks/test/suite-census.json`, `tests/checks/suite-discovery.test.mjs`, `package.json`, `docs/testing.md`, `tests/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm verify` (20 gates, including pack-artifact/pack-install) passes on the final tree; the live-tree test failed before the census file with `missing tracked suite census: checks/test/suite-census.json`; after generating the 169-entry census it passed. Hiding `tests/lib/run/run.spec.mjs` made `node checks/test/run.mjs --list` exit 2 and the named test fail with `suite missing from the live tree: tests/lib/run/run.spec.mjs (lane spec)`; restoring returned `--list` exit 0. The three-direction temp cases (removed, lane change, new suite) pass. `pnpm test:checks` (54 files), `pnpm test` (169 files, 1303 tests), `pnpm openspec:check` pass; the reverse patch (one census entry deleted) re-ran the named test RED and the restored census GREEN.
- 证据坐标: `tests/checks/suite-discovery.test.mjs` :: `the live tree matches the tracked suite census`; the hidden-suite `--list` probe; prove-red output.
- 先红检查: `censusErrors(ROOT)` returned `missing tracked suite census: checks/test/suite-census.json` before the baseline; hiding a suite made the comparator name its path and lane. The reverse patch removes one census entry and the named test fails with `suite is not in the tracked census`.
- 未执行的检查: no L1-L4 face; the full `pnpm verify` (20 gates) ran and passed.

## Deviation Register

- none: no deviation
