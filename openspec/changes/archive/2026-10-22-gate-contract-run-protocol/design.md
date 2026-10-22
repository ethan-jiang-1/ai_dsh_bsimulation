# Design

## Context

The decision ledger is append-only, and the gates read it by type only. That
was enough for the first wave, but it cannot distinguish an H2 row recorded at
the review route from one written at `intake`. The trace gate already checks
cwd/preset/turn in code, but `openspec/specs/` has no requirement, so the
"specs win" rule has no carrier. Publish compares resolved strings, while the
host's `present` event stores a realpath.

## Goals / Non-Goals

Goals: one writer-side phase rule; gates read the recorded node; PEV fails
closed on unreadable state; publish resolves symlinks; trace has a normative
requirement and a proof row.

Non-goals: a tamper-evident external log for authorship; artifact-content
semantics; changing the state schema; rewriting archived decisions.

## Decisions

- **Writer guard, not gate-only.** `appendDecision` rejects
  `candidate_disposition` outside `reviewed`/`validated`, and rejects every
  decision on a `closed` run. A gate-only check would leave a bad row in the
  append-only ledger.
- **The row's `node` is the phase evidence.** `hasDecisionTypeAt` parses the
  `node` column of the row, so a legacy row written at `intake` cannot satisfy
  the final gate.
- **PEV verdict is an anchored assignment.** `^validation_verdict:\s*(\S+)\s*$`
  with multiline; comments and prose cannot fake a pass. Unreadable state is a
  failure, not an exemption.
- **Publish compares realpaths.** Resolve both the final path and the event path
  with `fs.realpathSync` when they exist; fall back to `path.resolve` when a
  path is missing (so the error still names the intended path).
- **Trace gate gets a `run-protocol` requirement.** The existing gate behavior
  becomes normative: last turn `turn/end`, `session.cwd` resolving to the run
  dir, `agentPreset: lead`, the Lead tool face, an assistant message.

## Alternatives

- Gate-only H2 check: rejected; the bad row survives and the ledger lies.
- Reject only `candidate_disposition` at `closed`: rejected; every decision on a
  terminal run is a provenance change, so reject them all.
- Keep PEV substring `has()`: rejected; a comment is not a recorded verdict.
- Compare `realpath` only on the event side: rejected; the run dir can be the
  symlinked side, so both sides must resolve.
- Leave trace in design/70: rejected; `docs/00-index` says specs are normative,
  and a design-only gate cannot be resolved by the precedence rule.

## Risks / Trade-offs

- Tightening H2 breaks unit tests that seed a disposition at intake; tests must
  seed it at `reviewed` instead. That is the point of the change.
- A legacy run with an intake disposition will now fail final/structure. There is
  no such live row today; a future one must be re-recorded, not hand-edited.
- `realpathSync` can throw on a missing path; the fallback keeps the error
  actionable.
- The trace requirement names `agentPreset: lead`; a future non-Lead root run
  needs a new requirement, not a weakened one.

## Migration Plan

No data migration. Existing archived changes are history. If a live run has an
intake H2 row, re-record it at the review route (the old row stays as history)
and document the deviation in the run's decisions; do not edit `state.json`.
