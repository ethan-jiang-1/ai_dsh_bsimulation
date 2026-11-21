# Tasks

## 1. Lock the contract

- [ ] 1.1 Red: add the inline-code pipe row to `tests/fixtures/grammar/assessment/valid/register.md` and the named case to `tests/lib/gates/grammar-corpus.spec.mjs`
- [ ] 1.2 Red: run the named corpus case; it fails with G11
- [ ] 1.3 Add the `inlineCodeEnd` helper and use it in `splitRow` and `stripComments`

## 2. Sighting

- [ ] 2.1 Real entry: `buildProjection()` on `runs/l4-lead-20261028` has no G11 for the two inline-code tables; record the local observation
- [ ] 2.2 Falsifier: remove the inline-code branch from `splitRow`; the named corpus case must go red; restore it

## Delivery Record

- 外部行为: a valid table cell containing an inline-code pipe reads as one cell; no G11; escaped pipes and true multi-column tables keep their behavior.
- 影响面: `packages/bizsim-pack/src/lib/document.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`, `tests/fixtures/grammar/assessment/valid/register.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: named corpus case RED at the red commit: `G11 ... row 2 has 10 cells, header has 9`; green, `prove-red`, and full verify run after the fix
- 证据坐标: `tests/lib/gates/grammar-corpus.spec.mjs` :: `table cells keep a pipe inside inline code`; the fixture row in `tests/fixtures/grammar/assessment/valid/register.md`
- 先红检查: the named case failed with `G11: table under document header row 2 has 10 cells, header has 9`
- 未执行的检查: green, `prove-red`, and full `verify`/`test` after the fix

## Deviation Register

- none: no deviation
