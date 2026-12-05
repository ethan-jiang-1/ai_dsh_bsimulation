# Proposal: fix-cockpit-process-cases-and-projection-truth

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Cockpit Process, Brief, and Cases surfaces misrepresent four runtime truths across direct-lane PEV validation, open validation conditions, degraded `detail=process` artifact reads, and `human_review_needed` cases without a pending protocol HITL decision (`BUG-576`, `BUG-581`, `BUG-582`, `BUG-585`).

## 可观察断言

- 入口: Cases hub + Case Process/Brief views in the BizSim cockpit UI (`packages/bizsim-pack/src/cockpit/{process,cases}.mjs`, `packages/bizsim-pack/src/client/{cases,primitives,surfaces/{brief,process,cases},dictionaries-{zh,en}}.mjs`)
- 看到: Direct PEV-A runs report `validatedDirectOnly` (`na` stage instead of ambiguous `validatedSkipped`), non-empty `process.conditions` render in Brief and Process, non-empty `detail=process` `errors` render a visible degraded banner naming the artifact, and non-closed `status=human_review_needed` cases group under `needsYou` with an explicit human-review tag.
- 反例: Break `summaryOf` / `stageOf` for direct PEV-A in `cockpit/process.mjs`, omit `<ValidationConditions>` in `brief.mjs`/`process.mjs`, drop `detailErrors` banner in `process.mjs`, or revert `rowNeedsHuman` / `pending` fallback in `cases.mjs`; the four new tests in `tests/contracts/cockpit-documents.spec.mjs` turn red.

## What Changes

- Distinguish direct PEV-A runs whose `validated` phase is skipped (`stage: 'na'`, `summary.key: 'validatedDirectOnly'`) from true skipped validation in `packages/bizsim-pack/src/cockpit/process.mjs`.
- Export a shared `ValidationConditions` primitive in `packages/bizsim-pack/src/client/primitives.mjs` and render non-empty `conditions` in both `surfaces/brief.mjs` and `surfaces/process.mjs`.
- Render a degraded banner naming unreadable artifacts at the top of `surfaces/process.mjs` whenever `d.errors` is non-empty.
- Classify non-closed/non-superseded `status === 'human_review_needed'` cases without a protocol HITL under `pending: 'human_review'` (`packages/bizsim-pack/src/cockpit/cases.mjs`) and `rowNeedsHuman` (`packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`) so they group in `needsYou` with a localized badge.
- 明确不做：Does not alter PEV gate acceptance rules, add new keys to case row schemas, or modify `vendor/dsh/`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/{process,cases}.mjs`, `packages/bizsim-pack/src/client/{cases,primitives,dictionaries-zh,dictionaries-en,surfaces/{brief,process,cases}}.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: Additive projection/UI wording and grouping fix; preserves `readCases` row property keys (`tests/lib/cockpit/cockpit-cases.e2e.mjs`).
- Acceptance: `tests/contracts/cockpit-documents.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `pnpm test:bilingual`.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-576-process-validated-skipped-but-verdict-pass`
- change_count: 1
- this_change: none
- carried_issues: `BUG-581-pev-conditions-never-rendered`, `BUG-582-process-detail-errors-swallowed`, `BUG-585-human-review-needed-shown-as-in-progress`
- why_this_many: All four bugs share the Cockpit Projection / Process / Cases truth-telling contract seam across `cockpit/{process,cases}.mjs` and `client/surfaces/{brief,process,cases}.mjs`.
- not_split_because: Fixing stage wording, condition rendering, degraded error visibility, and `human_review_needed` grouping together avoids repeated client rebuilds and OpenSpec overhead on the same rendering surface.
- landing_order: Land projection adjustments (`process.mjs`, `cases.mjs`) and shared `ValidationConditions` / `rowNeedsHuman` helpers together, rebuild `client.js`, verify existing + new regression tests, prove RED via reverse patches, and archive together.

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/{process,cases}.mjs`, `packages/bizsim-pack/src/client/surfaces/{brief,process,cases}.mjs`
- seam: ui
- bounded question: Does Cockpit Process, Brief, and Cases truthfully surface direct PEV validation, open validation conditions, process read errors, and non-protocol `human_review_needed` status?
- adjacent contracts: `cockpit/ui`
- evidence seam: L1 deterministic contract tests in `tests/contracts/cockpit-documents.spec.mjs` against real `initRun`, `buildProcessDetail`, `readCases`, and surface components
- not in scope: Modifying PEV gate pass/fail criteria, adding schema keys to `readCases` rows, or editing `vendor/dsh/`
- triggered policies: none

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
- single home: `openspec/changes/fix-cockpit-process-cases-and-projection-truth/`
- discovery entry: `docs/architecture/cockpit.md`
- earliest capture layer: `tests/contracts/cockpit-documents.spec.mjs`
