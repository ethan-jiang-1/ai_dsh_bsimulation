# Tasks

## 1. Red test

- [x] 1.1 `tests/lib/artifact-gates.test.mjs`: a FINAL with an empty `## Evidence map` fails naming the section
- [x] 1.2 the existing complete-FINAL test still passes

## 2. Implementation

- [x] 2.1 `final.mjs`: read the `## Evidence map` body; reject a body with no reference-shaped line
- [x] 2.2 keep the other section checks unchanged

## 3. Contract

- [x] 3.1 `decision-brief` delta: evidence-map rule, mechanical scenario, human-review boundary
- [x] 3.2 archive with `openspec archive --yes`

## Delivery Record

- 外部行为: a FINAL with an empty evidence map now fails `--gate final`; a cited
  map passes.
- 影响面: `src/lib/gates/final.mjs`, `openspec/specs/decision-brief/spec.md`,
  `tests/lib/artifact-gates.test.mjs`.
- 实际跑了什么: `pnpm test` (red before, green after), `pnpm verify`,
  `openspec validate --all --strict`.
- 未执行的检查: no judgment of whether a reference supports a claim.

## Deviation Register

- none: the requirement was narrowed to what a keyless gate can check, and the
  human half is written into the spec rather than dropped.
