# Tasks

## 1. Real-entry corpus

- [x] 1.1 Move `grammar-corpus.spec.mjs` to `tests/lib/gates/` and drive the real entries (`runGate`, `publishRun`, `writeBrief`, `assertCaseTarget`); run `node --test tests/lib/gates/grammar-corpus.spec.mjs` and record the fixture count. (4 tests, 34 invalid document fixtures + 7 valid baselines + 9 runtime fixtures.)
- [x] 1.2 Expand `tests/fixtures/grammar/` to five gates with at least six invalid documents each, valid baselines, runtime JSON entries, and `BUG-068`..`074` tags; the coverage test must assert the gates, rule ids, and bug tags. (frame 7, basis 7, assessment 6, panel 8, final 6; runtime 9.)
- [x] 1.3 Update `tests/lib/README.md` (gate suite) and remove the old core copy.

## 2. Kill-rate baseline and hooks

- [x] 2.1 Add M11–M14 (panel fence-blind report, cross-workspace receipt, unchecked symlink, skipped transaction rollback) to `checks/mutants/run.mjs`; every suite is a gate/CLI suite. (M2/M5/M6/M7 now point at the corpus; M1/M3/M4 at the gate suite; M8–M10 at CLI suites.)
- [x] 2.2 Run `pnpm test:mutants` on a clean tree and confirm 14/14 killed; fix any survivor or fixture that does not observe the defect. (M5 survived; added `panel/invalid/g08-duplicate-unqueried.md`, then 14/14.)
- [x] 2.3 Wire `pnpm test:mutants` into `dev/hooks/pre-push` and `release:smoke`, and update `docs/testing.md`, `docs/design/85-artifact-grammar.md`, `docs/guides/64-repo-hygiene.md`, `docs/guides/65-release.md`, `dev/README.md`, `tests/README.md`, and `checks/README.md`.

## 3. Absorbed test cleanup

- [x] 3.1 Replace the absorbed frame/basis/assessment/panel/final assertions in `tests/lib/gates/artifact-gates.spec.mjs` with the corpus; keep the `pev` header-key and `frame/RUN.md` residuals. (729 → 559 lines; 22 tests pass.)
- [x] 3.2 Move the `docs/spec-trace.md` `run-gates` proof to the corpus test and run `pnpm test:spec`. (526/526.)

## 4. Sighting

- [x] 4.1 Real entry: run `pnpm test:mutants` from a clean tree and record the 14/14 output in the Delivery Record.
- [x] 4.2 Falsifier: change one fixture's `expect` to a rule the gate does not report; `pnpm test:spec` must fail; restore and rerun green. (G8 → G99: `g08-duplicate-objective.md: expected /\bG99\b/, got: G8: ...`; restored 4/4.)

## Delivery Record

- 外部行为: `pnpm test:spec` drives the grammar corpus through the real `runGate`/`publishRun`/`writeBrief`/`assertCaseTarget`; `pnpm test:mutants` kills all fourteen canonical defects through gate/CLI suites; pre-push and `release:smoke` run the baseline.
- 影响面: `tests/lib/gates/grammar-corpus.spec.mjs`, `tests/fixtures/grammar/`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/README.md`, `checks/mutants/run.mjs`, `dev/hooks/pre-push`, `package.json`, `docs/spec-trace.md`, `docs/testing.md`, `docs/design/85-artifact-grammar.md`, `docs/guides/64-repo-hygiene.md`, `docs/guides/65-release.md`, `dev/README.md`, `tests/README.md`, `checks/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/grammar-corpus.spec.mjs` (4 tests, 34 invalid + 7 valid + 9 runtime); `pnpm test:spec` (526 pass); `pnpm test:checks` (319 pass); `pnpm test:mutants` (14/14 killed); `pnpm test:coverage` (165 files; coverage gate PASS, entry lane declared empty); `pnpm verify` (19 gates, including pack-artifact/pack-install); `pnpm test` (1267/1267); `pnpm openspec:check` (pass).
- 证据坐标: `tests/lib/gates/grammar-corpus.spec.mjs`, `tests/fixtures/grammar/`, `checks/mutants/run.mjs`, `runtime/reports/mutants.json`, `docs/spec-trace.md` (`run-gates` proof row), `tests/lib/gates/artifact-gates.spec.mjs` (PEV/RUN.md residuals).
- 先红检查: the G99 falsifier failed with `g08-duplicate-objective.md: expected /\bG99\b/, got: G8: heading "Objective" appears more than once at the same level`; M5 survived the first 14-mutant run and was killed only after adding `panel/invalid/g08-duplicate-unqueried.md` (a duplicate section the gate does not query), then the full run was 14/14.
- 未执行的检查: the `entry` lane is declared empty by `checks/test/run.mjs` (owner: client-entry-lane); `pnpm test:mutants` needs a clean tree and is therefore at pre-push/release, not in `verify:fast`.
- 删除判例: the absorbed `artifact-gates` cases are frame G9/G8/G11/G13, final G15 + fenced DEC, panel fenced brief/PANEL + G4 + fenced TBD + G15/G8 + G11, basis G11, and assessment G11; each is covered by a `tests/fixtures/grammar/<gate>/invalid/` fixture. PEV G15/G16 and frame/RUN.md remain in the residual test.

## Deviation Register

- none: the corpus keeps the `pev` and `frame/RUN.md` residuals because the five-gate corpus does not reach those entries; this is a recorded scope boundary, not a dropped assertion.
