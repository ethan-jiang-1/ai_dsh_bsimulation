# Proposal: openspec-gate-ceremony-trim

## Why

`checks/gates/openspec.ts` (2,057 LOC) and `tests/checks/gates/openspec-flow.test.ts` (1,834 LOC) total 3,891 LOC—nearly 1.5x the entire `openspec/specs/` corpus (2,732 LOC)—because redundant template-prose and taxonomy checks accumulated beside the real product/charter gates. Trimming zero-product-protection ceremony while keeping every core invariant and external export intact lowers maintenance overhead without weakening any guard.

## 可观察断言

- 入口: `pnpm openspec:check` and `tests/checks/gates/openspec-flow.test.ts`
- 看到: Combined line count of `checks/gates/openspec.ts` + `tests/checks/gates/openspec-flow.test.ts` drops by >= 500 LOC (from 3,891 to <= 3,390), all 9 core product/charter checks plus `protected` human approval remain red-green coupled, and `pnpm openspec:check` + `pnpm verify:fast` pass.
- 反例: Re-introducing a `skip_specs: true` change modifying `packages/bizsim-pack/src/`, omitting a modified core file in `影响面`, pointing `run-gates` proof at an internal helper suite, or opening a `protected` change without `approver: human: <name>` and resolvable `rejected_impact` still fails red.

## What Changes

- Remove redundant template-prose and taxonomy checks from `checks/gates/openspec.ts` (`OBSERVABLE_FIELDS` / `## 可观察断言` rev-2 loop, `PROOF_FIELDS` / `LADDER_FIELDS` runtime loops while keeping exported constants `LADDER_FIELDS`/`LADDER_RUNGS`, `landingEvidenceErrors`, `uncollectedEvidenceErrors`, `ACCEPTANCE_FACES`, `EVIDENCE_CLASSES`, `nonScope()` / `明确不做`, `Impact.{Compatibility,Acceptance}`, `Routing.{discovery entry,earliest capture layer}`, `Change Focus.{bounded question,adjacent contracts,evidence seam,not in scope,triggered policies}`, duplicate `Decomposition.{why_this_many,not_split_because,landing_order}`, and non-`pending`/non-`0` prose rationale checks in `mapErrors`).
- Deduplicate shared helpers in `checks/gates/openspec.ts` (extracting `isAppliedTasks` and `requireField`; keeping anchored `isPlaceholderValue` and outer-pair `stripWrappingBackticks` in `parseConformsTo` for exact behavioral equivalence).
- Remove matching ceremony-only tests and deduplicate repeated inline markdown fixtures in `tests/checks/gates/openspec-flow.test.ts`, preserving the pinned title `a missing proposal section is reported` and every negative test for the 9 core checks and `protected` human approval.
- 明确不做：不弱化 9 类核心护产品/宪章检查或 `protected` 人工审批；不删除 `LADDER_FIELDS`、`LADDER_RUNGS`、`unrunEvidenceErrors`、`SUBTRACTION_FIELD`（`删除项`）；不修改 `openspec/schemas/bizsim/`、`packages/bizsim-pack/`、`vendor/dsh/` 或任何基线文件（`checks/mutants/baseline.json`、`checks/quality/complexity-budget.json`）。

## Capabilities

### New Capabilities

- none: repo governance gate trim

### Modified Capabilities

- none: repo governance gate trim

## Impact

- Owner files: `checks/gates/openspec.ts`, `tests/checks/gates/openspec-flow.test.ts`
- Compatibility: external exports (`LADDER_FIELDS`, `LADDER_RUNGS`, `SUBTRACTION_FIELD`, `unrunEvidenceErrors`, `changeFileManifest`, `closeoutLaneEvidenceErrors`, `impactReconciliationErrors`, `skipSpecsRuntimeErrors`, `conformsToErrors`, `seamProofErrors`, `mainSpecHealthErrors`, `deltaPollutionErrors`, `removedRequirementErrors`, `designRejectedErrors`, `checkOpenSpec`, `checkOpenSpecAsync`, `checkChangeShape`, `checkCardShape`, `resolveCli`, `declaredCliVersion`, `cliVersionWarning`, `resolveChangeModifiedFiles`, `isShippedPackPath`, `parseConformsTo`, `specPollutionFindings`, `internalHelperSuites`, `testTitles`, `proofTitleErrors`, `proposalDeclaredSupersedes`, `supportedSchemaMin`, `SUPPORTED_SCHEMA_MIN`, `MAX_SPEC_REQUIREMENTS`, `MAX_SPEC_NONEMPTY_LINES`, `LEGACY_SPEC_RATCHET`) remain intact; only unused `landingEvidenceErrors` and `uncollectedEvidenceErrors` are removed (0 external callers).
- Acceptance: net reduction >= 500 LOC across `checks/gates/openspec.ts` + `tests/checks/gates/openspec-flow.test.ts`, targeted suites + `pnpm openspec:check` + `pnpm verify:fast` + `pnpm verify:closeout` green, independent dual-axis subagent review approved.

## Decomposition

- source_issue: `2026-12-29-round4-governance-and-test-subtraction`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: Governance gate ceremony trimming and test-debt retirement (`roundN-*` + padding suites) touch independent verification surfaces; splitting keeps each diff bounded and reviewable.
- not_split_because: Trimming `checks/gates/openspec.ts` and trimming its mirrored tests in `tests/checks/gates/openspec-flow.test.ts` must land atomically in one change.
- landing_order: 1/2

## Change Focus

- primary owner: `checks/gates/openspec.ts`
- seam: gate
- bounded question: Which checks in `checks/gates/openspec.ts` protect shipped product/charter invariants vs duplicate prose/template ceremony?
- adjacent contracts: `tools/backlog/card.ts`, `tests/checks/test/lane-ssot.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/gates/round8-rule-enforcement.test.ts`, `checks/quality/gate-red-proofs.json`
- evidence seam: `tests/checks/gates/openspec-flow.test.ts`
- not in scope: `roundN-*` retirement, padding suite deletion, `T-028` cadence (`test-debt-real-subtraction`, 2/2)
- triggered policies: none: governance gate trim under R-047..R-063

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/openspec.ts`
- discovery entry: `pnpm openspec:check`
- earliest capture layer: deterministic unit gate test (`tests/checks/gates/openspec-flow.test.ts`)
