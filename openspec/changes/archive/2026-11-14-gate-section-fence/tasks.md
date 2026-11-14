# Tasks

## 1. Fence-aware structure

- [x] 1.1 Red: `tests/lib/gates/artifact-gates.spec.mjs` :: `a heading inside a fenced block does not satisfy the gate`
- [x] 1.2 Add `hasSection`/`hasLine` and fence-aware section readers in `md.mjs`
- [x] 1.3 Use them in structure/assessment/basis

## 2. Landing

- [x] 2.1 `pnpm backlog:prove-red BUG-068-gate-heading-substring`; record RED/GREEN
- [x] 2.2 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: A heading or phase line inside a fenced block no longer satisfies structure/assessment/basis; a real heading still does.
- 影响面: `src/lib/md.mjs`, `src/lib/gates/structure.mjs`, `src/lib/gates/assessment.mjs`, `src/lib/gates/basis.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new test (RED before the fix); `pnpm backlog:prove-red BUG-068` (RED then GREEN); `pnpm test:spec`; `pnpm test`; `pnpm verify:fast`
- 证据坐标: `tests/lib/gates/artifact-gates.spec.mjs` :: `a heading inside a fenced block does not satisfy the gate`; prove-red output
- 先红检查: the test failed before the fence-aware predicate (all three gates accepted the fenced copy); the reverse patch re-ran through prove-red and failed again
- 未执行的检查: full `pnpm verify` (pack-install) was not run

## Deviation Register

- none: no deviation
