# Tasks

## 1. Real-entry corpus

- [ ] 1.1 Move `grammar-corpus.spec.mjs` to `tests/lib/gates/` and drive the real entries (`runGate`, `publishRun`, `writeBrief`, `assertCaseTarget`); run `node --test tests/lib/gates/grammar-corpus.spec.mjs` and record the fixture count.
- [ ] 1.2 Expand `tests/fixtures/grammar/` to five gates with at least six invalid documents each, valid baselines, runtime JSON entries, and `BUG-068`..`074` tags; the coverage test must assert the gates, rule ids, and bug tags.
- [ ] 1.3 Update `tests/lib/README.md` (gate suite) and remove the old core copy.

## 2. Kill-rate baseline and hooks

- [ ] 2.1 Add M11–M14 (panel fence-blind report, cross-workspace receipt, unchecked symlink, skipped transaction rollback) to `checks/mutants/run.mjs`; every suite is a gate/CLI suite.
- [ ] 2.2 Run `pnpm test:mutants` on a clean tree and confirm 14/14 killed; fix any survivor or fixture that does not observe the defect.
- [ ] 2.3 Wire `pnpm test:mutants` into `dev/hooks/pre-push` and `release:smoke`, and update `docs/testing.md`, `docs/design/85-artifact-grammar.md`, `docs/guides/64-repo-hygiene.md`, `dev/README.md`, `tests/README.md`, and `checks/README.md`.

## 3. Absorbed test cleanup

- [ ] 3.1 Replace the absorbed frame/basis/assessment/panel/final assertions in `tests/lib/gates/artifact-gates.spec.mjs` with the corpus; keep the `pev` header-key and `frame/RUN.md` residuals.
- [ ] 3.2 Move the `docs/spec-trace.md` `run-gates` proof to the corpus test and run `pnpm test:spec`.

## 4. Sighting

- [ ] 4.1 Real entry: run `pnpm test:mutants` from a clean tree and record the 14/14 output in the Delivery Record.
- [ ] 4.2 Falsifier: change one fixture's `expect` to a rule the gate does not report; `pnpm test:spec` must fail; restore and rerun green.

## Delivery Record

- 外部行为: `pnpm test:spec` runs the grammar corpus through the real `runGate`/`publishRun`/`writeBrief`/`assertCaseTarget`; `pnpm test:mutants` kills all fourteen canonical defects through gate/CLI suites; pre-push and `release:smoke` run the baseline.
- 影响面: `tests/lib/gates/grammar-corpus.spec.mjs`, `tests/fixtures/grammar/`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/README.md`, `checks/mutants/run.mjs`, `dev/hooks/pre-push`, `package.json`, `docs/spec-trace.md`, `docs/testing.md`, `docs/design/85-artifact-grammar.md`, `docs/guides/64-repo-hygiene.md`, `dev/README.md`, `tests/README.md`, `checks/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/grammar-corpus.spec.mjs` (4 tests, 33 document fixtures + 9 runtime fixtures); `pnpm test:spec` (526 pass); `pnpm test:checks` (319 pass); the mutant run is not collected yet.
- 证据坐标: `tests/lib/gates/grammar-corpus.spec.mjs`, `tests/fixtures/grammar/`, `checks/mutants/run.mjs`
- 先红检查: not collected yet; the falsifier is task 4.2.
- 未执行的检查: `pnpm test:mutants` not run yet (the tree must be clean; task 2.2); `pnpm verify:fast` and `pnpm openspec:check` will run before archive.

## Deviation Register

- none: the corpus keeps the `pev`/`RUN.md` residuals because the five-gate corpus does not reach those entries; this is a recorded scope boundary, not a dropped assertion.
