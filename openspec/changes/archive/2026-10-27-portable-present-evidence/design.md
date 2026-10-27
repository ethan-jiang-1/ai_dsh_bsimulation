# Design

## Context

`tool-present` appends `deliverables/presented { turn, callId, files }` after a
successful final result, and each file's `path` is `ctx.fs.processPath(target)`
— an absolute local path. `bsim publish` reads the log, resolves the recorded
path relative to the current case when it is relative, and otherwise compares
raw realpaths. A moved case therefore fails even though the event exists.

The host half is a Cordis plugin loaded by `bizsim-hitl-answerer`. It already
subscribes to `user-questions/request` and `tools/pre-execute`; `session/event`
is an N0 emit declared by the session subsystem. The host half does not write
the case today.

## Goals / Non-Goals

- Goal: a moved case can publish if it carries a receipt from the original
  present event.
- Goal: the host half writes only an append-only evidence row, never state.
- Goal: the log remains the primary evidence and the fallback still works.
- Non-goal: copying the session log, adding a session event type, or signing
  the receipt.
- Non-goal: proving that the FINAL content is unchanged since the present.

## Decisions

- **Receipt location is `logs/present.jsonl`.** It is inside the case, follows
  the directory, and does not add a top-level path to the case map. `logs/` is
  already the gate-audit directory; the file name separates the evidence.
- **The receipt is one JSON object per line.** Schema 1 carries `session_id`,
  `seq`, `call_id`, `turn`, `path` (case-relative, slash-separated),
  `presented_at`, and `pack`. A malformed line is skipped with a warning; it
  never crashes publish.
- **The host resolves the case by walking up from the presented file.** It
  accepts a directory only when it has `state.json` and `RUN_RECORD.md` and
  `state.agent_pack.name === 'dsh-bizsim-pack'`; it stops at the filesystem
  root or eight ancestors. A file outside such a case is ignored. This avoids
  trusting a `cwd` that may have changed.
- **The host is best-effort.** A read-only case, a vanished file, or a malformed
  state logs a warning and returns; the session event is not blocked. On
  headless or a profile without the host half, the fallback is the existing
  log path.
- **Publish prefers a receipt only for the linked session.** It validates
  `state.session_id`, the receipt's `session_id`, and the case-relative FINAL
  path (canonicalized). A receipt for another session or another file is
  ignored; if no other evidence exists, publish fails with both locations.
- **The receipt does not replace the log claim.** The check-log detail names
  `receipt` or `session log`, so an auditor can see which source was used. The
  data card says the receipt is forgeable and is a checkpoint, not an
  attestation.
- **No backfill.** A historical case without a receipt keeps the current
  behavior: it publishes only with the original log.

## Alternatives

- **Copy the raw session log into the case.** Rejected: duplicates the history
  home, grows the case, and turns a pointer into a second execution store.
- **Add a `publish` decision row instead of a receipt.** Rejected: a decision
  row records a human choice, not the host's present event; it would let a
  case claim publication without evidence.
- **Use `sessionQuery.readSession` from a host route.** It still depends on the
  same home and log; it fixes the API, not portability. It could be a fallback
  refinement later.
- **Sign the receipt.** Rejected for now: the pack has no key management and a
  local signature would not add a real trust boundary; the data card states the
  limit.

## Risks / Trade-offs

- [A forged receipt] → The receipt is a checkpoint, not a signature; the log
  remains primary and the data card says so. The threat model is the same as a
  hand-edited decision row.
- [The host half is not mounted] → Publish falls back to the log; no behavior
  regression.
- [A receipt is copied with a case but the FINAL is replaced] → Present was
  path-only; the receipt keeps the same semantics. A content hash is recorded
  as an optional diagnostic, not a gate.
- [Log growth] → One line per present; bounded by the number of presentations.

## Migration Plan

No migration. Existing cases keep the log-only path. New present events in a
mounted host half start producing receipts. A case moved before this version
has no receipt and remains log-only, which the error message names.
