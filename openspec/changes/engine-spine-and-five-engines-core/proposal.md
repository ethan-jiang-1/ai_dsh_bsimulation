# Proposal: engine-spine-and-five-engines-core

## Why

BizSim currently ships only two simulation methods (`what-if` and `multi-period-cashflow`), yet two-method hardcoding leaks across core Node/CLI/projection pipelines (`navigation`, `scenario-render`, `brief-crosscheck`, `panel-render`, `iteration-diff`, `pack`, `artifact-schemas`, `gate-hints`, `cockpit/studio`, `workspace`), its shared unit checker confuses duration scalars (`days`) with per-period rates and lacks SMB count denominators (`click`, `return`, `buyer`, `份`), engines lack self-describing `ENGINE.md` manifests, cases cannot safely revise their tentative method between H0 and `basis_authorize`, and Chinese SMB operators lack deterministic kernels for ad-funnel return/repurchase, inventory working-capital tie-up, and pricing/channel-mix promo cannibalization.

## 可观察断言

- 入口: `bsim methods`, `bsim method set <run> --method <id>`, `bsim calc`, `bsim check --gate scenario`, `bsim rerun` / `bsim diff`, and `pnpm verify` (`pack` gate)
- 看到: All five simulation methods (`what-if`, `multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`) register isomorphically with generated `ENGINE.md` manifests and Node SOP guides, dispatch through an open-closed `NodeSimulationMethod` contract with zero two-method hardcoding, pass strict accounting conservation and reverse-breakeven gates, support auth-locked `bsim method set` prior to `basis_authorize approve`, and preserve `RUN_SCHEMA_VERSION = 14`.
- 反例: Tampering with any `ENGINE.md` without regenerating fails the `pack` gate; invoking `bsim method set` after a matching `basis_authorize approve` or with conflicting scenario artifacts fails closed; breaking conservation, MOQ multiples, lagged AR, or closed-form pricing breakeven fails `bsim check --gate scenario` and kills curated mutants.

## What Changes

