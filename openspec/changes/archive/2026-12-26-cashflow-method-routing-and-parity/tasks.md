# Tasks

## 1. Cashflow Parity & H0 Dual-Sandbox Routing

- [x] 1.1 Write RED tests in `tests/lib/method/multi-period-cashflow.spec.ts` covering `payback_kind`, `arDaysDelta` clamping, `eligibleBasisForCalc` + `conditional_refs` parity, and `assumptions_note` (3/13 RED confirmed in `wt-05a`).
- [x] 1.2 Implement in `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, and `docs/architecture/simulation-method.md` (§4.1); cherry-picked `8b3f9d03` as `68bf1b73` and re-recorded `snapshots/surface/assembled.json` as `554ae321`.
- [x] 1.3 Verify `pnpm test:spec`, `pnpm test:e2e`, `pnpm probe:eval -- --self-check`, and `pnpm verify --strict-warnings` on `master`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim init --method multi-period-cashflow`, `bsim calc`, `bsim check --gate scenario`, and `start/SKILL.md` steps 3 & 5.
- [x] 2.2 Falsifier: ineligible `basis_ref` rejects calculation; no-outflow trajectory emits `positive_from_start` + `payback_period: null` (never `1`); invalid base `ar_days` fails `assertUnitDays` while extreme `arDaysDelta` clamps to `[0, 365]`.

## Delivery Record

- 外部行为: `multi-period-cashflow` now rejects 5 ineligible Basis statuses via `eligibleBasisForCalc`, emits per-strategy/metric `conditional_refs`, supports optional `assumptions_note`, outputs honest `payback_kind` (`recovered | positive_from_start | unrecovered`; `payback_period: null` unless `recovered`), and clamps optional `CashflowLevers.arDaysDelta` (`[0, 365]`, only on `ar_days > 0` periods). `start/SKILL.md` adds H0 dual-sandbox selection criteria and `docs/architecture/simulation-method.md` adds §4.1.
- 影响面: `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `docs/architecture/simulation-method.md`, `snapshots/surface/assembled.json`, `tests/lib/method/multi-period-cashflow.spec.ts`
- 验收面: L0, L3
- 证据等级: deterministic test
- 失败类: ineligible Basis admission / misleading payback_period=1 / AR-days domain throw / missing H0 routing
- 选层理由: in-process Vitest (`multi-period-cashflow.spec.ts`, `simulation-methods.spec.ts`, `carrier-consistency.spec.ts`) plus `test:spec`/`test:e2e`/`probe:eval -- --self-check` exercise shared engine, gate parity, and skill surface directly
- 台阶: 2
- 实际跑了什么: `BSIM_TEST_WORKERS=5 pnpm test:spec` (188/189 PASS, 1912/1913; `host-typed-tools.spec.ts` transient `ABORTED_BEFORE_DISPATCH` under contention -> standalone rerun 14/14 PASS); `BSIM_TEST_WORKERS=5 pnpm test:e2e` (PASS, 168s); `pnpm probe:eval -- --self-check` (PASS, 59s); `pnpm verify --strict-warnings` (32/32 PASS)
- 证据坐标: `runtime/logs/i05c1-spec.log`, `runtime/logs/i05c1-e2e.log`, `runtime/logs/i05c1-eval.log`, `runtime/logs/i05c1-verify.log`, `snapshots/surface/assembled.json`
- 先红检查: confirmed 3/13 RED in `wt-05a` (`tests/lib/method/multi-period-cashflow.spec.ts`: missing `payback_kind`, ignored `arDaysDelta`, missing per-output `conditional_refs`); cherry-picked `68bf1b73` (`8b3f9d03`) + `554ae321`
- 未执行的检查: `pnpm test:checks`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:mutants` (UI/specimen/whole-client run in Change 2/2 `dual-sandbox-studio-upgrade`), live LLM turns
- 删除项: 移除 `multi-period-cashflow` 在全周期无净流出时误报 `payback_period: 1` 及伪 `cf.payback_period.v1` 输出的行为，替换为诚实三态 `payback_kind` 与 `payback_period: null`。

## Deviation Register

- none: scoped directly to Change 1/2 of Issue `05`.
