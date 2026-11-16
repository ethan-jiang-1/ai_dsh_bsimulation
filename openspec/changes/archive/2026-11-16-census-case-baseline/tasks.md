# Tasks

## 1. Census schema

- [x] 1.1 Red: `tests/checks/suite-discovery.test.mjs` :: `the census pins each suite's case count`
- [x] 1.2 Add `testCount`; write `{ lane, tests }` and validate it in `readCensus`
- [x] 1.3 Compare counts in `censusErrors` with file + expected/observed
- [x] 1.4 Regenerate `checks/test/suite-census.json` as schema 2

## 2. Tests and docs

- [x] 2.1 Update the removed/lane/new temp fixtures to the schema-2 entry shape
- [x] 2.2 State the path/lane/count baseline in `docs/testing.md` and `tests/README.md`

## 3. Sighting

- [x] 3.1 Real entry: remove one `test(...)` block from a suite; the live-tree/count test and `--list` name it; restore
- [x] 3.2 Falsifier: disable the count comparison; the named test goes red; restore

## 4. Landing

- [x] 4.1 `pnpm backlog:prove-red BUG-087-census-misses-test-cases`; record RED/GREEN
- [x] 4.2 `pnpm test:checks`, `pnpm test`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: the census pins each suite's `test(` count; a suite that loses a case fails with the path and `census N, live M`, while a matching tree keeps the same `--list`; `pnpm test:census` is the deliberate update.
- 影响面: `checks/test/lanes.mjs`, `checks/test/suite-census.json`, `tests/checks/suite-discovery.test.mjs`, `docs/testing.md`, `tests/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new count test (RED as an invalid schema before the count model, then RED with `0 !== 1` under the reverse patch, GREEN after); the real removed-block sighting removed one `test(...)` from `run.spec.mjs`, failed the live-tree test with `suite test count changed: tests/lib/run/run.spec.mjs (census 24, live 23)`, and made `--list` exit 2; restoring the block returned `--list` exit 0; the census regenerated as 169 schema-2 entries with counts; `pnpm backlog:prove-red BUG-087-census-misses-test-cases` (RED then GREEN); `pnpm test:checks` (54 files); `pnpm test` (169 files, 1314 tests); `pnpm openspec:check`; `pnpm verify:fast` (18 gates, pack skipped).
- 证据坐标: `tests/checks/suite-discovery.test.mjs` :: `the census pins each suite's case count`; the removed-block sighting; prove-red output.
- 先红检查: before the count model the census accepted a suite with one fewer `test(`; the new count test failed on the schema, and the reverse patch removes the count comparison so the test fails on the missing `census 1, live 2` error. The live removed-block probe independently showed the count message and `--list` exit 2.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
