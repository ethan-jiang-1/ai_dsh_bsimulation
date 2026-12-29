# Design

## Context

- Plane: deterministic software plane (repo governance gate only; zero runtime pack edits).
- Checked rejected: R-047, R-048, R-049, R-050, R-052, R-053, R-061, R-063
- Baseline size: `checks/gates/openspec.ts` = 2,057 LOC; `tests/checks/gates/openspec-flow.test.ts` = 1,834 LOC; combined = 3,891 LOC.
- Verified external callers before trimming:
  - `tests/checks/test/lane-ssot.test.ts` imports `LADDER_FIELDS`, `LADDER_RUNGS`.
  - `tests/checks/openspec/archive-change.test.ts` imports `changeFileManifest`, `checkChangeShape`, `closeoutLaneEvidenceErrors`, `impactReconciliationErrors`, `unrunEvidenceErrors`.
  - `tests/checks/gates/round8-rule-enforcement.test.ts` verifies `SUBTRACTION_FIELD` (`删除项`) on `x-schema-rev: 4`.
  - `checks/quality/gate-red-proofs.json:36` pins `tests/checks/gates/openspec-flow.test.ts :: a missing proposal section is reported`.
  - `tools/backlog/card.ts::extractChangeDirFacts` reads `Routing.class`, `Routing.single home`, `Change Focus.seam`, `Change Focus.primary owner`, `Impact.Owner files`, and `Delivery Record.影响面`.
  - `landingEvidenceErrors`, `uncollectedEvidenceErrors`, `OBSERVABLE_FIELDS`, and `PROOF_FIELDS` have zero external callers outside `openspec.ts` and `openspec-flow.test.ts`.

## Goals / Non-Goals

- Goals:
  - Produce an explicit item-by-item mapping of retained product/charter guards vs trimmed template ceremony.
  - Achieve >= 500 LOC net reduction across `checks/gates/openspec.ts` + `tests/checks/gates/openspec-flow.test.ts`.
  - Deduplicate local helpers (`isAppliedTasks`, `requireField`) without relaxing any retained predicate (preserving anchored `isPlaceholderValue` and single-outer-pair `stripWrappingBackticks` in `parseConformsTo`).
- Non-Goals:
  - Do not weaken any of the 9 core checks, `protected` human approval, `checkCardShape` safety rules, `SUBTRACTION_FIELD`, or `unrunEvidenceErrors`.
  - Do not edit `openspec/schemas/bizsim/` templates (keeps author guidance intact while dropping duplicate gate prose checks).
  - Do not retire `roundN-*` or coverage padding suites (handled in Change 2/2 `test-debt-real-subtraction`).

## Decisions

### Item-by-Item Keep (Product/Charter Protection) vs Trim (Zero-Product-Protection Ceremony)

