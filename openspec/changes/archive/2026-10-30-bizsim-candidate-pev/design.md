# Design

## Context

The current protocol stores one `state.active_candidate`; the PEV gate reads that candidate's PLAN/PEV-C lane and reports other lanes as superseded. This cannot prove that every H1-confirmed comparison-set member was compared and validated. `candidate-plan` owns PLAN content/structure and `run-gates` owns validation/phase enforcement. The preceding `bizsim-question-checkpoints` change establishes the human H1 set answer and checkpoint-to-row mapping.

## Goals / Non-Goals

**Goals**
- Bind every H1-confirmed member to an immutable PLAN revision/digest and append-only PEV-C history.
- Require common-criteria re-comparison and current-revision PEV-C for the full unchanged set after any revision.
- Enforce two retries per candidate, preserving a blocked/no-H2/no-FINAL terminal result after exhaustion.
- Keep all business decisions human-owned and state writes behind `bsim`.
- Block H2 adoption/progression when a critical verified guard is unsatisfied.

**Non-Goals**
- Do not alter PLAN content requirements, score candidate quality, auto-remove candidates, auto-create a replacement case, or change FINAL sections.
- Do not add cockpit rendering, a second state file/writer, a new phase solely for retry, or vendor code.

## Decisions

1. Reuse the current candidate directories and PLAN files. Record each accepted PLAN revision's digest in run-owned decision/evidence state; a PEV attempt names candidate, PLAN revision/digest, H1 comparison round, numeric iteration, verdict, and owner.
2. H1's confirmed set is immutable for the candidate route. A failed PLAN owner revision invalidates that member's prior pass and transitions the run to the existing blocked status with a route-specific pending recovery fact. Only the root Lead may ask the next H1 question; acceptance must carry exactly the original set membership, and duplicate/replayed answers must not create another comparison round.
3. After the H1 re-confirm row is accepted, recompute comparison evidence for the whole set and require fresh PEV-C evidence for each member's current revision in that round. Do not carry a previous-round pass as satisfying the new round.
4. Retry allowance is per candidate and increments only for a committed owner PLAN revision after a failed PEV-C. Initial attempt plus two retries are allowed. A third failure keeps `status: blocked`, retains history, and rejects candidate H2/FINAL; human review may hand off or the user starts a new case.
5. Keep current phase `candidates` during recoverable retry; `block_disposition resume` is not a bypass and SHALL NOT itself authorize H1 confirmation. A single explicit blocked-to-H1-reconfirm transition is required and must be guarded by owner revision + retry availability. Exhaustion has no transition back in the same candidate route.
6. Put multi-candidate aggregate validation in `run-gates`; keep PLAN structure in `candidate-plan`. The aggregate gate applies to candidate routes and preserves existing non-candidate/legacy applicability contracts.

## Alternatives

- Keep one active candidate and mark all others superseded: rejected because an unverified displayed candidate could appear equivalent to a validated one.
- Let an agent silently remove the failed candidate: rejected because it changes the human-confirmed comparison set and hides scope reduction.
- Retry without a new H1 answer/re-comparison: rejected because the human must reconfirm unchanged membership and the shared comparison basis after PLAN revision.
- Add a new `route_closed` phase: rejected because existing `blocked` status and `block_disposition` are the lifecycle owner; route terminality can be represented as a blocked reason/state fact without growing the phase graph.
- Count unlimited retries: rejected because the user approved a per-candidate cap of two retries.

## Risks / Trade-offs

- [State growth] Append-only per-attempt history increases case data. → Bound each run to at most three attempts per candidate and retain compact metadata/digests, not duplicated full PLAN text.
- [H1 replay/race] Duplicate answers could create duplicate rounds. → Route every set answer through the single `bsim` writer/lock and reject an answer whose question/round id was already consumed.
- [Revision ownership] A PLAN could change outside the protocol. → Compare its current digest to the last bound revision before accepting PEV or H2; mismatch fails closed and requires the owner/H1 recovery path.
- [Legacy data] Existing v7+ runs lack a full comparison-set history. → Do not infer membership from directories; legacy runs keep their schema-specific contract unless an explicit new run is created.
- [Human evidence] Static tests cannot prove a human understands retry/exhaustion. → Require a live human walkthrough of initial fail, same-set re-confirm, retry cap, and terminal handoff before claiming UX acceptance.

## Migration Plan

Do not rewrite archived runs. Introduce versioned candidate-set/revision history for runs using the new contract. Existing active-candidate runs remain under their current schema behavior; a user requiring the new multi-candidate contract starts a new run unless a separately approved migration is designed. Update skill references and `docs/spec-trace.md` with the implementation.