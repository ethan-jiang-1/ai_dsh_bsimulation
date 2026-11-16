# Tasks

## 1. Suite-file check

- [ ] 1.1 Red: `tests/checks/mutants.test.mjs` :: `a mutant suite must be a suite file, not any regular file`
- [ ] 1.2 Require `isSuiteFile` + `assignLane` after the regular-file check in `suiteConfigErrors`

## 2. `--only`

- [ ] 2.1 Red: `tests/checks/mutants.test.mjs` :: `an unknown mutant --only id is a configuration error`
- [ ] 2.2 Add `onlySelectionErrors`; reject a missing value or unknown id before the mutation loop
- [ ] 2.3 State both rules in `docs/testing.md`

## 3. Sighting

- [ ] 3.1 Real entry: in a clean worktree, point M1 at `tests/README.md`, run `--only M1`, and record exit 2 with no report; restore
- [ ] 3.2 Real entry: run `--only M99` and `--only` with no value; record exit 2 with the id/value message; run `--only M1`
- [ ] 3.3 Falsifier: remove each guard; its named test goes red; restore

## 4. Landing

- [ ] 4.1 `pnpm backlog:prove-red` for BUG-088 and BUG-092; record each RED/GREEN
- [ ] 4.2 `pnpm test:checks`, `pnpm test:mutants` (clean tree), `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: the mutant runner exits 2 before mutating when a selected suite is not a suite file or `--only` is missing/unknown; a real suite and `--only M1` keep the SURVIVED/KILLED output.
- 影响面: `checks/mutants/run.mjs`, `tests/checks/mutants.test.mjs`, `docs/testing.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new cases (RED before the checks, GREEN after); the clean-worktree `--only` sighting; `pnpm backlog:prove-red` for BUG-088/092; `pnpm test:checks`; `pnpm test:mutants`; `pnpm openspec:check`; `pnpm verify:fast`
- 证据坐标: `tests/checks/mutants.test.mjs` :: `a mutant suite must be a suite file, not any regular file` / `an unknown mutant --only id is a configuration error`; prove-red outputs
- 先红检查: before the fix `suiteConfigErrors` accepted `tests/README.md`, and `--only M99` selected zero mutants and exited 0. The reverse patches reproduce each and the named tests fail on their own assertions.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
