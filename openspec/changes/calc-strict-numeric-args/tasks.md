# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `computeMetric rejects null, empty string, boolean, and array parameters as not numeric` in `tests/lib/method/calc.spec.mjs` and observe RED
- [x] 1.2 Enforce strict finite-numeric parsing in `packages/bizsim-pack/src/lib/calc.mjs#computeMetric`
- [x] 1.3 Update `checks/test/suite-census.json`, run `pnpm backlog:prove-red BUG-246-compute-metric-coerces-null-empty-bool-to-number`, re-cut `0.5.6`, and complete independent review

## 2. Sighting

- [x] 2.1 Real entry: `computeMetric('calc.revenue.v1', ...)` with `null`, `""`, `"   "`, `true`, `false`, `[]`, `{}`
- [x] 2.2 Falsifier: reverse patch in `BUG-246` causes `tests/lib/method/calc.spec.mjs` regression to fail

## Delivery Record

- 外部行为: `computeMetric` 拒绝 `null`、空/空白字符串、布尔值、数组与对象参数并抛出 `not numeric`（非对象参数集合抛出 `parameters must be an object`），不再做 JS 隐式转数字
- 影响面: `packages/bizsim-pack/src/lib/calc.mjs`, `tests/lib/method/calc.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/method/calc.spec.mjs tests/cli/calc.e2e.mjs tests/lib/gates/scenario.spec.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-246-compute-metric-coerces-null-empty-bool-to-number`
- 证据坐标: `tests/lib/method/calc.spec.mjs` :: `computeMetric rejects null, empty string, boolean, and array parameters as not numeric`
- 先红检查: `node --test --test-name-pattern="computeMetric rejects null, empty string, boolean, and array parameters as not numeric" tests/lib/method/calc.spec.mjs` -> FAIL (`Missing expected exception: expected rejection for null`)
- 未执行的检查: none

## Deviation Register

- none: scoped to `BUG-246` in `packages/bizsim-pack/src/lib/calc.mjs`
