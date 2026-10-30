# Proposal: session-effective-preset

## Why

A real page turn on 2026-10-28 (evidence
`_backlog/_archive/research/2026-10-28-live-single-turn/2026-10-28-live-single-turn.md`) recorded
`agentPreset: "standard"` in the session header and
`agent-preset/selected: "lead"` at seq 4. The system prompt was the BizSim Lead
persona and the tool face was the Lead set. Our summary read only the header, so
`bsim check --gate trace` would reject a session that actually ran Lead, and
`TRACE.md` named the wrong preset.

## What Changes

- `summarizeSessionLog` reports the `agentPreset` of the last
  `agent-preset/selected` event, falling back to the `session` header.
- `run-protocol` gains one requirement for the effective preset; the trace gate
  and the derived trace inherit the value without a new rule of their own.
- Tests cover selection-wins, header-fallback, and a non-Lead selection.
- 明确不做：no gate relaxation, no header rewrite, no persona-text matching, and
  no vendor edit.

## Capabilities

### New Capabilities

- none: `run-protocol` owns session-log reading and the trace gate.

### Modified Capabilities

- `run-protocol`: the effective agent preset is the last selection event.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`,
  `tests/lib/evidence/replay.test.mjs`,
  `tests/lib/evidence/trace.test.mjs`,
  `docs/guides/67-dsh-pack-conformance.md`, `docs/design/80-case-data.md`.
- Compatibility: a log with no selection event keeps the header value; a log
  whose last selection is another preset fails the gate as before.
- Acceptance: the real-session shape (header standard, selection lead) passes;
  header-only passes; selection analyst fails.

## Decomposition

- source_issue: `2026-10-28-session-effective-preset`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one "where does the effective preset come from" contract; the
  summary, the trace, and the gate read the same value.
- not_split_because: fixing only the summary leaves TRACE and the gate on the
  old value; fixing only the gate leaves TRACE lying.
- landing_order: requirement -> tests -> summary -> 67 -> close.

## Change Focus

- primary owner: `run-protocol` session adapter
- seam: protocol
- bounded question: which recorded preset is the one that actually ran?
- adjacent contracts: `run-gates` (trace gate invocation), `cockpit` (TRACE view)
- evidence seam: the real page session plus a synthetic header/selection pair
- not in scope: mid-run seat semantics beyond "last selection wins"
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: `bsim check --gate trace`, `bsim trace`
- earliest capture layer: the `agent-preset/selected` event in the session log
