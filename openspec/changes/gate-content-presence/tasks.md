# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/gates/artifact-gates.spec.mjs` :: `assessment rejects an empty or fenced required section`
- [x] 1.2 `tests/lib/gates/artifact-gates.spec.mjs` :: `basis rejects an empty Readiness Summary`
- [x] 1.3 `tests/lib/gates/sources.spec.mjs` :: `sources rejects an empty Coverage table`
- [x] 1.4 `tests/lib/gates/artifact-gates.spec.mjs` :: `final rejects an empty or fenced required section`
- [x] 1.5 `tests/lib/gates/artifact-gates.spec.mjs` :: `panel rejects a heading-only or table-only report`

## 2. Implementation

- [x] 2.1 `packages/bizsim-pack/src/lib/md.mjs`: `sectionContentLines` + `hasSectionContent` (fences, headings, table header/delimiter dropped)
- [x] 2.2 `src/lib/gates/assessment.mjs`: both required sections must have content
- [x] 2.3 `src/lib/gates/basis.mjs`: Readiness Summary must have a data row
- [x] 2.4 `src/lib/gates/sources.mjs`: Coverage must have a data row
- [x] 2.5 `src/lib/gates/final.mjs`: every required section must have content
- [x] 2.6 `src/lib/gates/panel.mjs`: `reportContent` returns the first content line, not the first line

## 3. Sighting

- [x] 3.1 Real entry: a valid run mutated per card fails the named gate with a named error; the unmutated run passes
- [x] 3.2 Falsifier: remove any one wiring; its named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-120..124; record RED then GREEN per card
- [x] 4.3 `pnpm test:spec`, `pnpm export-dist` re-cut, `pnpm verify:fast`

## Delivery Record

- 外部行为: `bsim check --gate assessment|basis|sources|final|panel` now fails a required section that carries no data — an empty body, a fence-only body, a heading-only report, or a table with header and delimiter but no data row; real prose, list items, and table data rows still pass.
- 影响面: `packages/bizsim-pack/src/lib/md.mjs`, `packages/bizsim-pack/src/lib/gates/assessment.mjs`, `packages/bizsim-pack/src/lib/gates/basis.mjs`, `packages/bizsim-pack/src/lib/gates/sources.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/sources.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the five tests run by name before the fix (all red: each mutated valid artifact stayed green); after the fix the five pass and the two files (39 tests) pass; `pnpm test:census` (174 suites; sources +1); `pnpm test:spec` (76 files); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-120..124.
- 证据坐标: `tests/lib/gates/artifact-gates.spec.mjs` :: `assessment rejects an empty or fenced required section`, `basis rejects an empty Readiness Summary`, `final rejects an empty or fenced required section`, `panel rejects a heading-only or table-only report`; `tests/lib/gates/sources.spec.mjs` :: `sources rejects an empty Coverage table`.
- 先红检查: before the fix every mutation kept `ok:true` — an empty/fenced Core conclusion, a header-only Readiness Summary, a header-only Coverage table, an empty Risks and triggers / fenced 90-day actions, and a `### none today` / header-only Consensus; each test failed at its first `assert.equal(ok, false)`.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (gate content rules).

## Deviation Register

- none: no deviation; the section names, the D-*/SRC-* reconciliation, the rows/columns rules, and the panel labels are unchanged.
