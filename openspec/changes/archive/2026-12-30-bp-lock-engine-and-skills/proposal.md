# Proposal: bp-lock-engine-and-skills

## Why

BizSim drifted toward multiple rigid vertical daily-operations calculators instead of helping users explore forward-looking, high-uncertainty Business Plans with transparent causality. Three coupled gaps must close together before upgrading the cockpit specimens and removing abandoned engines:

1. No repository-level constitution policy locks BizSim's exploratory BP north star, two-face plain-language UX boundary, and single-core `what-if` engine admission bar, while `R-032` still limits calculation to single-line fixed formulas.
2. `packages/bizsim-pack/src/shared/what-if.ts` holds only 9 hardcoded steady-state formulas and cannot express general dynamic causal stock-flow BP models, tornado rankings, unknown-assumption Goal-Seek, or fixed-seed uncertainty intervals.
3. On-demand engine SOP and worker skills (`critic`, `validator`, Lead `sim-engines`/`simulate`) still steer models toward multiple vertical templates instead of one unified causal model, single-pass adversarial pre-mortem on projected Chinese formulas, and decoupled blind rubric verification.

## 可观察断言

- 入口: `bsim calc --project`, `bsim check --gate scenario`, `bsim methods --describe what-if`, `pnpm openspec:check`, and `pnpm verify:fast`.
- 看到: `openspec/policies/exploratory-bp-simulation.md` is indexed by `CHARTER.md` §18; Active `R-032` clarifies governed causal DAGs and Active `R-064` bars peer vertical/fixed-template engines; `T-003` resolves into `what-if` v2 with `T-039`/`T-040` registered; `bizsim-causal-what-if/2` evaluates single-period and `1..60` period exploratory BPs across 4 built-in lenses (`calc.causal_{eval,tornado,goalseek,mc}.v2`), projects readable Chinese formulas, runs blueprint omission checks, and keeps legacy `what-if/1` and `v7..v14` runs compatible; `what-if/ENGINE.md` and roomy skills steer WWHTBT elicitation, pre-mortem omission audits, and blind rubric checks without touching `preset.patch.yml` or `basis/SKILL.md`.
- 反例: Any within-period cycle, mixed currency, `万元`/scaled unit (`R-033`), rate+stock add, `status: missing` input in forward calc, `vital_lever > 12`, `nodes > 60`, tampered computed output, `method_version: 1` carrying a v2 doc, unregistered `DECISION.json` `formula_ref`, `R-064` citing `_backlog/`, or byte-budget/guardrail regression fails closed.

## What Changes

