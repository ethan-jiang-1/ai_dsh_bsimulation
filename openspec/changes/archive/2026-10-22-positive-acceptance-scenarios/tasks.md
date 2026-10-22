# Tasks

## 1. Spec deltas

- [x] 1.1 `simulation-basis`: success scenario for a filled Basis
- [x] 1.2 `scenario-model`: success scenario for a filled driver tree and matrix
- [x] 1.3 `expert-panel`: success scenario for three structured verdicts
- [x] 1.4 `decision-brief`: success scenario for a complete FINAL

## 2. Proof

- [x] 2.1 Every new scenario names an existing keyless test (design table)
- [x] 2.2 `pnpm test` green with the tests unchanged
- [x] 2.3 `openspec validate 2026-10-22-positive-acceptance-scenarios --strict` valid
- [x] 2.4 `openspec validate --all --strict` green after the archive

## Delivery Record

- 外部行为: none. Four capability specs gain one success scenario each; the
  failure scenarios are copied unchanged.
- 影响面: `openspec/specs/{simulation-basis,scenario-model,expert-panel,decision-brief}`.
- 实际跑了什么: `pnpm test` 106/106 before and after; `pnpm openspec:check`
  PASS with the change active and after the archive; `openspec validate --all
  --strict` 6/6; the four proving tests named in `design.md` are part of the suite.
- 未执行的检查: no code change, so no new behavior test is owed; the scenarios do
  not claim semantic quality.

## Deviation Register

- The change id is `2026-10-22-positive-acceptance-scenarios`, while the issue
  planned `acceptance-positive-coverage`. The issue's `## Change map` is updated
  to the real id; the scope is unchanged.
