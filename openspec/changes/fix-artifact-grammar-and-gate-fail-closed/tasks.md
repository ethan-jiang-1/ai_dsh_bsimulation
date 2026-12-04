# Tasks

## 1. Grammar & Fail-Closed Gate Fixes

- [x] 1.1 Add red regressions across `document.spec.mjs`, `artifact-gates.spec.mjs`, `candidate-plan.e2e.mjs`, and `scenario.spec.mjs`, and observe RED on all 4 before source edits.
- [x] 1.2 Implement CommonMark backtick info-string check (`lib/document.mjs`), `normalizeLines` + Question presence parity (`lib/gates/structure.mjs`), `comparisonSet` error propagation (`lib/gates/plan.mjs`), and `isRecord` guard on `model.derived` (`lib/gates/scenario.mjs`).
- [x] 1.3 Run all 8 gate/grammar/defensive suites (134/134 pass), update `suite-census.json`, commit, run `verify:fast`, and run `prove-red` x4.

## 2. Sighting

- [x] 2.1 Real entry: `parseDocument` and `bsim check --gate structure|plan|scenario` evaluate real artifacts cleanly.
- [x] 2.2 Falsifier: Reverting any of BUG-494/495/500/505 hunks fails its regression test via `pnpm backlog:prove-red`.

## Delivery Record

- 外部行为: Inline triple-backtick code spans parse cleanly, CRLF/missing `CURRENT.md` Questions fail `checkStructure`, corrupt `DECISIONS.md` fails `checkPlan` directly, and malformed `model.derived` entries return structured errors from `checkScenario`.
- 影响面: `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/src/lib/gates/plan.mjs`, `packages/bizsim-pack/src/lib/gates/scenario.mjs`, `tests/lib/method/document.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/candidate-plan.e2e.mjs`, `tests/lib/gates/scenario.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate / grammar misparse & swallowed errors
- 选层理由: All four failures are deterministic in-process parser and gate contracts tested directly through `parseDocument` and `runGate`.
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/method/document.spec.mjs tests/lib/gates/grammar-corpus.spec.mjs tests/lib/gates/grammar-combinatorial.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/candidate-plan.e2e.mjs tests/lib/gates/scenario.spec.mjs tests/lib/gates/gates.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (134/134 pass), `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red` x4.
- 证据坐标: `tests/lib/method/document.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/candidate-plan.e2e.mjs`, `tests/lib/gates/scenario.spec.mjs`
- 先红检查: Observed all 4 new regressions fail cleanly before source fixes (`document.spec.mjs` G4, `artifact-gates.spec.mjs` `true !== false`, `candidate-plan.e2e.mjs` `active candidate`, `scenario.spec.mjs` TypeError).
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: all four bugs belong to the `run/gates` fail-closed parsing/gate contract.
