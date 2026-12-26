# Proposal: brand-bilingual-and-anti-magic-hero

## Why

The [approved IA-1 card](../../../_backlog/issues/2026-12-26-ux-v9-first-run-trust-and-brand.md) keeps the familiar desk. Today an owner trying to inspect an example instead submits a live request before checking the assumptions.

## 可观察断言

- 入口: DSH blank Lead desk, above Settings or the third intake card.
- 看到: Inspect the café calculation on a separate page and return to the same draft.
- 反例: Submitting the demo, replacing the three cards or dropping attachments fails the client round-trip assertions.

## What Changes

- Localize the brand, keep the workspace, pace, three cards and native input, and fold the route into the subtitle.
- Offer a four-step guide and direct read-only example result, including on first use without cases.
- 明确不做：No live demo submission, prototype toolbar, workspace changes, sample bundle, interactive calculator or vendor changes.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/ui`: native branding, Quickstart preview behavior and route presentation.

## Impact

- Owner files: `packages/bizsim-pack/src/client/registration.tsx`, `contract/brand.tsx`, `intake/quickstart.tsx`, client dictionaries and styles.
- Compatibility: retain actual intake, case history and live progress; retire automatic sample submission.
- Acceptance: AC1–AC3 and first-stage AC6 via client contracts, whole DSH assembly and isolated page evidence.

## Decomposition

- source_issue: `2026-12-26-ux-v9-first-run-trust-and-brand`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: The readable guide can land independently of a validated sample projection.
- not_split_because: The entry and safe destination must ship together.
- landing_order: brand-bilingual-and-anti-magic-hero → native-readonly-specimen-case

## Change Focus

- primary owner: cockpit/ui
- seam: ui
- bounded question: Can a first-time owner check the payback claim without sending anything?
- adjacent contracts: cockpit/projection remains read-only and unchanged.
- evidence seam: DSH client slot activation and actual panel navigation.
- not in scope: New case sources, formula changes and agent prompts.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/zero-approval-runtime.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: cockpit/ui
- discovery entry: sidebar footer and blank Lead intake
- earliest capture layer: client slot contract tests
