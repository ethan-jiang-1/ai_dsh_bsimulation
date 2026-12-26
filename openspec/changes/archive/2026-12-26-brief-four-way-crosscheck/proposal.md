# Proposal: brief-four-way-crosscheck

## Why

`checkBrief` currently validates `assessment/DECISION.json` fields, enums, and rendered digest consistency, without reconciling it against the four underlying case ledgers (`basis/basis.json`, `scenarios/model.json`/`timeseries.json`, `panel/verdicts/*.json`, and latest `VALIDATE.md`/`DISPOSITION.md`). Critical missing assumptions, opposing panelists, deferred `CRITICAL`/`MAJOR` findings, or uncomputed numbers can silently slip past the `brief` gate.

## 可观察断言

- 入口: `bsim check <run> --gate brief`, `bsim brief <run> --sync-facts [--write]`, `assessment/DECISION.template.json`, and `synthesize` skill
- 看到: On `v13+` runs, `checkBrief` emits structured `briefCrossCheck` across all four ledgers (respecting `effect_kind` delta vs level) and `bsim brief --sync-facts` deterministically syncs objective facts while preserving human judgments
- 反例: Unknown `B-*` ref, omitted `decision_critical` `missing`/`conflicting` Basis gap, uncomputed `formula_ref`, mismatched `change[].current`/`effect` or scenario `delta`, omitted `oppose`/`strong_oppose` lens, contradicted PEV verdict, or deferred `CRITICAL`/`MAJOR` finding weakened to `satisfied` fails `bsim check --gate brief` on `v13+` while `v9–v12` remains exempt

## What Changes

- Add optional v13 machine-link fields to `DECISION.json` validation (`brief-core.ts`) and template (`DECISION.template.json`): `gaps[].basis_ref`, `change[].metric_id`, `change[].scenario_id`, `change[].strategy_id`, `change[].formula_ref`.
- Add single-source `packages/bizsim-pack/src/lib/brief-crosscheck.ts` (re-exported from `brief.ts`) implementing `crossCheckBrief` (4 dimensions, `v13+` enforced, `v9–v12` exempt) and `syncBriefFacts` (atomic under lock, refusing `v < 9`, `closed`, symlinks).
- Wire `crossCheck` into `GateCheckResult` (`gates/read-state.ts`) and `checkBrief` (`gates/brief.ts`), add `--sync-facts` flag to `scripts/bsim/commands/brief.ts`, update `presets/lead/skills/synthesize/SKILL.md` (`<= 4,096 B`), and align `tests/helpers/brief.ts#sampleBrief` with on-disk ledgers.
- 明确不做：No Cockpit UI trust-proof strip yet (Issue `06`), no `human-ask-receipts-v14` (Issue `03`), no auto-migration of `v9–v12` cases (`R-028`), and no changes to `deliverables/FINAL.md` structure (`R-018`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/decision-brief`: Add optional v13 machine-link fields (`gaps[].basis_ref`, `change[].metric_id|scenario_id|strategy_id|formula_ref`) and `bsim brief --sync-facts` objective-fact synchronization while keeping `DECISION.json` the sole brief source.
- `run/gates`: Enforce four-way `briefCrossCheck` (Basis, Scenarios by `effect_kind`, Panel dissent, and PEV verdicts/deferred findings) in `bsim check --gate brief` on `v13+` runs while keeping `v9–v12` exempt.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-crosscheck.ts`, `packages/bizsim-pack/src/lib/brief.ts`, `packages/bizsim-pack/src/lib/gates/read-state.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/scripts/bsim/commands/brief.ts`, `packages/bizsim-pack/scaffold/templates/run/assessment/DECISION.template.json`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/src/README.md`, `docs/reference/extension-catalog.generated.md`, `snapshots/surface/assembled.json`, `tests/helpers/brief.ts`, `tests/lib/gates/brief-v13-crosscheck.e2e.ts`
- Compatibility: `v9–v12` runs stay exempt from `briefCrossCheck` (`applied: false`); `v13+` enforces all 4 dimensions (`quick_review` exempts Panel and PEV dimensions).
- Acceptance: `L0`/`L1` deterministic CLI/gate tests + full Issue `02` boundary suites (`test:spec`, `test:e2e`, `test:checks`, `probe:eval -- --self-check`, `verify --strict-warnings`) + independent read-only audit (`VERDICT: APPROVED`).

## Decomposition

- source_issue: `2026-12-26-02-numeric-truth-spine-v13`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: Isolates the `protected` `DECISION.json` cross-check and provenance-sync change as the final link in the v13 numeric truth spine (`basis.json` -> `model.json` -> `DECISION.json`).
- not_split_because: Optional link fields, 4-way gate cross-check, `--sync-facts` helper, template, and `synthesize` skill form one cohesive brief-reconciliation contract.
- landing_order: `basis-single-source-v13` (archived) -> `whatif-multi-scenario-calc` (archived) -> `brief-four-way-crosscheck`

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/brief-crosscheck.ts` and `packages/bizsim-pack/src/lib/gates/brief.ts`
- seam: gate
- bounded question: How does `checkBrief` prove `DECISION.json` faithfully reflects all four underlying ledgers on `v13+` runs without penalizing `v9–v12` cases or replacing human judgments?
- adjacent contracts: `brief-core.ts`, `methods/what-if.ts`, `methods/multi-period-cashflow.ts`, `gates/pev.ts`, `DECISION.template.json`, `synthesize/SKILL.md`
- evidence seam: `tests/lib/gates/brief-v13-crosscheck.e2e.ts`
- not in scope: Cockpit trust-proof UI, v14 ask receipts, `tamper-audit.ts`
- triggered policies: none

## Approval

- approver: human: bowhead
- date: 2026-12-26
- decision: approved
- conditions: Batch-approved by project owner on 2026-12-26 ("批了, 继续") for Issue 02 protected changes; Issue 02 closeout waits for consolidated Checkpoint 2 `review: user`.
- rejected_impact: R-028, R-034, R-035

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/brief-crosscheck.ts`
- discovery entry: `bsim check <run> --gate brief` / `bsim brief <run> --sync-facts`
- earliest capture layer: `tests/lib/gates/brief-v13-crosscheck.e2e.ts`
