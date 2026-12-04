# Policy: simple reliable control

> role: guidance only
> scope: OpenSpec change admission; not runtime authority

## Boundary

Prefer one owner, one state writer, one four-quadrant governance authority
(`openspec/`: `specs/`, `rejected/`, `triggers.md`, `policies/`), and one
observable behavior per requirement. Do not add a second controller, a second
state file, a parallel decision ledger outside `openspec/`, or a speculative
seam without a second consumer.

## Admission

A change that introduces a parallel scheduler, a second state authority, a
second decision ledger duplicating `openspec/specs/` or `openspec/rejected/`,
or a preventive package split SHALL name the failure it prevents and why an
existing DSH or OpenSpec carrier cannot do it.

## Anti-pattern

"Just in case" abstraction: new layers with no current consumer, a parallel
hand-maintained decision table under `docs/`, or a new gate that has never
caught a recurrence.
