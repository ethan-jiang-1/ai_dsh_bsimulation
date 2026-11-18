# Tasks

## 1. Red test

- [x] 1.1 `tests/checks/gates/surface.test.mjs` :: `a same-basename redirect target must be the current product`

## 2. Implementation

- [x] 2.1 `checks/gates/surface.mjs`: `RETIRED_TARGETS` for the seven same-basename file rows
- [x] 2.2 `checks/gates/surface.mjs`: the same-basename branch requires the declared target (a missing entry is an error)
- [x] 2.3 the fixture builds same-basename rows from the map and declares its `tools/release/` group

## 3. Sighting

- [x] 3.1 Real entry: the repository's rows stay green; `market-index.mjs` → `tools/dev/<market-index>.mjs` goes red
- [x] 3.2 Falsifier: restore the basename-only branch; the named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red BUG-136-surface-same-basename-target`; record RED then GREEN
- [x] 4.3 `pnpm test:checks`, `pnpm verify:fast`

## Delivery Record

- 外部行为: a same-basename redirect row now names the declared current product — the gate holds a `RETIRED_TARGETS` map for the seven file rows that keep their name, and a row pointing at a same-name file elsewhere (e.g. `tools/dev/<market-index>.mjs`) fails naming the declared target; a same-basename row with no declared entry is an error, not a pass.
- 影响面: `checks/gates/surface.mjs`, `tests/checks/gates/surface.test.mjs`, `docs/surface-redirects.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new test run by name before the fix (red: the same-name fake stayed green); after the fix the file's 54 tests pass; `pnpm test:census` (174 suites); `pnpm test:checks` (50 files); the repository's own rows stay green (`checkSurface(process.cwd())`); `pnpm verify:fast`; `pnpm backlog:prove-red BUG-136-surface-same-basename-target`.
- 证据坐标: `tests/checks/gates/surface.test.mjs` :: `a same-basename redirect target must be the current product`.
- 先红检查: before the fix the same-basename branch returned green without reading the target's identity, so `| checks/release/<market-index>.mjs | tools/dev/<market-index>.mjs |` with that file created passed; the test failed at its `expectError`.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (redirect ledger).

## Review and corrections

The independent review found the missing-entry branch untested, no agreement check on the new map (the ledger doc also omitted it), and a shortened successor chain in the fixture. All fixed before archive: the map keys are checked against the retired prefixes, the ledger doc names the map, the fixture's chain is two hops, and the regression covers a same-basename row with no declared entry.

## Deviation Register

- none: no deviation; directory rows, the renamed-row script rule, `RETIRED_PREFIXES`/table agreement, and the ledger's rows are unchanged.
