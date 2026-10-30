# Proposal: publish-requires-present

> **Archive status: partially superseded (2026-10-30).** History, not current
> authority. The log-only rule and “unset DSH_HOME fails” were replaced by
> D68/D76: a readable log is the evidence, and a matching receipt is accepted
> only when the log is unreachable. Close → present → publish survives. See
> [STATUS.md](../STATUS.md).

## Why

`bsim publish` sets `accepted_working_view` after checking only the phase and
that `deliverables/FINAL.md` exists. The docs say a closed run needs a `present`
record, and every real delivery already writes a `deliverables/presented` event
to the DSH session log, but nothing verifies it. The documented order
(close → publish → present) makes present unenforceable at publish.

## What Changes

- `bsim publish` requires a linked session log with a `deliverables/presented`
  event whose `files[].path` resolves to `<run>/deliverables/FINAL.md`.
- A missing session link, unset `DSH_HOME`, missing log, or absent present event
  fails without changing status and appends a FAIL row to `logs/checks.md`.
- The delivery order becomes close → present → publish. The deliver skill, run
  manual, `50-run-state`, `70-feedback-and-traces`, and the playbook are updated.
- 明确不做：no `bsim present` command, no change to the `closed` phase gate, no
  re-check of already-published runs.

## Capabilities

### New Capabilities

- none.

### Modified Capabilities

- `run-protocol`: publishing now requires the present record.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/publish.mjs`,
  `packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`,
  `packages/bizsim-pack/workspace/AGENTS.md`,
  `docs/design/50-run-state.md`, `docs/design/70-feedback-and-traces.md`,
  `docs/guides/61-run-playbook.md`.
- Compatibility: `bsim publish` now needs `DSH_HOME` and the session that ran
  the run. A fixture without a session cannot publish; `runs/sample-1` already
  has the event and would still pass.
- Acceptance: red tests for present/missing/mismatched path/unset home; the
  existing delivery flow documented in the new order; `pnpm verify`,
  `pnpm test`, `openspec validate --strict`.

## Decomposition

- source_issue: `_backlog/issues/2026-10-22-publish-requires-present.md`
- change_count: 1
- why_this_many: one capability (`run-protocol`), one publish contract; the
  check, the order, and the docs must land together or the documented flow
  contradicts the command.
- not_split_because: no second capability; the FINAL-present rule is the same
  delivery seam.
- landing_order: 1/1

## Change Focus

- primary owner: `run-protocol`
- seam: protocol | state
- bounded question: what evidence must exist before a run can claim it is
  published?
- adjacent contracts: `decision-brief` (FINAL), `deliverables/presented`,
  `bsim publish`, deliver skill
- evidence seam: `tests/lib/publish.test.mjs`
- not in scope: a `bsim present` command, the closed phase gate, old runs
- triggered policies: evidence-and-claims; human-decision-boundaries

## Approval

- approver: user instruction (2026-10-22, "推进优化")
- date: 2026-10-22
- decision: approved
- conditions: enforce at publish; match the FINAL path, not just the event
  type; failure leaves status unchanged

## Routing

- level: L2
- owner files: `publish.mjs`, deliver skill, run manual, design 50/70, playbook
- single home: `publishRun` in `publish.mjs`; the session log is the evidence
- discovery entry: `bsim publish` error names the missing record
- earliest capture layer: keyless publish unit test
