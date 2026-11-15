# Tasks

## 1. Preflight

- [x] 1.1 Red: `tests/checks/mutants.test.mjs` :: `a missing mutant suite is a config error, not KILLED`
- [x] 1.2 Add `suiteConfigErrors`; validate selected mutants and exit 2 before applying a mutation
- [x] 1.3 State the config-error rule in `docs/testing.md`

## 2. Sighting

- [x] 2.1 Real entry: `node checks/mutants/run.mjs --only M1` on an unmodified tree reports a real KILLED row; temporarily point M1 at a missing suite and observe the exit-2 message and absent report
- [x] 2.2 Falsifier: make `suiteConfigErrors` return `[]`; the named test must go red; restore the fix

## 3. Landing

- [x] 3.1 `pnpm backlog:prove-red BUG-082-mutants-missing-suite-killed`; record RED/GREEN
- [x] 3.2 `pnpm test:checks`, `pnpm test:mutants` (clean tree), `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: a selected mutant whose suite is missing or not a regular file makes `pnpm test:mutants` exit 2 with the mutant id and path, before any mutation and without writing a report or a KILLED row.
- 影响面: `checks/mutants/run.mjs`, `tests/checks/mutants.test.mjs`, `docs/testing.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new config test (RED at import before the export; RED with `0 !== 1` under the disabled-preflight reverse patch; GREEN after); a clean worktree with M1 pointed at a nonexistent `does-not-exist.spec.mjs` under tests/lib/gates ran `node checks/mutants/run.mjs --only M1` → exit 2, the invalid-configuration message with M1 and the path, and no report; `pnpm test:checks` (54 files); `pnpm test:mutants` on the clean tree → 14/14 killed; `pnpm backlog:prove-red BUG-082-mutants-missing-suite-killed` (RED then GREEN); `pnpm openspec:check`; `pnpm verify:fast` (18 gates, pack skipped).
- 证据坐标: `tests/checks/mutants.test.mjs` :: `a missing mutant suite is a config error, not KILLED`; the clean-worktree `--only M1` run; `pnpm test:mutants` 14/14; prove-red output.
- 先红检查: the pre-fix runner had no config check, so the new test's function did not exist; the reverse patch disables `suiteConfigErrors` (keeps its export) and the named test fails with `0 !== 1`; the old runner's mapping records any non-zero suite status as `KILLED`, and the clean-worktree probe would have printed `KILLED M1 ... (does-not-exist)` with exit 0.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
