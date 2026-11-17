# Tasks

## 1. Red tests

- [x] 1.1 `tests/checks/gates/openspec-flow.test.mjs` :: `a glob inside a fixture does not hide the following test titles`
- [x] 1.2 `tests/checks/test/suite-discovery.test.mjs` :: `a glob inside a fixture is not a comment for the census`

## 2. Implementation

- [x] 2.1 `checks/gates/lib.mjs`: `stripSourceComments(text)` — one pass, quote/template state with escapes, block comment → one space, line comment keeps its newline
- [x] 2.2 `checks/gates/openspec.mjs` and `checks/test/lanes.mjs` import it; delete both local regex strippers

## 3. Sighting

- [x] 3.1 Real entry: `pnpm openspec:check` on the real tree sees every title of a suite that contains a glob fixture; `pnpm test:census` records `repo-gates` at its `node --test` count
- [x] 3.2 Falsifier: `git stash` the helper and restore the regex body; both regressions go red

## 4. Landing

- [x] 4.1 `pnpm test:census` records the corrected counts
- [x] 4.2 `pnpm backlog:prove-red BUG-104-proof-title-comment-stripping`; record RED then GREEN
- [x] 4.3 `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: a suite whose fixture contains a glob string yields every following test title to the spec-trace reconciliation and every following `test(` to the suite census; a real block comment still hides its quoted test. The census re-records the seven counts that were being swallowed.
- 影响面: `checks/gates/lib.mjs`, `checks/gates/openspec.mjs`, `checks/test/lanes.mjs`, `tests/checks/gates/openspec-flow.test.mjs`, `tests/checks/test/suite-discovery.test.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new tests run by name before the fix (both red: the title list lost `second`, `testCount` returned 0); after the fix both pass, including the review-found regex case (`/[\'"]/g` must not open a string) and `node --test` on the two files is green; `pnpm test:census` re-recorded four suites (`openspec-flow` 60→64, `repo-gates` 40→41, `suite-discovery` 13→15, `spec-trace` 8→9; part recovered-swallowed tokens, part the new tests' own cases and fixture-string `test(` tokens, which `docs/testing.md` counts by design); `pnpm test:checks` (50 files, all pass); `pnpm openspec:check`; `pnpm verify:fast`; `pnpm backlog:prove-red BUG-104-proof-title-comment-stripping`.
- 证据坐标: `tests/checks/gates/openspec-flow.test.mjs` :: `a glob inside a fixture does not hide the following test titles`; `tests/checks/test/suite-discovery.test.mjs` :: `a glob inside a fixture is not a comment for the census`.
- 先红检查: before the fix `testTitles` returned `['first']` for a source whose second test follows a glob string (the naive block-comment regex spanned from the glob to a later real comment), and `testCount` returned 0 for the same shape; the census had recorded 38 for `repo-gates` while its own extractor now sees 41. Both new tests failed at their first assertion, not at a message.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (repository tooling only).

## Deviation Register

- none: no deviation; the census counts include a `.test(` method call by design (docs/testing.md), so the record does not claim run-count equality.
