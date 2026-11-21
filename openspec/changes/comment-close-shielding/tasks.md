# Tasks

## 1. Lock the contract

- [x] 1.1 Red: `tests/lib/gates/grammar-corpus.spec.mjs` :: `an inline-code comment close stays inside the comment`
- [x] 1.2 Add `commentClose` and use it in the two open-comment branches
- [x] 1.3 Update `checks/test/suite-census.json` for the new corpus case
- [x] 1.4 Boundary: an unclosed span does not hide a comment close (`an unclosed span does not hide a comment close`)

## 2. Sighting

- [x] 2.1 Real entry: `runGate(run, 'basis')` rejects a valid Basis whose table is inside a comment containing `` `-->` ``; the hidden table stays absent
- [x] 2.2 Falsifier: remove the inline-code skip from `commentClose`; the named case accepts the commented table and goes red

## Delivery Record

- 外部行为: an inline-code `-->` inside an open comment no longer closes it; a normal `-->` still closes; the commented table stays absent from the basis gate.
- 影响面: `packages/bizsim-pack/src/lib/document.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`, `checks/test/suite-census.json`, `docs/spec-trace.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: named case RED at `895e8a4` (`expected false, actual true`), GREEN after the fix; `grammar-corpus.spec.mjs` 8/8 including the unclosed-span boundary; real `runGate(run, 'basis')` returns `false` with `missing ## Basis Items table`; suite census 8->9; `prove-red` RED (`not ok 1 - an inline-code comment close stays inside the comment`) then GREEN
- 证据坐标: `tests/lib/gates/grammar-corpus.spec.mjs` :: `an inline-code comment close stays inside the comment` and `an unclosed span does not hide a comment close`
- 先红检查: the named case failed because `runGate(run, 'basis')` returned `ok: true` for the commented table
- 未执行的检查: full `verify` and the release-clean full test after the Wave 5 `export-dist` re-cut

## Deviation Register

- none: no deviation
