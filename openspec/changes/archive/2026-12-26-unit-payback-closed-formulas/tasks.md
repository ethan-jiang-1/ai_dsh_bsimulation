# Tasks

## 1. Closed unit-payback formulas and guards

- [x] 1.1 Add RED tests in `tests/lib/method/calc.spec.ts` for the four unit-payback formulas, `150`/`151` and `271`/`272` boundaries, and R-033 unit/scale/period/domain refusals.
- [x] 1.2 Implement the four formulas, `unitPaybackMoneyError`, `unitPaybackUnitError`, `runwayUnitError`, relative-epsilon `ceilExact`, and `DAY_PERIOD_RE`/`MONTH_PERIOD_RE` in `packages/bizsim-pack/src/shared/what-if.ts` (zero `node:*` imports).
- [x] 1.3 Update `tests/contracts/owner-pair-parity.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`, `docs/architecture/simulation-method.md`, `docs/distribution/run-playbook.md`, and regenerate `docs/reference/extension-catalog.generated.md`.

## Delivery Record

- 外部行为: Added `calc.unit_contribution_after_fixed.v1` (`CNY/month`), `calc.static_payback_months.v1` (`months`), `calc.breakeven_daily_units.v1` (`units/day`), and `calc.target_payback_daily_units.v1` (`units/day`) to `SHARED_FORMULAS` with strict R-033 domain/unit/period guards, matching `44808 / 18.97 / 151 / 272` on the café baseline and failing closed on invalid inputs.
- 影响面: `packages/bizsim-pack/src/shared/what-if.ts`, `docs/architecture/simulation-method.md`, `docs/distribution/run-playbook.md`, `docs/reference/extension-catalog.generated.md`, `tests/lib/method/calc.spec.ts`, `tests/contracts/owner-pair-parity.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: formula arithmetic/rounding drift, silent unit/scale conversion (R-033), non-finite payback, complexity regression
- 选层理由: Pure isomorphic formula math and unit validation are captured at the lowest deterministic seam (`calc.spec.ts`, `owner-pair-parity.spec.ts`, `cockpit-charts-whatif.spec.ts`) plus `pnpm verify:closeout` on the isolated Change 2 tree.
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `pnpm catalog:gen`, `pnpm openspec:check`, and `pnpm verify:closeout --base HEAD` (`verify --strict-warnings`: 32/32 gates PASS; `test:spec`: 186/186 files / 1,876/1,876 cases PASS; `test:e2e`: 69/69 files / 664/664 cases PASS; `test:checks`: 119/119 files / 1,021/1,021 cases PASS).
- 证据坐标: `runtime/logs/change2-verify-closeout.log`, `runtime/reports/verify/2026-12-26T04-05-33-752Z.json`
- 先红检查: Earlier Turn captured `tests/lib/method/calc.spec.ts` failing 6/35 cases (`RC=1`, `${formulaRef} parameters must be an object` at line 394) before adding the four formulas to `SHARED_FORMULAS`.
- 未执行的检查: Change 3 (`native-readonly-specimen-case`: bundled specimen bundle, read-only routes, `WhatIfLab` UI, GUI sighting) and L4/T-023 human walkthrough.
- 删除项: No deleted behavior; additive 4-formula registry expansion with `runwayUnitError` extracted from `formulaUnitError` to stay within complexity budget.

## Deviation Register

- Split out from the original Change 2 (`native-readonly-specimen-case`) so each OpenSpec change stays within `MAX_DELTA_CAPABILITIES=2`, `MAX_DELTA_REQUIREMENTS=4`, and `MAX_DELTA_BLOCKS=6` while `platform/distribution` needs no delta (`specimens/**` falls under existing `shippedFiles` contract).
- Deferred `mergeDriverDomain`, `isStepGridAligned`, and bilingual `studio.metric.*` client keys to Change 3 (`native-readonly-specimen-case`), where both host/client consumers and `WhatIfLab` land together (eliminates `dup` clone debt on this Change 2 tree).
- Synced `docs/distribution/run-playbook.md` formula registry list after `tests/contracts/doc-contract.spec.ts` caught the stale 5-formula list.
- Replaced spawned `bsim()` call in `tests/lib/method/calc.spec.ts` with in-process `runWhatIfCalc(runDir, { write: true })` + `runGate(runDir, 'scenario')` to satisfy the `.spec.ts` lane grammar.
