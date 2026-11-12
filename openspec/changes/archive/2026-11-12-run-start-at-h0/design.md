# Design

## Context

The current start path is form-first: `NewCaseForm` collects question + BP +
run_type, posts `/bizsim/cases/new`, then binds the session. The BP is never in
the conversation, `auto` cannot be resolved, and a stop at H0 leaves a case.
`run-posture-contract` added the frame posture; this change moves creation to
H0 and binds by the session id (D119).

## Goals / Non-Goals

- **Goal:** the Lead creates at H0 with the BP it read; the client binds the run
  whose `state.session_id` is its session; no label parsing; no new state field.
- **Non-goal:** the settings page/copy (`run-settings-surface`); the method
  catalog; a cross-case profile; `bsim init` raw text input.

## Decisions

1. **The Lead creates, the client binds.** The Lead has the BP, the question and
   the resolved pace; it runs `bsim init` with a BP file and records the session
   with `bsim session --id "$DSH_SESSION_ID"`. The client never creates from the
   H0 answer.
2. **Binding is by structured `session_id`.** The client reads the bounded
   `/bizsim/cases` response, finds a run in its workspace whose
   `state.session_id` equals the current session, and calls
   `/bizsim/session/enter`. No option label is parsed; the copy may change.
3. **The cases response carries `session_id`.** The host inventory adds it;
   without it the client cannot match safely. A run with a different session id
   is never bound.
4. **The form path is retired from the entry.** A new session + pasted BP is the
   entry; the settings page (next change) is the only setting surface. The old
   route stays for CLI/tests until the surface lands.
5. **Stop leaves nothing.** The Lead runs `bsim init` only after the H0 confirm;
   a stop or a failed confirm creates nothing.

## Alternatives

- **Client creates from the H0 option label.** Rejected (D119): the label is
  copy, not data; a wording change breaks creation, and the label cannot carry
  the decision question.
- **`bsim retype` at intake (create on BP send).** Rejected: it creates before
  the human confirms and makes `run_type` mutable, revisiting the write-once
  identity for no UX gain.
- **A new state field `created_by_session`.** Rejected: `session_id` already
  records the driver; adding a second field duplicates it. A pre-bind marker in
  the frame or run-set would be a second home.

## Risks / Trade-offs

- **The client must poll while unbound.** The poll is bounded to the cases
  route; a later host event can replace it without changing the protocol.
- **A created run is briefly unbound.** The window is one poll; the trace gate
  fails until the bind, which is the correct state.
- **The form still exists.** It is retired from the entry; its route remains for
  tests until the surface change removes the tab.

## Migration Plan

- Old cases keep their `session_id` and bind as before.
- New runs are created by the Lead; the client binds by `session_id`.
- No backfill; no schema change.