| Area / Symbol in `checks/gates/openspec.ts` | Verdict | Rationale |
|---|---|---|
| `skipSpecsRuntimeErrors` (+ `isShippedPackPath`, `packSurfaceEntries`, `packGlobToRegExp`) | **KEEP** | Blocks `skip_specs: true` edits to shipped pack surfaces without `x-conforms-to` |
| `conformsToErrors` (+ `parseConformsTo`, `specRequirementNames`) | **KEEP** | Validates `x-conforms-to` YAML via `yaml`, target resolution, and regression test evidence (still reads optional `证据坐标`/`先红检查` if present) |
| `seamProofErrors` (+ `internalHelperSuites`, `proofTitleErrors`, `testTitles`) | **KEEP** | `CHARTER.md:32` / `R-052`: blocks `run-gates` proofs pointing at internal helper suites |
| `impactReconciliationErrors` (+ `changeFileManifest`, `isCoreImpactFile`, `isAllowedCoreDirPrefix`, `resolveChangeModifiedFiles`) | **KEEP** | Bidirectional `影响面` ↔ git diff reconciliation |
| `mainSpecHealthErrors` (+ `specPollutionFindings`, `supportedSchemaMin`, constants, `LEGACY_SPEC_RATCHET`) | **KEEP** | `R-048`: blocks ticket IDs, repo paths, dead schema versions, and spec bloat |
| `deltaPollutionErrors` | **KEEP** | `R-048`: blocks polluted ADDED/MODIFIED delta blocks |
| `removedRequirementErrors` (+ `pushTombstoneResurrections`) | **KEEP** | Prevents resurrection of retired/renamed requirements |
| `designRejectedErrors` (+ `proposalDeclaredSupersedes`, `designDeclaredSupersedes`, `rejectedImpactErrors`, `extractRejectedIds`, `extractSupersededIdsFromText`, `validateCheckedRejected`, `validateSupersedes`, `validatePromote`, `parsePromoteYesClause`) | **KEEP** | Enforces active `R-NNN` checks, `Supersedes` tombstones, and `Promote` at archive |
| `closeoutLaneEvidenceErrors` (+ `impactTouchesShippedCode`) | **KEEP** | `R-053` / `R-061`: requires content-addressed `test:spec` + `test:e2e` receipt for shipped pack edits |
| `protected` human approval (`Routing.class`, `approver: human: <name>`, `NON_HUMAN`, `decision: approved`, `date`, `conditions`, retired `decision_id`, `rejected_impact`, `contract` `- none:`) | **KEEP** | Prevents agent self-approval on protected surfaces |
| `unrunEvidenceErrors` | **KEEP** | Prevents marking a task checked while claiming it unrun; imported by `archive-change.test.ts` |
| `SUBTRACTION_FIELD` (`删除项`, `subtractionDeliveryValue`, `isSubtractionPlaceholder`) | **KEEP** | Rev-4 subtraction obligation; tested by `round8-rule-enforcement.test.ts` |
| `PROPOSAL_SECTIONS` (8 sections non-empty), `DESIGN_SECTIONS` (5 sections non-empty), `Capabilities` ↔ `specs/` bijection & delta envelope (`2/4/6`), `Decomposition.{source_issue,change_count,this_change,carried_issues}` cross-validation, `Delivery Record` presence + `Deviation Register` + checkboxes | **KEEP** | `R-049` envelope, card-to-change integrity, and `extractChangeDirFacts` inputs |
| `checkCardShape` safety rules (frontmatter, status/type/severity/source vocab, `Change map` counts/`pending`/`carried_by`, `openSpecSeedErrors`, `AC1..ACn` >= `2026-11-14`, `本该红的检查` >= `2026-11-13`, `classGateErrors`, `redGreenErrors`, `reviewErrors`, archive path & landing lines) | **KEEP** | Protects backlog invariants and frozen `R-050` historical cards |
| `LADDER_FIELDS`, `LADDER_RUNGS` exports + `resolveCli`, `declaredCliVersion`, `cliVersionWarning`, `checkOpenSpec`, `checkOpenSpecAsync`, `finishOpenSpec` | **KEEP** | External exports (`lane-ssot.test.ts`) and gate CLI orchestration |
| `OBSERVABLE_FIELDS` + rev-2 `## 可观察断言` prose validation loop | **TRIM** | Duplicates `openSpecSeedErrors` on ready issues; template stays intact |
| `PROOF_FIELDS` (`证据坐标`, `先红检查`) runtime loop in `checkChangeShape` | **TRIM** | Prose-only; real evidence is enforced by `closeoutLaneEvidenceErrors` and `conformsToErrors` |
| `LADDER_FIELDS` (`失败类`, `选层理由`, `台阶`) runtime loop in `checkChangeShape` | **TRIM** | Prose taxonomy loop; exported constants remain for `lane-ssot.test.ts` |
| `landingEvidenceErrors` | **TRIM** | Zero external callers; superseded by `impactReconciliationErrors` + `skipSpecsRuntimeErrors` |
| `uncollectedEvidenceErrors` + `UNCOLLECTED` regex | **TRIM** | Zero external callers; superseded by `closeoutLaneEvidenceErrors` + `unrunEvidenceErrors` + `conformsToErrors` |
| `ACCEPTANCE_FACES`, `EVIDENCE_CLASSES` regex/enum checks + `DELIVERY_FIELDS` narrowed to `外部行为`, `影响面`, `实际跑了什么`, `未执行的检查` | **TRIM** | Pure label taxonomy ceremony; real receipt/unrun/subtraction checks stay |
| `nonScope()` / `What Changes` `明确不做` check | **TRIM** | Duplicate prose line check; `What Changes` section non-emptiness stays |
| `Impact.{Compatibility,Acceptance}` per-field checks | **TRIM** | Prose checks; `Impact.Owner files` stays (read by `skipSpecsRuntimeErrors` & `extractChangeDirFacts`) |
| `Routing.{discovery entry,earliest capture layer}` per-field checks | **TRIM** | Prose checks; `Routing.class` and `Routing.single home` stay |
| `Change Focus.{bounded question,adjacent contracts,evidence seam,not in scope,triggered policies}` + `triggered policies` path check | **TRIM** | Prose checks; `Change Focus.primary owner` and `Change Focus.seam` stay |
| `Decomposition.{why_this_many,not_split_because,landing_order}` per-field checks on `proposal.md` | **TRIM** | Duplicate of card `Change map`; `source_issue` and `change_count` (+ `this_change`, `carried_issues`) stay |
| `mapErrors` empty/placeholder checks on `not_split_because`, `landing_order`, and non-`pending`/non-`0` `why_this_many` | **TRIM** | Keeps structural count/`pending`/`carried_by` and `pending`/`0`-change `why_this_many` reason checks |
| Local helper duplication: inline applied-task check, repeated `field()`+empty+placeholder blocks | **DEDUP** | Extract `isAppliedTasks` & `requireField`; keep anchored `isPlaceholderValue` and outer-pair `stripWrappingBackticks` for exact behavioral equivalence |

