# T-016 — publish provenance from the run's own Lead session

- date: 2026-10-23 (Asia/Shanghai)
- kind: **evidence summary**, non-authoritative
- local run: `runs/<case>/` (gitignored; the BP, the published FINAL, the
  decision ledger, the state, the screenshots, and the session logs stay local)
- trigger: [T-016](../../../triggers.md)

## What was proved

A `decision_review` run can be published only when the **linked session's** log
carries a `deliverables/presented` event:

1. a case-cwd Lead session drove the run from H0 through `closed`;
2. the same session called the DSH `present` tool on the run's
   `deliverables/FINAL.md`;
3. `bsim publish` PASSed against that session's log.

The earlier T-004 gap was that a coding-agent-driven run could not satisfy the
present event. The fix was to make the case-cwd Lead session the run driver,
never to retrofit a present-only session.

## Durable facts

- `bsim publish` requires `FINAL presented` in the linked session log and names
  the session and the missing event when it fails.
- `--gate all` also evaluates `plan`, which is not a closed-phase gate for a
  finalize/no-candidate run; that failure is expected, not a run failure.
- The published brief carried a renderer field-contract defect (see
  [brief-render-field-contract](../../issues/2026-10-23-brief-render-field-contract.md));
  the rendered `undefined` blocks were fixed forward and the published bytes
  were not retro-edited.

## Why the original evidence is local

The original evidence directory held the published FINAL, the decision ledger,
the run state, two screenshots, and the session paths. Those are run data, not
contract or code: `runs/` and the local DSH home are gitignored, and a public
repository must not carry a case's brief or session identity. Reproduce the
publish check with a fresh run instead of trusting a committed snapshot.
