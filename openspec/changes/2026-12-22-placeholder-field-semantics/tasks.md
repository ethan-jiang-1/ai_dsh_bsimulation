# Tasks

## 1. Red tests and implementation (four cards, independent regressions)

- [x] 1.1 BUG-951 — `tests/lib/gates/round4-field-semantics.spec.ts :: PLAN unknown needs non-placeholder owner and route values`; confirm RED before implementation and GREEN after.
- [x] 1.2 BUG-952 — `tests/lib/gates/round4-field-semantics.spec.ts :: confirmed frame rejects placeholder decision questions`; confirm RED before implementation and GREEN after.
- [x] 1.3 BUG-956 — `tests/lib/gates/round4-field-semantics.spec.ts :: FINAL rejects a multi-line placeholder prose section`; confirm RED before implementation and GREEN after.
- [x] 1.4 BUG-962 — `tests/lib/gates/round4-field-semantics.spec.ts :: scenario Driver Tree rejects placeholder formulas`; confirm RED before implementation and GREEN after.
- [x] 1.5 Implement shared value checks at the four owners without changing the contracts or valid boundaries. Re-run existing gate suites.
- [x] 1.6 Run `pnpm verify:fast`, collect diffs and per-card reverse patches; independent review before archive.

## 2. Sighting

- [x] 2.1 Real entry: `bsim check --gate plan|frame|final|scenario` / exported `runGate` on seeded cases; all four fail on the contract-invalid inputs after the fix and pass their concrete controls.
- [x] 2.2 Falsifier: reverting the production hunk for a gate turns its named regression red; restoring it makes it green; no test hunk is in the reverse patch.

## Delivery Record

- 外部行为: PLAN unknown labels, confirmed H0 questions, FINAL required prose blocks and Scenario driver formulas reject placeholder/missing values while valid inputs pass.
- 影响面: `packages/bizsim-pack/src/lib/gates/plan.ts`, `packages/bizsim-pack/src/lib/run-question.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `tests/lib/gates/round4-field-semantics.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate validation / rule drift
- 选层理由: real runGate on seeded cases sees the exact artifact contract at the lowest deterministic gate seam; browser/CLI formatting is blind to these predicate outcomes.
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/gates/round4-field-semantics.spec.ts` (4 passed), the relevant existing gate suites (110 passed), `pnpm test:spec` (177 files / 1699 passed), `pnpm test:e2e` (68 files / 644 passed), `pnpm verify:fast` final run recorded below
- 证据坐标: four tests in `tests/lib/gates/round4-field-semantics.spec.ts`; red run under current changes reverted: 4 failed (not import/setup), green run after restore: 4 passed; reverse patches below per card.
- 先红检查: the four regression titles fail on the pre-fix predicates and pass with the fix; existing positive/boundary controls included in the new and prior suites.
- 未执行的检查: browser/page checks (not applicable to pure Node gate predicates; full spec and e2e lanes ran)
- 归属文件: `packages/bizsim-pack/src/lib/gates/plan.ts`, `packages/bizsim-pack/src/lib/run-question.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `tests/lib/gates/round4-field-semantics.spec.ts`

## Deviation Register

- none: used the existing shared placeholder predicates; no contract or scope change.