## Guard Decision Table

Not applicable as a new guard: this change removes zero-product-protection ceremony checks and deduplicates helpers while keeping all retained guard predicates unchanged (symlink/unreadable behavior and all 6 cells of retained guards remain governed by existing implementations and tests).

## Alternatives

- Keep all ceremony regexes and only dedup helpers — rejected because it leaves dead taxonomy gates (`landingEvidenceErrors`, `uncollectedEvidenceErrors`, `ACCEPTANCE_FACES`, `EVIDENCE_CLASSES`) and fails to meaningfully cut governance maintenance overhead.
- Delete `LADDER_FIELDS` / `LADDER_RUNGS` exports or `SUBTRACTION_FIELD` — rejected because `tests/checks/test/lane-ssot.test.ts` and `tests/checks/gates/round8-rule-enforcement.test.ts` enforce those active contracts.
- Promote to openspec/rejected/: no (removing redundant template ceremony inside checks/gates/openspec.ts without establishing a new rejected architecture route)

## Risks / Trade-offs

- Risk: trimming a prose check breaks an unrelated test asserting that exact error string.
  - Mitigation: cross-checked callers across `tests/checks/` and `tools/` before editing; full targeted suite (`openspec-flow`, `round8-rule-enforcement`, `schema-gate`, `lane-ssot`, `archive-change`, `new-change`, `openspec-gc`, `rejected-workflow`, `closeout`, `spec-trace`) plus `verify:closeout` will run.
- Risk: `isPlaceholderValue` keeps anchored angle-bracket matching (`/^<[^>]*>(\s*:.*)?$/` and union form) and `parseConformsTo` keeps single-outer-pair `stripWrappingBackticks` so neither retained guard drifts on `<button> submits form` or unbalanced/internal backticks.

## Migration Plan

none

## Open Questions

none
