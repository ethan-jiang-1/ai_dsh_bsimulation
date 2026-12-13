# Proposal: multi-period-cashflow-contract-hardening

## Why

Seven interconnected contract bugs weaken `multi-period-cashflow` integrity, fail-closed gates, Lead workflow routing, and Cockpit `CashflowLab` fidelity across `scenarios/`, `basis/`, `brief/`, `state.json`, Lead skills/compass carriers, and client UI:

1. **BUG-724**: `checkCashflowScenario` only checks 5 of 11 `computed.series` fields (letting `t`, `revenue`, `cogs`, `fixed_opex`, `variable_spend`, `capex` tampering and fractional `cash_trough_period` pass `PASS scenario`) while `parseTimeseriesDocument` silently strips non-numeric/non-string header anchors, `label`, and `basis_refs`.
2. **BUG-725**: `parseUnitSpec` collapses `百万元`/`十万元` into `wan`, loses currency on compact `kCNY`/`kUSD`, misses `monthly`/`quarterly`/`quarter`/`yearly`/`annually`/`weekly`/`季度` periods (`R-033` bypass), and fails to enforce stock currency + non-period rate on `multi-period-cashflow` cash anchors (`opening_cash_basis_ref` / `safety_buffer_basis_ref`).
3. **BUG-727**: `validateBrief` accepts fabricated unregistered `crux[].formula_ref` strings (`"cf.hallucinated.v99"`) and rejects `verified` cruxes carrying a registered `formula_ref` with `refs: []` under `decision_review`.
4. **BUG-728**: `buildCashflowStudioModel` slices `.slice(0, STUDIO_STRATEGY_CAP)` unconditionally, dropping `'base'` when >8 strategies exist and crashing `CashflowLab`.
5. **BUG-729**: `validateState` accepts `run_schema_version >= 12` missing `simulation`, silently downgrading `multi-period-cashflow` runs to `what-if` and misdiagnosing failures in `checkStructure` / `checkScenario`.
6. **BUG-730**: `CURRENT.md`, `bsim status`, `nextAction`, `simulate/SKILL.md`, `basis/SKILL.md`, and `reference/{PHASES,OWNERS,EVIDENCE,method-library}.md` hardcode `scenarios/model.json` and omit `multi-period-cashflow` routing.
7. **BUG-731**: `CashflowLab` renders untranslated `P1`/`P<N>` SVG X-axis tokens, English `min_cash=`/`funding_need=`/`payback=` leaks in `zh` drafts, 7-digit Y-axis SVG labels overflowing `PAD_LEFT`, narrow half-grid column squishing (`tableScrollW > tableWrapClientW`), and hides explicit `safety_buffer` when `safety_buffer_basis_ref` is omitted.

## 可观察断言

- 入口: CLI (`bsim init --method multi-period-cashflow`, `bsim status`, `bsim check --gate scenario|structure|brief`), `CURRENT.md`, Lead `simulate`/`basis` skills & `reference/*`, and Cockpit `Decision Studio` (`CashflowLab`).
- 看到: Tampered `timeseries.json` series/types, `百万元`/`kCNY`/`CNY quarterly` mismatches, unregistered `formula_ref`s, and `v12` state missing `simulation` all fail closed; `decision_review` honors registered `verified` `formula_ref`s; >8-strategy projections always retain `base`; `CURRENT.md`/`bsim status`/Lead carriers route `multi-period-cashflow` to `scenarios/timeseries.json`; and `CashflowLab` renders localized axes, clean `zh` drafts, non-overlapping SVG gutters, and explicit `safety_buffer` across 390px/1280px viewports.
- 反例: Reverting any of the 7 guards/projections/carrier updates drives its dedicated regression in `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`, or `tests/contracts/cockpit-studio.spec.ts` red.

## What Changes

