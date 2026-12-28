# Proposal: historical-gate-version-gating-and-adoption-guard

## Why

Several gate tightenings were introduced without `run_schema_version` gating, breaking historical `v11` runs: closed-registry `formula_ref` checks turned 4/6 `v11` cases `not_ready`, dated `revisit: YYYY-MM-DD` broke `revisit:T+7`, and byte-exact brief-region body comparison broke historical `ASSESSMENT.md`/`FINAL.md` renders after formatter tweaks. Simultaneously, unconditional `adoptionGuardsRejection` in `writeBrief`/`checkBrief`/`checkFinal` emits spurious red errors pre-H2 and on `revise`/`reject` and deadlocks `v13`/`v14` deferred-CRITICAL findings. In addition, `checkPanel` swallows `readState` throws, `checkFinal` omits checking `brief.schema === 'decision-brief/1'`, and `what-if` did not gate `scenarios[].conditional_refs` to `v13+`.

## 可观察断言

- 入口: `bsim check --gate brief|final|panel|sources|scenario`, `bsim brief --write`, `bsim decide --type candidate_disposition --option adopt`, and `GET /bizsim/projection`
- 看到: `v11` corpus passes `checkBrief` and `checkSources` with clean projection readiness; `v14` pre-H2 and `revise`/`reject` briefs with open critical guards succeed while `adopt` and post-adopt tampering still fail closed; corrupt `state.json` fails `checkPanel`; `decision-brief/2` fails `checkFinal`; `v12` omits `conditional_refs` check while `v13+` enforces it.
- 反例: removing the `hasActiveAdoptDisposition` guard in `gates/brief.ts`, removing the `v12+` version checks on `formula_ref` or `revisit:`, or swallowing `readState` in `gates/panel.ts` turns `tests/lib/run/schema-corpus.spec.ts` red.

## What Changes

- Scope `adoptionGuardsRejection` in `writeBrief`, `checkBrief`, and `checkFinal` strictly to active H2 `adopt` dispositions via `hasActiveAdoptDisposition(runDir)` while keeping `decide --option adopt` and H2 `adopt` ask guards unconditional.
- Version-gate closed-registry `formula_ref` (`v12+`), dated `revisit: YYYY-MM-DD` coverage routes (`v12+`), `what-if` `scenarios[].conditional_refs` parity (`v13+`), and byte-exact brief-region body matching (`RUN_SCHEMA_VERSION`, keeping region markers, `brief_digest`, and placeholder checks on all `v9+`).
- Fail closed on corrupt or `> RUN_SCHEMA_VERSION` `state.json` in `checkPanel` and reject `brief.schema !== 'decision-brief/1'` in `checkFinal`.
- Preserve integer `ask.recommended` index normalization across `v9..v14` (existing `pack.e2e.ts` / `brief.e2e.ts` contract).
- 明确不做：不改动生命周期写动词（Wave 2）、不建统一产物 Schema 注册表（Wave 3）、不改 Cockpit 过程页/UI 组件（Wave 4）、不原地修改 `runtime/default-bsim-workspace/runs/`、不上调 `SUPPORTED_SCHEMA_MIN`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/decision-brief`: Gate closed-registry `formula_ref` to `v12+`, enforce `decision-brief/1` in `FINAL.md` brief check, and bind historical `v9–v13` brief regions by digest and structure without cosmetic byte diffs failing.
- `run/gates`: Scope brief/FINAL adoption-guard checks to active H2 `adopt`, fail closed on corrupt/future state in `panel`, gate dated `revisit:` routes to `v12+`, and gate scenario `conditional_refs` parity to `v13+`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-core.ts`, `brief-readiness.ts`, `brief-render.ts`, `pack.ts`, `gates/brief.ts`, `gates/final.ts`, `gates/panel.ts`, `gates/sources.ts`, `methods/what-if.ts`, `tests/lib/run/schema-corpus.spec.ts`.
- Compatibility: Restores full read/gate compatibility on historical `v11` bundles without disk edits (`R-028`) and resolves the `v13`/`v14` deferred-CRITICAL adoption deadlock while keeping post-adopt tampering blocked.
- Acceptance: `schema-corpus.spec.ts`, `round1-protocol-evidence.spec.ts`, `brief.e2e.ts`, `sources.spec.ts`, `gates.spec.ts`, `basis-v13.e2e.ts`, `whatif-scenarios.e2e.ts`, `pack.e2e.ts`, `specimen.spec.ts`, `projection-v9.spec.ts`, `commands.spec.ts`, `spec-trace.spec.ts`, `typecheck`, `verify:closeout`.

## Decomposition

- source_issue: `2026-12-28-schema-compat-protocol-and-gate-boundaries`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: Change 1 established digest versioning, two-phase state parsing, and the frozen corpus; Change 2 lands historical gate scoping and adoption-guard deadlock resolution within the 2-capability budget.
- not_split_because: All edits enforce version-gated historical contract boundaries and H2 adoption-guard scoping proved by the shared `schema-corpus.spec.ts` suite.
- landing_order: 1. schema-version-and-digest-compat -> 2. historical-gate-version-gating-and-adoption-guard

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/brief-core.ts` & `packages/bizsim-pack/src/lib/gates/`
- seam: gate
- bounded question: How do `brief`, `final`, `panel`, `sources`, and `what-if` gates honor historical `v9–v13` contracts and unlock pre-H2/non-adopt workflows without weakening `v14` checks or post-adopt guard enforcement?
- adjacent contracts: `artifacts/decision-brief`, `run/gates`, `run/protocol`
- evidence seam: `tests/lib/run/schema-corpus.spec.ts`, `tests/lib/gates/brief.e2e.ts`, `tests/lib/gates/sources.spec.ts`, `tests/lib/run/round1-protocol-evidence.spec.ts`
- not in scope: Wave 2 lifecycle write verbs, Wave 3 schema registry, Wave 4 Cockpit UI/process polish, raising `SUPPORTED_SCHEMA_MIN`
- triggered policies: none

## Approval

- approver: human: bowhead
- date: 2026-12-28
- decision: approved
- conditions: Scope adoptionGuardsRejection in writeBrief/checkBrief/checkFinal strictly to active H2 adopt dispositions; version-gate v9..v11 formula_ref, pre-v12 revisit: routes, v13+ scenarios[].conditional_refs, and v9..v13 brief-region byte body matching; fail closed on corrupt state in checkPanel and non-v1 brief.schema in checkFinal.
- rejected_impact: R-024, R-028, R-034

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/brief-core.ts` & `packages/bizsim-pack/src/lib/gates/brief.ts`
- discovery entry: `docs/reference/spec-trace.md`
- earliest capture layer: `tests/lib/run/schema-corpus.spec.ts`
