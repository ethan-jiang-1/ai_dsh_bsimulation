# Tasks

## 1. Lock the contract

- [ ] 1.1 Red: `tests/lib/gates/grammar-corpus.spec.mjs` :: `an inline-code comment close stays inside the comment`
- [ ] 1.2 Add `commentClose` and use it in the two open-comment branches
- [ ] 1.3 Update `checks/test/suite-census.json` for the new corpus case

## 2. Sighting

- [ ] 2.1 Real entry: `runGate(run, 'basis')` rejects a valid Basis whose table is inside a comment containing `` `-->` ``; the hidden table stays absent
- [ ] 2.2 Falsifier: remove the inline-code skip from `commentClose`; the named case accepts the commented table and goes red

## Delivery Record

- 外部行为: an inline-code `-->` inside an open comment no longer closes it; a normal `-->` still closes; the commented table stays absent from the basis gate.
- 影响面: `packages/bizsim-pack/src/lib/document.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: red/green and `prove-red` recorded after the fix
- 证据坐标: `tests/lib/gates/grammar-corpus.spec.mjs` :: `an inline-code comment close stays inside the comment`
- 先红检查: the named case fails because `runGate(run, 'basis')` returns `ok: true` for the commented table
- 未执行的检查: full `verify` and the release-clean full test after the Wave 5 `export-dist` re-cut

## Deviation Register

- none: no deviation
