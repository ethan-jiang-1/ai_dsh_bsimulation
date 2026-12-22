# Proposal: 2026-12-22-placeholder-field-semantics

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Four shipped gates validate a required semantic field by presence or truthiness
instead of its value. A confirmed H0 question `TBD`, a PLAN `unknown` whose
owner/route labels have no content, a multi-line `待定` FINAL Block that the
already-fixed Open gaps path rejects, and a Scenario driver formula `TBD` all
pass their owning `runGate` call. These are one contract family: a placeholder
or unfilled label is not a concrete required value. Existing `BUG-919` only
fixed the FINAL block path individually; this change makes each owning gate
apply the same value semantics and locks one regression per card.

## 可观察断言

- 入口: `bsim check --gate plan|frame|final|scenario` and the corresponding exported `runGate`.
- 看到: a required value containing only a placeholder or a label with an empty value is rejected with the owning gate's field diagnostic; concrete values keep passing.
- 反例: restore any one field's old presence-only/truthy check; its named regression turns red while the other three and existing boundary tests stay green.

## What Changes

- PLAN: `unknown` requires a non-placeholder value after both `owner:` and `route:`, not only the two labels.
- H0: the confirmed Decision question rejects the shared placeholder vocabulary, including Chinese placeholders.
- FINAL: ordinary required prose sections use the existing block-aware placeholder predicate while allowing tables where intended.
- Scenario: Driver Tree formula cells use the shared placeholder predicate instead of only checking for an empty string.
- 明确不做：不修改四份既定合同，不收紧正常的具体文本/历史结构，不改 reviewer/evidence 的其它规则，不改 vendor/dsh。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/plan.ts`, `packages/bizsim-pack/src/lib/run-question.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, and `tests/lib/gates/round4-field-semantics.spec.ts`.
- Compatibility: no schema or public API change; rejected inputs were already invalid under current specs, valid values unchanged.
- Acceptance: four named regressions RED before the fix and GREEN after, existing relevant gate suites green, `pnpm verify:fast` green, each card independently prove-redded.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-951-plan-unknown-empty-owner-route-passes`
- change_count: 1
- this_change: none
- carried_issues: `BUG-952-frame-question-placeholder-passes`, `BUG-956-final-key-judgments-multiline-placeholder`, `BUG-962-scenario-driver-formula-tbd-passes`
- why_this_many: four cards share the same rule — required semantic values must be validated as values, not as present strings or labels — and the repair reuses the existing placeholder vocabulary at each owner.
- not_split_because: one small shared validation semantics change is cheaper and less drift-prone than four independent presences; each card retains its own distinct regression and reverse patch.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/document.ts` shared placeholder predicate, consumed by the four gate owners
- seam: gate
- bounded question: do required gate fields reject placeholders/no-value labels while preserving concrete inputs and existing explicit-pending boundaries?
- adjacent contracts: `openspec/specs/artifacts/candidate-plan/spec.md`, `run/protocol/spec.md`, `run/gates/spec.md`, `artifacts/scenarios/spec.md`
- evidence seam: `tests/lib/gates/round4-field-semantics.spec.ts`; existing gate suites
- not in scope: reference columns/file kinds (953/960/961), coverage-route enum (957), vendor code, broad refactors
- triggered policies: `openspec/rejected/run.md`, `openspec/policies/evidence-and-claims.md`

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and `rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>` resolving in openspec/rejected/. -->

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- rejected_impact:

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/document.ts` placeholder vocabulary and the four gate consumers.
- discovery entry: `tests/lib/gates/round4-field-semantics.spec.ts`
- earliest capture layer: four real `runGate` calls on seeded cases
