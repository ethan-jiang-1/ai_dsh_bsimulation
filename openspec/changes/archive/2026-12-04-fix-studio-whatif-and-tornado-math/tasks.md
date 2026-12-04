# Tasks

## 1. Fix What-If domain bounds, step grid alignment, and tornado scaling

- [x] 1.1 Write 3 failing red tests in `tests/contracts/cockpit-charts-whatif.spec.mjs` (`BUG-439`, `BUG-469`, `BUG-455`)
- [x] 1.2 Implement `DRIVER_DOMAIN_RULES`, `mergeDomainConstraint`, integer step-aligned `driverBounds`, and `EFFECT_MULTIPLIERS`/`±` parsing in `what-if-calc.mjs` and `surfaces/charts.mjs`
- [x] 1.3 Rebuild `client.js`, run `cockpit-charts-whatif.spec.mjs`, `cockpit-studio.spec.mjs`, `pnpm test:client:whole`, `pnpm test:census`, and `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: Decision Studio `WhatIfLab` & `SensitivityTornado` (`cockpit-charts-whatif.spec.mjs`, `cockpit-studio.spec.mjs`, `dsh-whole-client.vitest.ts`)
- [x] 2.2 Falsifier: reverting `driverBounds` or `parseEffect` fails the 3 new regression tests red (`pnpm backlog:prove-red` RED -> GREEN on all 3 cards)

## Delivery Record

- 外部行为: What-If driver sliders respect `margin <= 1` and strict-positive denominator domains without dropping KPI cards, align `base` onto HTML5 `min + k * step`, and `SensitivityTornado` sorts/scales `k`/`M`/`B`/`万`/`亿` and `±` accurately.
- 影响面: `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `tests/contracts/cockpit-charts-whatif.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client calculator domain drift / HTML5 range step misalignment / chart magnitude parsing
- 选层理由: `cockpit-charts-whatif.spec.mjs` and `cockpit-studio.spec.mjs` validate exact mathematical invariants across full slider ranges and tornado bar widths deterministically.
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `cockpit-charts-whatif.spec.mjs` + `cockpit-studio.spec.mjs` (`14/14` pass), `pnpm test:client:whole` (`1/1` pass), `pnpm test:census`, `pnpm verify:fast` (`PASS`, 21 gates)
- 证据坐标: `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="WhatIf driverBounds respects margin|WhatIf driverBounds aligns min|parseEffect scales k/M/B" tests/contracts/cockpit-charts-whatif.spec.mjs` -> `3/3 fail`
- 未执行的检查: full `pnpm test`, `pnpm test:coverage`, `pnpm export-dist`, and `pnpm test:mutants --record-baseline` deferred to batch settlement

## Deviation Register

- none: scoped to What-If slider math and SensitivityTornado `parseEffect` (`BUG-439`, `BUG-469`, `BUG-455`)
