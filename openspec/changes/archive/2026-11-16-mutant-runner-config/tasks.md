# Tasks

## 1. Suite-file check

- [x] 1.1 Red: `tests/checks/mutants.test.mjs` :: `a mutant suite must be a suite file, not any regular file`
- [x] 1.2 Require `isSuiteFile` + `assignLane` after the regular-file check in `suiteConfigErrors`

## 2. `--only`

- [x] 2.1 Red: `tests/checks/mutants.test.mjs` :: `an unknown mutant --only id is a configuration error`
- [x] 2.2 Add `onlySelectionErrors`; reject a missing value or unknown id before the mutation loop
- [x] 2.3 State both rules in `docs/testing.md`

## 3. Sighting

- [x] 3.1 Real entry: in a clean worktree, point M1 at `tests/README.md`, run `--only M1`, and record exit 2 with no report; restore
- [x] 3.2 Real entry: run `--only M99` and `--only` with no value; record exit 2 with the id/value message; run `--only M1`
- [x] 3.3 Falsifier: remove each guard; its named test goes red; restore

## 4. Landing

- [x] 4.1 `pnpm backlog:prove-red` for BUG-088 and BUG-092; record each RED/GREEN
- [x] 4.2 `pnpm test:checks`, `pnpm test:mutants` (clean tree), `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: the mutant runner exits 2 before mutating when a selected suite is not a suite file or `--only` is missing/unknown; a real suite and `--only M1` keep the SURVIVED/KILLED output.
- 影响面: `checks/mutants/run.mjs`, `tests/checks/mutants.test.mjs`, `docs/testing.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new cases (RED before the checks, GREEN after); each card's reverse patch re-ran its named test RED and the restored tree GREEN; a clean worktree with M1 pointed at `tests/README.md` ran `--only M1` → exit 2, `mutant suite is not a suite file`, no report; `--only M99` → exit 2 with `unknown mutant id: M99`; `--only` with no value → exit 2 with `--only needs a mutant id`; `--only M1` → exit 0 with `1/1 killed`; `pnpm test:checks` (54 files), `pnpm test:mutants` (14/14 killed), `pnpm backlog:prove-red` for BUG-088/092 (RED then GREEN), `pnpm openspec:check`, `pnpm verify:fast` (18 gates, pack skipped).
- 证据坐标: `tests/checks/mutants.test.mjs` :: `a mutant suite must be a suite file, not any regular file` / `an unknown mutant --only id is a configuration error`; the clean-worktree `--only` sightings; prove-red outputs.
- 先红检查: before the fix `suiteConfigErrors` accepted `tests/README.md` (expected 1, actual 0), and `--only M99` selected zero mutants and exited 0. The reverse patches reproduce each and the named tests fail on their own assertions.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
