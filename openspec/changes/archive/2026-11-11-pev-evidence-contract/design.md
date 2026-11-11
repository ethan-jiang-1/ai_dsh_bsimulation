# Design

## Context

Experiment A1 built a PEV-A lane with an empty `## Hooks` table, an empty
`## Hook results` table, an empty `DISPOSITION.md`, and `validation_verdict:
pass`; `bsim check --gate pev` returned PASS. A3 showed iter-4 can pass. The
existing gate checks lane files, the verdict, digest binding, the candidate
comparison set, and a non-empty `validated_by` only on PEV-C.

## Goals / Non-Goals

- Goal: a PEV PASS is backed by hook coverage, per-hook evidence, a consistent
  verdict, a finding disposition, a validator child, and a three-attempt cap.
- Goal: a fail still fails; a non-pass names a repair/escalate/block path.
- Non-goal: prove the validator's judgment is correct; change panel/goal/team;
  use workflow for the validator.

## Decisions

- Parse the Markdown tables with the existing `sectionTable`; require the
  template headers by name (`hook_id`, `check`, `required evidence`, `pass
  condition`; `hook_id`, `result`, `evidence`; `finding_id`, `disposition`,
  `reason`, `landing`).
- A `## Disposition` heading is added to the DISPOSITION template so the gate
  can parse it; `## Next` must name repair/escalate/block on a non-pass.
- Attempts are the count of numeric `iter-*` directories; more than three is a
  fail. The gate also checks the newest iteration's digest/basis binding.
- Validator identity is a two-layer check: `validated_by` is required for both
  lanes; when DSH_HOME is set, `childSessionsForRun` must contain a `validator`
  child, and a session-id `validated_by` must match one. When the home is
  unavailable, the gate returns an `unavailable` note, not a pass.
- Keep the pass-only verdict: a fail blocks advancement; the escalation is
  `bsim block` + a human `block_disposition`, not a gate pass.
- Add `validated_by` to the VALIDATE template and the PEV instructions; the
  validator writes the role token `validator`.

## Alternatives

- Workflow-driven PEV: workflow branches cannot pin the validator preset and
  would inherit the Lead composition; rejected.
- Prose-only instructions: A1 is the evidence that prose does not change the
  gate; rejected.
- Allow `human_review_required` as a gate pass: H2/FINAL would lose the block;
  rejected.

## Risks / Trade-offs

- Old lanes with a pass but no coverage now fail: intended; re-run the lane.
- A run with an unreadable home gets an unavailable note, not a pass; the
  issue's acceptance names this.
- One validator child is not lane-specific by preset alone; the label/evidence
  carries the lane, and the role-level check is the hard guarantee.

## Migration Plan

No data migration. A failed old lane is revalidated or blocked; the run bundle
keeps its existing files.
