# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/frame-binding.test.mjs`: a constraint row with `FC-1`
  passes; a missing ref fails; an unknown `FC-9`/`DP-9` fails; a preference row
  with `DP-1` passes; a non-v3 Basis without the column keeps the old rules.

## 2. Implementation

- [x] 2.1 `gates/basis.mjs`: version-conditional `frame_ref` column, role
  requirement, id resolution against `frame/GOAL.md`, and a missing-frame fail.
- [x] 2.2 `BASIS.md` template and the test helper gain the column; the default
  row leaves it empty.
- [x] 2.3 `basis` skill: name the `frame_ref` rule and the two roles.

## 3. Docs

- [x] 3.1 `docs/design/30`, `docs/design/50`, `docs/guides/61` (the frame_ref
  rule is also in the skill/run manual).
- [x] 3.2 `docs/spec-trace.md`: the row after the archive.

## Delivery Record

- 外部行为: v3+ Basis rows have a `frame_ref`; a `constraint`/
  `decision_preference` row must resolve to an `FC-*`/`DP-*` in
  `frame/GOAL.md`; a missing/unknown ref fails the basis gate; legacy runs keep
  the old rules.
- 影响面: `gates/basis.mjs`, the Basis template, the test helper, the basis
  skill, and docs. No new gate, state field, or digest; no version bump (both I3
  changes define v3).
- 实际跑了什么: `pnpm test` — 237 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS; the frame-binding tests cover valid, missing,
  unknown, missing-frame, and legacy cases.
- 未执行的检查: no live run; the prose match between the constraint text and the
  frame is a human H0 review, not a keyless check.

## Deviation Register

- none: the implementation follows the proposal; the basis gate is the existing
  owner and the check is version-conditional.
