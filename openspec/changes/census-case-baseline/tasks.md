# Tasks

## 1. Census schema

- [ ] 1.1 Red: `tests/checks/suite-discovery.test.mjs` :: `the census pins each suite's case count`
- [ ] 1.2 Add `testCount`; write `{ lane, tests }` and validate it in `readCensus`
- [ ] 1.3 Compare counts in `censusErrors` with file + expected/observed
- [ ] 1.4 Regenerate `checks/test/suite-census.json` as schema 2

## 2. Tests and docs

- [ ] 2.1 Update the removed/lane/new temp fixtures to the schema-2 entry shape
- [ ] 2.2 State the path/lane/count baseline in `docs/testing.md` and `tests/README.md`

## 3. Sighting

- [ ] 3.1 Real entry: remove one `test(...)` block from a suite; the live-tree/count test and `--list` name it; restore
- [ ] 3.2 Falsifier: disable the count comparison; the named test goes red; restore

## 4. Landing

- [ ] 4.1 `pnpm backlog:prove-red BUG-087-census-misses-test-cases`; record RED/GREEN
- [ ] 4.2 `pnpm test:checks`, `pnpm test`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: the census pins each suite's `test(` count; a suite that loses a case fails with the path and `census N, live M`, while a matching tree keeps the same `--list`; `pnpm test:census` is the deliberate update.
- 影响面: `checks/test/lanes.mjs`, `checks/test/suite-census.json`, `tests/checks/suite-discovery.test.mjs`, `docs/testing.md`, `tests/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new count test (RED before the comparison, GREEN after); a removed-block sighting; `pnpm backlog:prove-red BUG-087-census-misses-test-cases`; `pnpm test:checks`; `pnpm test`; `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `tests/checks/suite-discovery.test.mjs` :: `the census pins each suite's case count`; the removed-block sighting; prove-red output
- 先红检查: before the count comparison the census accepted a suite with one fewer `test(`; the new test's count mismatch produced no error. The reverse patch disables the count comparison and the named test fails.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
