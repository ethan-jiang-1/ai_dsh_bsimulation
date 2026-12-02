# Design: projection-decision-authority

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-353 | `decision_review`, `review_route=candidates`, `reviewed` | H2 offered; CLI refuses at `reviewed` | `cockpit-blocked.spec.mjs :: a candidates-route H2 is not offered at reviewed, where the writer refuses it` |
| BUG-337 | `block_disposition supersede` | projection still offers `frame_run`; refusals ask for a recorded disposition | `cockpit-blocked.spec.mjs :: a superseded run projects no answerable hitl and no block request` |
| BUG-355 | `block` → `block_disposition block` → `resume` | `bsim status` still requires a disposition | `cockpit-blocked.spec.mjs :: a recorded block_disposition clears the pending block request` |
| BUG-354 | probe over a workspace with superseded + legacy runs | two false greens, one false red | `consistency-oracle.spec.mjs :: the oracle accepts exactly what the writer accepts` |

## Context

`appendDecision` (`ledger.mjs`) is the sole writer and the sole owner of "may this decision be
recorded?". Its gate order is: `phase === 'closed'` → `status === 'superseded'` → blocked gating
(`block`/`resume`/`supersede` vs other types) → `DECISION_PHASES` → `assertDispositionPhase`.

Three readers rebuilt parts of that order:

- `cockpit/projection.mjs::pendingHitl` encodes it as a hand-written phase ladder plus one status
  branch (`blocked`), and `refusal()` derives its text from `pendingBlockRequest`;
- `lib/ledger.mjs::pendingBlockRequest` is the FEEDBACK-side request reader, which no writer closes;
- `probes/e2e/consistency.mjs` encodes it as `hitlIsTerminal` ("only `blocked`") plus a
  `readiness.state === 'legacy'` exemption.

Touched DSH plugin plane: deterministic software plane. No vendor edit; no new host seam.

## Goals / Non-Goals

Goals: one exported acceptance predicate; the projection offers only what it accepts; a recorded
block disposition closes its own request; the probe asks the same predicate; every existing
`bsim decide` acceptance/refusal text is unchanged.

Non-goals: authorization on `/bizsim/*` (BUG-339), artifact-read degradation (BUG-351), the accepted
run-root set (open issue), any change to `DECISION_TYPES`/`DECISION_OPTIONS`, any new audit store.

## Decisions

1. **Export the gate order, do not re-order it.** `decisionRejection(runDir, state, type, option)`
   returns the first refusal message or `null`. `appendDecision` throws it. No message text changes.
2. **"Offerable" means "some option is acceptable."** A type is offered when at least one of
   `DECISION_OPTIONS[type]` passes the predicate. This reproduces `blocked`/`superseded`/`closed`
   suppression and the candidates-route narrowing without re-listing phases; the finalize-route H2 at
   `reviewed` stays offered because the predicate accepts it there.
3. **The request is closed by its answerer.** `appendDecision`, when recording a `block_disposition`,
   appends the closing `human_decision` FEEDBACK row inside the same `withLock` hold, so
   `pendingBlockRequest` keeps one rule and one file.
4. **The oracle asks the same function.** The probe imports `decisionRejection`; `hitlIsTerminal` and
   the legacy exemption are deleted.

## Alternatives

- Richer private ladder in `pendingHitl` that adds the missing clauses: the same defect one edit
  later — a fifth copy of the rule, and the next writer change drifts it again.
- `pendingHitl` calls `appendDecision` in a try/catch: it acquires the lock and writes; the
  predicate must be a pure read.
- `pendingBlockRequest` joins `decisions/DECISIONS.md` by timestamp: turns "which file is newer"
  into a semantic rule and leaves FEEDBACK rows `pending` forever.

## Risks / Trade-offs

- Dropping `due()` could re-offer a decision already recorded. Mitigation: `DECISION_PHASES` and
  `assertDispositionPhase` make a recorded H2 unofferable by phase; the existing
  "an unblocked run at the same phase still offers its normal decision" test holds the other side.
- The `hitl.blocked` presentation must keep its retry-cap wording; the existing exhausted-route test
  pins it.
- Writing a FEEDBACK row from `appendDecision` widens a writer that today touches only
  `decisions/DECISIONS.md` and `state.json`; the row is appended under the same lock, so it cannot
  interleave with a concurrent feedback append.

## Migration Plan

none: no run schema, folder, or spec-identity change; existing runs project correctly because the
predicate reads the same state and ledger they already have.

## Open Questions

none
