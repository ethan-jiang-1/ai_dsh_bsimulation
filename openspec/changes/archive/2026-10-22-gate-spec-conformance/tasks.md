# Tasks

## 1. Red tests

- [x] 1.1 `checkFinal`: a FINAL without `Open gaps` fails; with it passes.
- [x] 1.2 `checkPanel`: a verdict without `top_strengths` or `must_answer` fails.
- [x] 1.3 `checkScenario`: the blank template fails; a filled Driver Tree +
      Scenario Matrix passes; a missing formula, `B-*` ref, trigger, or owner
      fails.
- [x] 1.4 Gate matrix: `scenario` is in `reviewed` for all three run types.
- [x] 1.5 CLI: quick_review and stress_test need a valid scenario model before
      `reviewed`.

## 2. Implement

- [x] 2.1 `check.mjs`: `sectionTable`/`column` helpers, `checkScenario`,
      `GATES`, `runGate`, `phaseGates`.
- [x] 2.2 `checkFinal`: add `Open gaps`; `checkPanel`: add `top_strengths` and
      `must_answer`.
- [x] 2.3 Docs: `50-run-state` matrix + gate list, run manual gate list,
      `NODES.md` scenario minimum.

## 3. Verify and close

- [x] 3.1 `pnpm verify`, `pnpm test`, `openspec validate --strict`.
- [x] 3.2 Archive; update the issue and the audit progress table.

## Delivery Record

- 外部行为: FINAL now requires `Open gaps`; a panel verdict requires
  `top_strengths` and `must_answer`; a new `scenario` gate requires a driver
  formula + `B-*` ref and a base + one alternative with trigger + human owner;
  `reviewed` includes `scenario` for every run type.
- 影响面: check.mjs, run manual, NODES.md, docs/design/50-run-state.md,
  tests/lib/artifact-gates.test.mjs, tests/lib/scenario.test.mjs,
  tests/lib/gates.test.mjs, tests/cli.test.mjs.
- 实际跑了什么: red tests (4 failures: FINAL/panel/matrix/scenario import);
  then `pnpm test` 54/54; `pnpm verify` 9/9; `openspec validate --strict`
  valid; real runs `sample-1` scenario/panel/final PASS, `sample-2` scenario
  PASS; `bsim --help` lists `scenario`.
- 未执行的检查: `present` record (deferred to its own change), numeric
  correctness (PEV owns it), base-only scenario policy.

## Deviation Register

- none: no deviation; one conformance seam, one capability delta
