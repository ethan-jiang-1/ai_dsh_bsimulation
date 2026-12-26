# Proposal: cashflow-method-routing-and-parity

## Why

`multi-period-cashflow` v1 lacked `eligibleBasisForCalc` admission, `conditional_refs` parity, `assumptions_note`, honest `payback_kind` (returning `payback_period: 1` when no net outflow occurred), `CashflowLevers.arDaysDelta`, H0 dual-sandbox selection criteria in `start/SKILL.md`, and its `docs/architecture/simulation-method.md` chapter.

## 可观察断言

- 入口: `start/SKILL.md` H0 建案步骤、`bsim init --method multi-period-cashflow`、`bsim calc` 与 `bsim check --gate scenario`
- 看到: `multi-period-cashflow` 拒入 5 态脏数据并透出 `conditional_refs`、输出三态 `payback_kind`（全正现金流为 `positive_from_start` 且 `payback_period: null`）、钳位 `arDaysDelta`（仅作用于原 `ar_days > 0` 期次）、支持 `assumptions_note`；`start/SKILL.md` 正文与 `simulation-method.md` 明确双沙盘选型判据
- 反例: 依赖 `missing`/`conflicting`/`stale`/`excluded`/`blocked` 的 `basis_ref` 被放行；全正期次误显 `payback_period: 1`；`arDaysDelta` 越界抛错；`v13+` 缺失 `payback_kind` 或 `conditional_refs` 漏检

## What Changes

- Wire `eligibleBasisForCalc` and per-strategy/per-metric `conditional_refs` parity into `multi-period-cashflow` (`opening_cash_basis_ref`, `safety_buffer_basis_ref`, non-empty `basis_refs[]`), plus optional `assumptions_note`.
- Add `payback_kind: 'recovered' | 'positive_from_start' | 'unrecovered'` (`payback_period: null` unless `'recovered'`; required on `v13+`, optional compat on `v12`).
- Add optional `CashflowLevers.arDaysDelta` (applies only to periods with original `ar_days > 0`, clamped to `[0, 365]`).
- Add concise H0 dual-sandbox selection criteria + `--method multi-period-cashflow` in `presets/lead/skills/start/SKILL.md` steps 3 & 5 (zero `preset.patch.yml` edits) and §4.1 in `docs/architecture/simulation-method.md`.
- 明确不做：不改 `vendor/dsh/` 或 `preset.patch.yml`，不强迫 60 期逐格写 `B-*`，不改客户端 UI（归 Change 2/2）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/scenarios`: `multi-period-cashflow` adds `eligibleBasisForCalc`, `conditional_refs`, `payback_kind`, `arDaysDelta`, and `assumptions_note`
- `agent/orchestration`: `start` skill adds concise H0 dual-sandbox selection criteria and `--method multi-period-cashflow`

## Impact

- Owner files: `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `docs/architecture/simulation-method.md`, `snapshots/surface/assembled.json`
- Compatibility: `v12` keeps `payback_kind` and `computed.conditional_refs` optional (mismatches still fail); `v13+` enforces both
- Acceptance: `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/lib/method/simulation-methods.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm probe:eval -- --self-check`, `pnpm verify --strict-warnings`

## Decomposition

- source_issue: `2026-12-26-05-dual-sandbox-routing-and-studio-upgrade`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: splits algorithm/routing contract (`artifacts/scenarios`, `agent/orchestration`) from Studio projection/UI (`cockpit/projection`, `cockpit/decision-ui`) per `R-049`
- not_split_because: one coherent cashflow engine + H0 routing parity slice within `<= 2` capabilities
- landing_order: cashflow-method-routing-and-parity -> dual-sandbox-studio-upgrade

## Change Focus

- primary owner: `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts` + `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`
- seam: protocol
- bounded question: Does `multi-period-cashflow` enforce the same `eligibleBasisForCalc`, honest payback, clamped AR-days delta, and H0 routing parity as `what-if`?
- adjacent contracts: `artifacts/basis` (`eligibleBasisForCalc`), `cockpit/decision-ui` (Change 2/2 consumes `payback_kind` & `arDaysDelta`)
- evidence seam: `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`, `pnpm probe:eval -- --self-check`
- not in scope: `studio.ts`, `CashflowLab`, `WhatIfLab`, `specimens/cafe-payback/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts` + `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`
- discovery entry: `bsim init --method multi-period-cashflow`, `bsim calc`, `bsim check --gate scenario`
- earliest capture layer: in-process Vitest (`tests/lib/method/multi-period-cashflow.spec.ts`)