- Close Node/CLI/protocol two-method leaks via `NodeSimulationMethod` v2, shared method helpers, and shared unit/rounding/payback primitives (separating duration scalars from per-period rates, extending count denominators, and enforcing ISO currency codes).
- Add self-describing `ENGINE.md` source specs for all five methods plus a deterministic manifest generator (`--check` wired into the `pack` gate and pack freshness inputs) emitting lightweight isomorphic metadata and Node-only SOP guides, exposed via `bsim methods [--json] [--describe <id>]`.
- Add auth-locked `bsim method set <run> --method <id> [--reason <text>]` permitting method switching solely at `intake|framed|basis` while `basis_digest === null`, `basis_authorize` is not yet approved for the current digest, and no conflicting scenario artifact exists, without consuming an `ask_receipt` or bumping `RUN_SCHEMA_VERSION` (`14`).
- Support cross-engine `bsim rerun` (`state.json` snapshot in `history/iter-<n>/`) and `bsim diff` (widened metric `source` string) and optional `methodId` routing in `deriveGateHints`; register deferred companion-engine trigger `T-038` in `openspec/triggers.md`.
- Implement three new deterministic SMB simulation engines across shared zero-Node math and Node calc/gate/studio/projection adapters with unit, conservation, reverse-breakeven, and mutation tests: `funnel-cohort` (`bizsim-funnel-cohort/1`), `inventory-working-capital` (`bizsim-inventory-wc/1`), and `pricing-channel-mix` (`bizsim-pricing-mix/1`).
- 明确不做：No edits to `vendor/dsh/`; no host `bizsim_methods` tool or Lead Skill edits (Issue 02); no HTTP routes, bundled specimens, `SlotFactory`, or UX v10 React labs (Issues 03–04); no Monte Carlo distributions (`T-003`), capacity-step-cost (#6), or deal-waterfall (#7); no `RUN_SCHEMA_VERSION` bump.

## Capabilities

### New Capabilities

- none: all observable behaviors belong to existing `artifacts/scenarios` and `run/protocol` capabilities.

### Modified Capabilities

- `artifacts/scenarios`: Extend isomorphic method registration with `ENGINE.md` manifest generation, `bsim methods`, open-closed pipeline dispatch, and `mode: reverse_breakeven`; add deterministic `funnel-cohort`, `inventory-working-capital`, and `pricing-channel-mix` engines and conservation gates.
- `run/protocol`: Add auth-locked pre-authorization `bsim method set` state transition at `intake|framed|basis` preserving `RUN_SCHEMA_VERSION = 14`.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/methods/`, `packages/bizsim-pack/src/lib/methods/`, `packages/bizsim-pack/src/lib/navigation.ts`, `packages/bizsim-pack/src/lib/scenario-render.ts`, `packages/bizsim-pack/src/lib/brief-crosscheck.ts`, `packages/bizsim-pack/src/lib/panel-render.ts`, `packages/bizsim-pack/src/lib/iteration-diff.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/gate-hints.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/shared/artifact-schemas.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/scripts/bsim/`, `tools/build/`, `checks/gates/pack.ts`, `checks/gates/workspace.ts`, `checks/mutants/run.ts`, `openspec/triggers.md`
- Compatibility: Preserves `RUN_SCHEMA_VERSION = 14`, read-only `v11` compatibility (`R-028`), existing `what-if` and `multi-period-cashflow` artifacts, and pinned `state.ts` exports (`tests/contracts/module-surface.spec.ts`).
- Acceptance: `AC1..AC6` of `2026-12-29-01-engine-spine-and-five-engines-core`, `pnpm test:mutants`, and `pnpm verify:closeout` all PASS.

## Decomposition

- source_issue: `2026-12-29-01-engine-spine-and-five-engines-core`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: All backend engine-spine, manifest generation, auth-locked `bsim method set`, and three new SMB deterministic kernels sit cleanly within two capabilities (`artifacts/scenarios` and `run/protocol`) and 4 requirement blocks (`<= 4` ceiling), achieving 1:1 parity with Issue 01 while avoiding redundant `verify:closeout` cycles.
- not_split_because: The five deterministic methods share one registry, manifest generator, and open-closed Node pipeline contract; separating spine and new engines would duplicate `artifacts/scenarios` deltas without reducing technical risk.
- landing_order: 1/4 in the 4-issue simulation-engine roadmap (unblocks `2026-12-29-02-lead-discovery-and-pocket-elicitation`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/methods/registry.ts`
- seam: protocol
- bounded question: How do we make BizSim's deterministic simulation-method pipeline genuinely open-closed across five SMB engines with self-describing manifests and tamper-proof pre-authorization method switching?
- adjacent contracts: `run/lifecycle` (`bsim rerun` / `bsim diff` stays contract-conforming by snapshotting `state.json` and widening metric `source`), `artifacts/basis` (`solved_for_basis_ref` validates `missing` read-only without changing Basis gate rules).
- evidence seam: `tests/lib/method/simulation-methods.spec.ts`, new dedicated unit/gate/CLI suites for `primitives`, `method-set`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`, and `checks/mutants/run.ts`.
- not in scope: Host `bizsim_methods` tool, Lead skill catalog edits, Cockpit HTTP routes/specimens, React labs, `vendor/dsh/`.
- triggered policies: `CHARTER.md` §2 (single state writer), §11 (test lanes), `openspec/policies/zero-approval-runtime.md`.

## Approval

- approver: human: user
- date: 2026-12-30
- decision: approved
- conditions: Permit `bsim method set` strictly in `intake|framed|basis` when `basis_digest === null`, `checkAuthorize(runDir).ok === false`, and no conflicting scenario artifacts exist; keep `RUN_SCHEMA_VERSION = 14`; zero edits to `vendor/dsh/`; enforce `R-019` and `R-023`.
- rejected_impact: R-001, R-002, R-003, R-011, R-019, R-023, R-032, R-033, R-060

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/shared/methods/` and `packages/bizsim-pack/src/lib/methods/`
- discovery entry: `bsim methods` and `packages/bizsim-pack/src/shared/methods/registry.ts`
- earliest capture layer: `tests/lib/method/` unit/gate suites + `checks/gates/pack.ts` + `checks/mutants/run.ts`
