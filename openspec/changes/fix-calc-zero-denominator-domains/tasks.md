# Tasks

## 1. Tighten denominator domain checks in calc.mjs

- [x] 1.1 Add failing regression test in `tests/lib/method/calc.spec.mjs` asserting zero denominators raise `parameter <name> must be > 0` while zero numerators compute `0`
- [x] 1.2 Update `DOMAIN_CHECKS` denominator conditions from `< 0` to `<= 0` in `packages/bizsim-pack/src/lib/calc.mjs`
- [x] 1.3 Run `tests/lib/method/calc.spec.mjs`, `pnpm test:census`, and `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: `computeMetric` / `bsim calc` (`11/11` pass in `tests/lib/method/calc.spec.mjs`)
- [x] 2.2 Falsifier: reverting `<= 0` to `< 0` makes `tests/lib/method/calc.spec.mjs` fail red (`did not produce a finite value` instead of `must be > 0`; `pnpm backlog:prove-red` RED -> GREEN)

## Delivery Record

- 外部行为: `computeMetric` throws `parameter customers|monthly_burn|headcount must be > 0` for zero denominators in `calc.cac.v1`, `calc.runway.v1`, and `calc.human_efficiency.v1` while allowing valid zero numerators (`spend`, `cash`, `revenue`, `calc.revenue.v1` `customers`).
- 影响面: `packages/bizsim-pack/src/lib/calc.mjs`, `tests/lib/method/calc.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / division-by-zero domain mismatch
- 选层理由: `tests/lib/method/calc.spec.mjs` exercises `computeMetric` and `DOMAIN_CHECKS` directly in-process with zero harness overhead.
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/method/calc.spec.mjs` (`11/11` pass); `pnpm test:census`; `pnpm verify:fast` (`PASS`, 21 gates)
- 证据坐标: `tests/lib/method/calc.spec.mjs`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="computeMetric rejects zero denominators with must be > 0 while allowing zero numerators" tests/lib/method/calc.spec.mjs` -> `AssertionError` (`Error: calc.cac.v1 did not produce a finite value`)
- 未执行的检查: full `pnpm test`, `pnpm test:coverage`, `pnpm export-dist`, and `pnpm test:mutants --record-baseline` deferred to batch settlement

## Deviation Register

- none: scoped to denominator domain bounds in `DOMAIN_CHECKS` (`BUG-467`)
