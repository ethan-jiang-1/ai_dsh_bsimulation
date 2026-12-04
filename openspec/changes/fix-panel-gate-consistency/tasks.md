# Tasks

## 1. Panel Unanimity & Chinese Negation Scope

- [x] 1.1 Add red regression tests in `tests/lib/gates/gates.spec.mjs` (`BUG-463`, `BUG-464`) and verify both fail RED first.
- [x] 1.2 Reuse `panelVerdictClass` polarity buckets in `checkChairConsistency` and clause-bounded negation checking in `matchesUnanimousVerdict` inside `packages/bizsim-pack/src/lib/gates/panel.mjs`.
- [x] 1.3 Run gate suites (`gates.spec.mjs`, `grammar-corpus.spec.mjs`, `bilingual-gates.spec.mjs`), `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red` x2, and independent review.

## 2. Sighting

- [x] 2.1 Real entry: `checkPanel` passes same-polarity `[support, strong_support]` and `没有任何席位支持` while refusing real cross-camp splits and contradictions.
- [x] 2.2 Falsifier: restore raw string set in `checkChairConsistency` and fixed lookbehind in `panel.mjs`; `gates.spec.mjs` and `backlog:prove-red` fail red.

## Delivery Record

- 外部行为: `bsim check --gate panel` recognizes same-polarity verdicts (`support`+`strong_support`, `oppose`+`strong_oppose`) as unanimous and accepts clause-negated Chinese support expressions inside unanimous oppose consensus.
- 影响面: `packages/bizsim-pack/src/lib/gates/panel.mjs`, `tests/lib/gates/gates.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate / panel verdict polarity bucketing & Chinese negation scope
- 选层理由: `tests/lib/gates/gates.spec.mjs` runs `runGate(runDir, 'panel')` (`checkPanel`) directly on real initialized case bundles.
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/gates/gates.spec.mjs tests/lib/gates/grammar-corpus.spec.mjs tests/lib/gates/bilingual-gates.spec.mjs` (pass), `pnpm verify:fast` (pass)
- 证据坐标: `tests/lib/gates/gates.spec.mjs`
- 先红检查: Both regression tests confirmed RED before `gates/panel.mjs` edit
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: scoped cleanly to `lib/gates/panel.mjs`.
