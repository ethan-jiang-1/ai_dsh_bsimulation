# Tasks

## 1. Count scale and LTV arpu period validation

- [x] 1.1 Write RED regression test in `tests/lib/method/calc.spec.mjs` (`computeMetric rejects scaled count inputs and non-monthly ltv arpu units`).
- [x] 1.2 Enforce `COUNT_BASE_PIN` (`scale === 'base'`) and `calc.ltv.v1` monthly `arpu` check in `packages/bizsim-pack/src/lib/calc.mjs`.
- [x] 1.3 Verify GREEN on `calc.spec.mjs` and `defensive-coverage.spec.mjs` plus `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim calc` (`computeMetric` / `validateMetricUnits`).
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-531-calc-misses-count-scale-and-ltv-period` reproduces missing-exception failure on revert and passes GREEN with fix.

## Delivery Record

- 外部行为: Rejects scaled count inputs (`万人`, `K users`, `thousand customers`) and non-monthly `calc.ltv.v1` `arpu` (`EUR/year`) with descriptive errors.
- 影响面: `packages/bizsim-pack/src/lib/calc.mjs`, `checks/test/suite-census.json`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: Silent 12x–10,000x unit mismatch in deterministic calculator (`computeMetric` / `checkScenario`).
- 选层理由: `tests/lib/method/calc.spec.mjs` calls `computeMetric` directly with full input unit metadata.
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/method/calc.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (19/19 pass), `pnpm verify:fast`.
- 证据坐标: `tests/lib/method/calc.spec.mjs`.
- 先红检查: Failed with `Missing expected exception` on scaled `headcount: '万人'`.
- 未执行的检查: full suite deferred to final batch settlement.

## Deviation Register

- none: fixed within existing `artifacts/scenarios` contract without spec delta.
