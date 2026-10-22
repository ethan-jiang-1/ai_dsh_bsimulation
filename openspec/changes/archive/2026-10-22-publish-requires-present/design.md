# Design

## Context

`publishRun` checks two things: phase `closed`, and FINAL exists. It then sets
`status = accepted_working_view` and logs a PASS row. The docs claim a closed run
needs a `present` record, and the DSH session log already records the host’s
`present` tool call as a `deliverables/presented` event:

```json
{"type":"deliverables/presented","data":{"files":[{"path":"…/deliverables/FINAL.md"}]}}
```

The documented order was check final → publish → present. If publish verifies
present, that order deadlocks; the delivery order must become
close → present → publish.

## Goals / Non-Goals

- Goal: `accepted_working_view` means the exact FINAL file was presented.
- Goal: a failed publish leaves an audit row and an unchanged status.
- Non-goal: a `bsim present` command (the host already records the event).
- Non-goal: re-checking already-published runs, or changing the `closed` gate.

## Decisions

1. **Enforce at `publish`, not `advance --to closed`.** Present happens after
   close; making the phase gate require it would create an impossible order.
2. **Match by resolved FINAL path, not event type.** A present of another file
   must not satisfy delivery. `path.resolve(file.path) === path.resolve(final)`.
3. **Fail with an audit row.** `appendCheckLog(runDir, 'publish', false, …)`
   before throwing, so `logs/checks.md` shows the attempt.
4. **The session log is the evidence, not a self-report.** A `present` flag in
   `state.json` would be a second authority and could be set by an agent.
5. **Already-published runs are history.** `sample-1` stays
   `accepted_working_view`; it has the event anyway.

## Alternatives

- **Enforce at `advance --to closed`**: rejected for ordering.
- **A `bsim present <run>` command that writes a flag**: rejected; it would
  duplicate the host event and let the agent self-certify.
- **Match event type only**: rejected; presenting a different artifact would
  count as delivering FINAL.
- **Skip the check when `DSH_HOME` is unset**: rejected; that is exactly the
  silence this change removes.

## Risks / Trade-offs

- `publish` is no longer a keyless command: it needs the session log. The
  keyless test builds a minimal log; a real run already has one.
- A run that used a different DSH home will fail to publish until the operator
  points `DSH_HOME` at that home. The error names the searched path.
- The docs and the deliver skill must change together; the change includes them.

## Migration Plan

No data migration. Existing published runs keep their status. New publishes
require the linked session log.