- Land the three-piece anti-drift constitution lock: `openspec/policies/exploratory-bp-simulation.md`, `CHARTER.md` §18 (line budget `135 -> 142` in `tests/contracts/doc-contract.spec.ts`), clarified Active `R-032` + new Active `R-064` in `openspec/rejected/artifacts.md`, and updated `T-003` + new `T-039`/`T-040` in `openspec/triggers.md`.
- Implement the zero-dependency isomorphic unified causal engine (`packages/bizsim-pack/src/shared/methods/what-if-causal.ts`) and Node adapter (`packages/bizsim-pack/src/lib/methods/what-if-causal-node.ts`) dispatched from `what-if.ts` (`WHAT_IF_METHOD_VERSION = 2`, keeping `RUN_SCHEMA_VERSION = 14`, `DEFAULT_SIMULATION_METHOD_VERSION = 1`, and `SHARED_FORMULAS` v1 untouched).
- Register 4 closed causal lens IDs (`calc.causal_eval.v2`, `calc.causal_tornado.v2`, `calc.causal_goalseek.v2`, `calc.causal_mc.v2`) in `WHAT_IF_SHARED_METHOD.formulaIds` and `src/methods-specs/what-if/ENGINE.md` so `isRegisteredFormulaId()` and `brief-crosscheck.ts` stay strictly closed.
- Add 10 adversarial fault-injection tests and 3 cross-industry BP proofs in `tests/lib/method/what-if-causal.spec.ts` plus 6 curated mutants (`M94..M99`).
- Upgrade on-demand `src/methods-specs/what-if/ENGINE.md` and append non-pruning routing in roomy skills (`sim-engines`, `simulate`, `red-team`, `pev-validate`), then run `manifests:gen`, `catalog:gen`, `build:pack`, and `surface:record`.
- 明确不做：No edits to `vendor/dsh/`, the 5 `preset.patch.yml` files, `basis/SKILL.md`, `src/shared/what-if.ts`, `cockpit/`, `client/`, or bundled specimens; no deletion of the 4 legacy engines yet (deferred to Change 3 `retire-legacy-engines-and-guide-extension`); no pruning of existing skill guardrails (`R-062`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/scenarios`: Add unified causal `what-if` v2 engine (`bizsim-causal-what-if/2`, 4 node kinds, 14 pure ops, strict dims, 4 built-in lenses, 4 closed lens formula IDs, Chinese formula projection, blueprint omission audit) and advance `what-if` registration to `version: 2` while keeping `DEFAULT_SIMULATION_METHOD_VERSION = 1` and `RUN_SCHEMA_VERSION = 14`.
- `agent/orchestration`: Align on-demand `what-if/ENGINE.md` (`version: 2`, 13 `key_formulas`, WWHTBT + 4 blueprints) and roomy role skills (`sim-engines`, `simulate`, `red-team`, `pev-validate`) for causal DAG modeling, single-pass adversarial pre-mortem on projected Chinese formulas, and decoupled blind rubric validation without violating `R-015` or `R-062`.

## Impact

- Owner files: `openspec/policies/exploratory-bp-simulation.md`, `CHARTER.md`, `openspec/rejected/artifacts.md`, `openspec/triggers.md`, `packages/bizsim-pack/src/shared/methods/{what-if-causal.ts,what-if.ts,manifests.generated.ts}`, `packages/bizsim-pack/src/lib/methods/{what-if-causal-node.ts,what-if.ts,guides.generated.ts}`, `packages/bizsim-pack/src/methods-specs/what-if/ENGINE.md`, `packages/bizsim-pack/presets/{lead/skills/sim-engines,lead/skills/simulate,critic/skills/red-team,validator/skills/pev-validate}/SKILL.md`, `snapshots/surface/assembled.json`, `docs/reference/extension-catalog.generated.md`, `checks/mutants/run.ts`, `tests/lib/method/{what-if-causal,simulation-methods}.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/contracts/{doc-contract,dsh-plugin-lifecycle}.spec.ts`.
- Compatibility: Legacy `v7..v11` omitted runs still resolve to `what-if` `v1` (`DEFAULT_SIMULATION_METHOD_VERSION = 1`); `v12..v14` cases with `method_version: 1` and v1 `derived[]` models keep working read-only and deterministically; `method_version: 1` carrying a `bizsim-causal-what-if/2` payload fails closed.
- Acceptance: `what-if-causal.spec.ts` (3 BPs + 10 fault injections + Node/CLI seam proofs), `M1..M99` mutants killed, `openspec:check`, `verify:closeout`, `pnpm test`, and `pnpm test:client:whole` green.

## Decomposition

- source_issue: `2026-12-30-01-bp-lock-engine-and-skills`
- change_count: 1
- this_change: bp-lock-engine-and-skills
- carried_issues: none
- why_this_many: Hits the `MAX_DELTA_CAPABILITIES = 2` cap (`artifacts/scenarios` + `agent/orchestration`) while atomically pairing the constitution lock, the unified engine, and the skills that invoke it so no intermediate mismatch exists.
- not_split_because: `R-032` clarification unlocks the engine and the engine requires aligned `ENGINE.md`/skills and closed formula IDs to be usable and testable in one coherent landing.
- landing_order: 1/3 (`class: protected`; unlocks Change 2 `exploratory-bp-specimens-and-whatif-lab` and Change 3 `retire-legacy-engines-and-guide-extension`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/shared/methods/what-if-causal.ts` + `openspec/policies/exploratory-bp-simulation.md`
- seam: protocol
- bounded question: How do we lock BizSim's exploratory BP single-core `what-if` constitution and ship a zero-dependency dimension-checked causal DAG engine with 4 closed analytical lenses and aligned non-pruning agent skills without breaking `v7..v14`, `R-015`, `R-033`, or `R-062`?
- adjacent contracts: `run/gates` (`brief-core.ts` `isRegisteredFormulaId()`, `brief-crosscheck.ts`), `cockpit/projection` (Change 2 consumes `model.extra.causal`), `cockpit/workspace-ui` (Change 3 retires the 4 legacy engines and extends GuidePage).
- evidence seam: `tests/lib/method/what-if-causal.spec.ts`, `tests/lib/method/simulation-methods.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/preset-instruction-truth.spec.ts`, `tests/contracts/extension-catalog.spec.ts`, `pnpm test:mutants`, `pnpm verify:closeout`.
- not in scope: Cockpit UI, Studio projections, specimens, deleting the 4 legacy engines, editing `preset.patch.yml` or `basis/SKILL.md`, or touching `vendor/dsh/`.
- triggered policies: `openspec/policies/exploratory-bp-simulation.md`, `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- approver: human: user
- date: 2026-12-30
- decision: approved
- conditions: Keep `R-032` Active (clarify boundary without weakening anti-mental-math or Basis isolation); add Active `R-064` (single core `what-if` engine, retiring `multi-period-cashflow` and 3 SMB engines in Change 3); do not edit `preset.patch.yml` or `basis/SKILL.md` (`R-062`).
- rejected_impact: R-032, R-064

## Routing

- class: protected
- single home: `openspec/specs/artifacts/scenarios` + `openspec/specs/agent/orchestration`
- discovery entry: `bsim calc --project`, `bsim check --gate scenario`, `bsim methods --describe what-if`, `CHARTER.md` §18
- earliest capture layer: `tests/lib/method/what-if-causal.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `checks/gates/rejected.ts`, `pnpm test:mutants`