- Harden `parseTimeseriesDocument`, `verifyStoredStrategy`, and `buildCashflowStudioModel` in `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts` (strict scalar/array typing, full 11-column + integer `t`/`cash_trough_period` verification, and `base`-preserving 8-strategy projection slice).
- Fix compound Chinese scale, compact prefix currency, and adjective/unslashed period parsing in `packages/bizsim-pack/src/shared/what-if.ts`, and enforce cash stock anchor currency/non-period invariants in `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`.
- Add `isRegisteredFormulaId` in `packages/bizsim-pack/src/shared/methods/registry.ts` and enforce it in `packages/bizsim-pack/src/lib/brief-core.ts` alongside consistent `decision_review` `verified + formula_ref` handling (updating `artifacts/decision-brief` spec).
- Enforce `simulation` presence for `run_schema_version >= 12` in `packages/bizsim-pack/src/lib/state.ts` (preserving read-only `v7..v11` compatibility) and short-circuit `checkScenario` in `packages/bizsim-pack/src/lib/gates/scenario.ts` when `state.json` fails.
- Expose `simulation` in `bsim status` (`scripts/bsim/args.ts`), `CURRENT.md` (`navigation.ts`, `state.ts`, `gates/structure.ts`), update Lead `simulate`/`basis` skills and `reference/{PHASES,OWNERS,EVIDENCE,method-library}.md` (`R-015` budget-safe), and sync `snapshots/session/lead-bsim-init/workspace.expected/`.
- Fix `CashflowLab` SVG localization/layout, `zh` draft template, full-width grid placement, and explicit `safety_buffer` badge across `cashflow-lab.tsx`, `dictionaries-{zh,en}-intake.ts`, `studio.css`, and add Chrome 390/1280 verification to `probes/e2e/dom-replay.ts`.
- 明确不做: Zero automatic currency/scale/period conversion (`R-033`); zero edits to `src/lib/state.ts` exported symbols (`module-surface.spec.ts`); zero live Chrome invocations inside `pnpm test` (`R-046`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/decision-brief`: Allow `verified` cruxes citing registered closed `formula_ref`s in `decision_review` and require `crux[].formula_ref` to resolve in the shared closed formula registry.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/what-if.ts`, `packages/bizsim-pack/src/shared/methods/{multi-period-cashflow,registry}.ts`, `packages/bizsim-pack/src/lib/{state,brief-core,navigation}.ts`, `packages/bizsim-pack/src/lib/gates/{scenario,structure}.ts`, `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/scripts/bsim/args.ts`, `packages/bizsim-pack/presets/lead/skills/{simulate,basis}/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/{PHASES,OWNERS,EVIDENCE,method-library}.md`, `packages/bizsim-pack/src/client/{decision/cashflow-lab.tsx,contract/dictionaries-zh-intake.ts,contract/dictionaries-en-intake.ts,contract/studio.css}`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/`, `snapshots/surface/assembled.json`, `probes/e2e/dom-replay.ts`, `tests/lib/gates/brief.e2e.ts`.
- Compatibility: Legacy `v7..v11` runs remain readable read-only as `what-if` v1 (`R-028`), existing `what-if` routing and `zh`/`en` dictionary parity remain intact.
- Acceptance: Seven permanent regressions across `multi-period-cashflow.spec.ts`, `carrier-consistency.spec.ts`, `cockpit-studio.spec.ts`, `snapshot-scenarios.e2e.ts`, headless Chrome `probes/e2e/dom-replay.ts` (full `zh` matrix) + `probes/e2e/dom-replay.ts --only cashflowLab --locale en`, and `pnpm backlog:prove-red` x7.

## Decomposition

- source_issue: `BUG-724-cashflow-scenario-gate-fails-open-on-tampered-series-and-types`
- change_count: 1
- this_change: `multi-period-cashflow-contract-hardening`
- carried_issues: `BUG-725-unit-parser-scale-currency-period-r033-bypass`, `BUG-727-brief-crux-formula-ref-unvalidated-and-decision-review-contradiction`, `BUG-728-cashflow-studio-slice-drops-base-and-crashes-lab`, `BUG-729-state-v12-missing-simulation-fails-open-to-what-if`, `BUG-730-lead-carriers-omit-multi-period-cashflow-routing`, `BUG-731-cashflow-lab-bilingual-leaks-svg-overlap-and-hidden-safety-buffer`
- why_this_many: Single coherent hardening cluster completing the `multi-period-cashflow` contract across computation, unit checks, brief/state gates, Lead carriers, and `CashflowLab` UI.
- not_split_because: All seven bugs fix defects on the same newly landed `multi-period-cashflow` v12 surface and share integrated carrier/snapshot/cockpit/method verification (`snapshot-scenarios.e2e.ts` and `multi-period-cashflow.spec.ts`).
- landing_order: 2/2

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`
- seam: gate
- bounded question: How should `multi-period-cashflow` fail closed across timeseries tampering, unit/currency/period drift, brief formula refs, missing v12 simulation declarations, Lead carrier routing, and bilingual `CashflowLab` rendering?
- adjacent contracts: `shared/what-if.ts`, `shared/methods/{multi-period-cashflow,registry}.ts`, `lib/{state,brief-core,navigation}.ts`, `lib/gates/{scenario,structure}.ts`, `scripts/bsim/args.ts`, `presets/lead/skills/`, `scaffold/templates/run/reference/`, `src/client/`
- evidence seam: Vitest method/contract/snapshot specs plus headless Chrome `probes/e2e/dom-replay.ts`
- not in scope: Host typed tool session binding and calc lock guards (landed in Change 1: `host-typed-tools-and-calc-hardening`)
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`
- discovery entry: `packages/bizsim-pack/src/lib/methods/registry.ts`
- earliest capture layer: `tests/lib/method/multi-period-cashflow.spec.ts`
