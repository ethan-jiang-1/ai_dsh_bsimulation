# Tasks

## 1. Lock the contract

- [x] 1.1 Red: add the inline-code pipe row to `tests/fixtures/grammar/assessment/valid/register.md` and the named case to `tests/lib/gates/grammar-corpus.spec.mjs`
- [x] 1.2 Red: run the named corpus case; it fails with G11 (`row 2 has 10 cells, header has 9`)
- [x] 1.3 Add the `inlineCodeEnd` helper and use it in `splitRow` and `stripComments`

## 2. Sighting

- [x] 2.1 Real entry: `buildProjection()` on `runs/l4-lead-20261028` has no G11 for the two inline-code tables; the minimal table returns one cell with the span
- [x] 2.2 Falsifier: remove the inline-code branch from `splitRow`; the named corpus case must go red; restore it

## Delivery Record

- 外部行为: a valid table cell containing an inline-code pipe reads as one cell; no G11; escaped pipes and true multi-column tables keep their behavior.
- 影响面: `packages/bizsim-pack/src/lib/document.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`, `tests/fixtures/grammar/assessment/valid/register.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: named corpus case RED at `940a10e` (`G11 ... 10 cells, header 9`), GREEN after the fix; `node --test tests/lib/gates/grammar-corpus.spec.mjs` 6/6; four-file combination (grammar-corpus, grammar-combinatorial, cockpit-documents, artifact-gates) 56/56; minimal `tableRows()` returns `["H-1","pass","\`basis|sources\`"]`; `buildProjection(runs/l4-lead-20261028).errors` is `[]`; `prove-red` RED (`not ok 1 - table cells keep a pipe inside inline code`) then GREEN; full `node checks/test/run.mjs --all` 180 files / 1553 tests / 39.1s, with only the two expected release-artifact drift failures (`artifact-manifest`, `install-literals`) that require the Wave 5 `export-dist` re-cut; suite census updated for this case and the archived setup case
- 证据坐标: `tests/lib/gates/grammar-corpus.spec.mjs` :: `table cells keep a pipe inside inline code`; `tests/fixtures/grammar/assessment/valid/register.md`; `checks/test/suite-census.json`
- 先红检查: the named case failed with `G11: table under document header row 2 has 10 cells, header has 9`
- 未执行的检查: full `verify` and a release-clean full `test` after the Wave 5 `export-dist` re-cut; the current full-suite failures are the artifact cut drift, not a grammar/test failure

## Deviation Register

- none: no deviation
