# Proposal: basis-single-source-v13

## Why

Currently `checkViewAgreement` in `gates/basis.ts` excludes `value`, `unit`, and `time_scope`, allowing `BASIS.md` and `basis.json` to drift by 10x and still pass `bsim check --gate basis`. In addition, `calc.ts` exposes `numericBasisValues` without filtering `status` or `use_mode`, so `conflicting`, `stale`, `excluded`, `missing`, and `blocked` rows can silently enter deterministic calculations, and no single-source CLI projects `basis/basis.json` into `basis/BASIS.md ## Basis Items`.

## 可观察断言

- 入口: `bsim basis <run> [--write] [--json]`, `bsim check --gate basis`, `bsim calc <run>`, `bizsim_calc`, and `bsim check --gate scenario`
- 看到: `bsim basis --write` replaces only `## Basis Items` under lock before freeze; v13+ rejects `value`/`unit`/`time_scope` drift, `conditional + base`, and non-`blocked` `missing`/`conflicting`/`stale`/`excluded`; `eligibleBasisForCalc` blocks all 5 ineligible states while allowing `conditional` in `scenario`/`sensitivity` and emitting `conditional_refs`; `RUN_SCHEMA_VERSION = 13` with v7–v12 exempt
- 反例: `BASIS.md` and `basis.json` differ 10x on `value` yet pass v13 `basis`; a `conflicting`/`stale`/`excluded`/`missing`/`blocked` row enters `bsim calc`; `conditional + base` passes v13 `basis`; `bsim basis --write` succeeds after freeze; or a v12 legacy case (including `specimens/cafe-payback`) regresses

## What Changes

- Bump `RUN_SCHEMA_VERSION` from `12` to `13` (`R-028`: v7–v12 read/gate rules remain compatible with zero auto-migration; `specimens/cafe-payback` stays at `v12`).
- Add `src/lib/basis-render.ts` + CLI `bsim basis <run> [--write] [--json]` projecting `basis/basis.json` into `basis/BASIS.md ## Basis Items` under `withGuardedCaseLock` before freeze (`phase === 'basis' && basis_digest === null`).
- Tighten v13+ `checkBasis`: require `value`/`unit`/`time_scope` columns, normalize and compare `value`/`unit`/`time_scope` across both views, forbid `status: conditional` with `use_mode: base`, and require `use_mode: blocked` for `missing`/`conflicting`/`stale`/`excluded`.
- Add `INELIGIBLE_BASIS_STATUSES` and `eligibleBasisForCalc` in `src/lib/calc.ts`; enforce in `what-if.ts`, `multi-period-cashflow.ts`, `commands/calc.ts`, `host/typed-tools.ts`, and `cockpit/studio.ts` (`numericBasis`), propagating sorted `conditional_refs` and verifying them in v13+ `checkWhatIfScenario`.
- Update `presets/lead/skills/basis/SKILL.md` body (zero frontmatter or `preset.patch.yml` edits) and `docs/architecture/simulation-method.md`, and re-record `snapshots/surface/assembled.json`.
- 明确不做：不自动迁移 v7–v12 历史案、不修改 `preset.patch.yml` 或 `vendor/dsh/`、不实现多情景 `overrides`（留给 2/3 `whatif-multi-scenario-calc`）或简报四向对账（留给 3/3 `brief-four-way-crosscheck`）、不改驾驶舱 UI 组件。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/basis`: Add pre-freeze locked `bsim basis --write` projection, v13+ `value`/`unit`/`time_scope` view agreement, status/`use_mode` compatibility rules, and 5-state calc admission emitting `conditional_refs`.
- `run/gates`: Advance the documented current `run_schema_version` from `v12` to `v13` while preserving `v7..v12` support.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/lib/basis-render.ts`, `packages/bizsim-pack/scripts/bsim/commands/basis.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/commands/calc.ts`, `packages/bizsim-pack/src/lib/gates/basis.ts`, `packages/bizsim-pack/src/lib/methods/types.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `docs/architecture/simulation-method.md`, `snapshots/surface/assembled.json`
- Compatibility: `RUN_SCHEMA_VERSION = 13`; v7–v12 runs (and `specimens/cafe-payback` at v12) are exempt from v13-only Basis agreement, contradiction, and `conditional_refs` gate rules.
- Acceptance: `tests/lib/gates/basis-v13.e2e.ts`, `tests/lib/method/basis-admission.e2e.ts`, migrated v13 schema tests, `pnpm build:pack`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, `pnpm probe:eval -- --self-check`, `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `2026-12-26-02-numeric-truth-spine-v13`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: Split along `R-049` capability and `protected` approval boundaries: (1) `basis-single-source-v13` (`protected`, v13 bump, `artifacts/basis` + `run/gates`), (2) `whatif-multi-scenario-calc` (`contract`, `artifacts/scenarios` + `artifacts/basis`), (3) `brief-four-way-crosscheck` (`protected`, `artifacts/decision-brief` + `run/gates`).
- not_split_because: Single-source `bsim basis --write`, v13 `checkBasis` tightening, and 5-state `eligibleBasisForCalc` admission form the atomic v13 Basis contract.
- landing_order: basis-single-source-v13 → whatif-multi-scenario-calc → brief-four-way-crosscheck

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/basis-render.ts`, `packages/bizsim-pack/src/lib/gates/basis.ts`, `packages/bizsim-pack/src/lib/calc.ts`
- seam: gate
- bounded question: How do we make `basis.json` the single authoritative structured input source on v13+ runs while blocking ineligible states from deterministic calculation and keeping v7–v12 runs intact?
- adjacent contracts: `shared/what-if.ts` (`parseStrictNumeric`), `lib/document.ts` (`parseDocument`, `findSection`, `tableOf`), `host/typed-tools.ts` (`bizsim_calc`), `cockpit/studio.ts` (`numericBasis`)
- evidence seam: `bsim basis`, `checkBasis`, `eligibleBasisForCalc`, `runWhatIfCalc`, `checkWhatIfScenario`, `runCashflowCalc`, `buildStudioDetail`
- not in scope: `what-if` scenario `overrides` (2/3), `DECISION.json` four-way cross-check (3/3), Cockpit UI components, `vendor/dsh/`, `preset.patch.yml`
- triggered policies: none

## Approval

- approver: human: bowhead
- date: 2026-12-26
- decision: approved
- conditions: Keep v7-v12 backward-compatible with zero auto-migration; enforce 5-state calc rejection; forbid conditional+base while allowing conditional in scenario/sensitivity with conditional_refs; guard bsim basis --write under lock before freeze; run independent subagent audit and defer Issue 02 --close to Checkpoint 2 review: user.
- rejected_impact: R-019, R-028, R-032, R-033

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/calc.ts` & `packages/bizsim-pack/src/lib/basis-render.ts`
- discovery entry: `bsim basis --write`, `bsim check --gate basis`, `bsim calc`
- earliest capture layer: `tests/lib/gates/basis-v13.e2e.ts` & `tests/lib/method/basis-admission.e2e.ts`
