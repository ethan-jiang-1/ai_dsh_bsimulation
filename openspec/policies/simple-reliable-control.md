# Policy: simple reliable control

> role: guidance only
> scope: OpenSpec change admission; not runtime authority

## Boundary

Prefer one owner, one state writer, and one observable behavior per requirement.
Do not add a second controller, a second state file, or a speculative seam
without a second consumer.

## Admission

A change that introduces a parallel scheduler, a second state authority, or a
preventive package split SHALL name the failure it prevents and why an existing
DSH carrier cannot do it.

## Anti-pattern

"Just in case" abstraction: new layers with no current consumer, or a new gate
that has never caught a recurrence.
