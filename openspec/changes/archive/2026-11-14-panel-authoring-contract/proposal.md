# Proposal: panel-authoring-contract

## Why

The 2026-11-14 panel-gate fix made `PANEL.md` content-checkable, but it requires
the labels `consensus`, `dissent`, `conditions`, and `unanswered` while the
`simulate` skill and the run scaffold never state them. A semantically complete
unlabelled report is therefore rejected
([`BUG-059`](../../../_backlog/bugs/BUG-059-panel-report-requires-labels.md)). The
gate or the authoring contract must be the same thing.

## 可观察断言

- 入口: the `simulate` skill / a new run's `panel/PANEL.md` scaffold / `bsim check --gate panel`.
- 看到: the skill names `## Consensus`, `## Dissent`, `## Conditions`, `## Unanswered`; the scaffold carries them; a report with all four passes, one missing or placeholder fails.
- 反例: remove one heading from the skill; the new skill contract test goes red. Remove one section from a report; the panel gate goes red.

## What Changes

- `simulate/SKILL.md` tells the chair to write the four labelled sections.
- The run scaffold ships a `panel/PANEL.md` skeleton with the four headings.
- The `expert-panel` requirement names the labels and keeps the "no averaging" rule; a machine-checkable report now has an authoring contract.
- 明确不做：natural-language semantic parsing, changing verdict schemas, removing the empty/placeholder refusal, or adding a new gate.

## Capabilities

### New Capabilities

- none: `expert-panel` owns the chair report and its gate.

### Modified Capabilities

- `expert-panel`: the chair report's four labelled sections.

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/panel/PANEL.md`, `tests/contracts/presets.spec.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`.
- Compatibility: existing reports with the four labels pass; unlabelled reports were already refused by the gate since 2026-11-14 and now have an explicit authoring contract. No run state or schema change.
- Acceptance: the skill contract test and the gate tests go red first; `pnpm test` and `pnpm verify:fast`; `prove-red` for BUG-059.

## Decomposition

- source_issue: `BUG-059-panel-report-requires-labels`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract question (the report format) and one owner.
- not_split_because: the skill, scaffold, and spec are one authoring contract; splitting them would leave the gate and the author disagreeing.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `expert-panel` + the `simulate` skill
- seam: skill
- bounded question: What exactly must the chair write so the panel gate can check it?
- adjacent contracts: panel gate, scaffold, verdict schema.
- evidence seam: a skill text contract test plus the gate negative/positive tests.
- not in scope: natural-language parsing, stronger verdict checks.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `simulate/SKILL.md` + the scaffold template; the gate consumes the same four labels
- discovery entry: `bsim check --gate panel` after the panel phase
- earliest capture layer: the skill/scaffold authoring step
