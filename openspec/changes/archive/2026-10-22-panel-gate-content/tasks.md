# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/artifact-gates.test.mjs`: the panel gate fails on the
  untouched scaffold brief (empty `- Run:` lines) while RUBRIC/PANEL/verdicts
  are present (red first: 4/6 before the fix)
- [x] 1.2 the panel gate fails on a verdict with empty `top_strengths` /
  `must_answer` / `basis_refs`, an empty `verdict` string, and a non-number
  `confidence`; a filled verdict and an empty `kill_criteria` still pass

## 2. Implementation

- [x] 2.1 `src/lib/gates/panel.mjs`: reject brief lines with empty values;
  reject empty/ill-typed verdict fields per the design (kill_criteria exempt);
  helpers' `writePanel` now writes a filled brief (a valid panel includes one)

## 3. Docs and close

- [x] 3.1 delta scenarios folded into `openspec/specs/expert-panel/spec.md` at
  archive; spec-trace proof rows point at the new strongest tests
- [x] 3.2 Run `pnpm verify` + `pnpm test` + `pnpm openspec:check`; archive and
  move the card to 已修
  - closeout note: archived 2026-10-22; the Delivery Record names verify/test,
    `openspec archive` validated the change, and `pnpm openspec:check` is green
    on the current tree. The sweep found this box open and corrected it.

## Delivery Record

- 外部行为: `bsim check --gate panel` now fails on an unfilled brief field
  (`brief.md: unfilled field "Run"`) and on content-free verdicts
  (`<lens>.json: top_strengths is empty`, empty verdict string, non-number
  confidence); `kill_criteria` may stay empty.
- 影响面: `src/lib/gates/panel.mjs`, `tests/lib/artifact-gates.test.mjs`,
  `tests/helpers/run.mjs` (writePanel writes a filled brief), the two CLI
  suites that build on it, `openspec/specs/expert-panel/spec.md`,
  `docs/spec-trace.md`.
- 实际跑了什么: `node --test tests/lib/artifact-gates.test.mjs` red (4/6)
  before the fix, green (6/6) after; full `pnpm test` red (153/155) with the
  old helpers then green 155/155; `pnpm verify` PASS (9 gates).
- 未执行的检查: no model run; the panel content judgment stays with the H1
  human review (the gate proves structure, not quality).

## Deviation Register

- none: the implementation matches the delta spec scenarios exactly.
