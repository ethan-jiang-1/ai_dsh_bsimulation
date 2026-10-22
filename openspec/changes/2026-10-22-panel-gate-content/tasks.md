# Tasks

## 1. Red tests

- [ ] 1.1 `tests/lib/artifact-gates.test.mjs`: the panel gate fails on the
  untouched scaffold brief (empty `- Run:` lines) while RUBRIC/PANEL/verdicts
  are present (red first)
- [ ] 1.2 the panel gate fails on a verdict with empty `top_strengths` /
  `must_answer` / `basis_refs`, an empty `verdict` string, and a non-number
  `confidence`; a filled verdict and an empty `kill_criteria` still pass

## 2. Implementation

- [ ] 2.1 `src/lib/gates/panel.mjs`: reject brief lines with empty values;
  reject empty/ill-typed verdict fields per the design (kill_criteria exempt)

## 3. Docs and close

- [ ] 3.1 delta scenarios folded into `openspec/specs/expert-panel/spec.md` at
  archive; update the spec-trace proof wording if the named test changes
- [ ] 3.2 Run `pnpm verify` + `pnpm test` + `pnpm openspec:check`; archive and
  move the card to 已修

## Delivery Record

- 外部行为: pending — this change is open; nothing landed yet.
- 影响面: pending.
- 实际跑了什么: nothing yet.
- 未执行的检查: all, until landing.

## Deviation Register

- none: no deviations so far.
