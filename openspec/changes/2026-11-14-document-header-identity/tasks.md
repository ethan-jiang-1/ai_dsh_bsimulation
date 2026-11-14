# Tasks

## 1. Identity header scope

- [x] 1.1 Red: `tests/lib/gates/artifact-gates.spec.mjs` :: `outcome_kind must be in the top identity block, not a section body`
- [x] 1.2 Add `topHeaderValue`; use it in the final gate

## 2. Digest header normalization

- [x] 2.1 Red: `tests/lib/gates/sources.spec.mjs` :: `a v2 digest ignores readiness with a mixed-case header`
- [x] 2.2 Trim/lowercase the sources header before matching `readiness`

## 3. Landing

- [x] 3.1 `pnpm backlog:prove-red` for BUG-069 and BUG-072; record RED/GREEN
- [x] 3.2 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: A section-body `outcome_kind` no longer satisfies FINAL identity; a mixed-case `Readiness` header no longer moves a v2 digest on a readiness-only flip.
- 影响面: `src/lib/md.mjs`, `src/lib/gates/final.mjs`, `src/lib/digest.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/sources.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new tests (RED before the fixes); `pnpm backlog:prove-red` for BUG-069/072 (RED then GREEN); `pnpm test:spec`; `pnpm test`; `pnpm verify:fast`
- 证据坐标: the two named tests; prove-red outputs
- 先红检查: both tests failed before the header scope/normalization changes; each reverse patch re-ran through prove-red and failed again
- 未执行的检查: full `pnpm verify` (pack-install) was not run

## Deviation Register

- none: no deviation
