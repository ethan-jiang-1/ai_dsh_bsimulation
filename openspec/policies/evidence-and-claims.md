# Policy: evidence and claims

> role: guidance only
> scope: OpenSpec change admission; not runtime authority

## Boundary

Every material claim names its evidence: a `B-*`, a `D-*`, a source file, or a
deterministic test. A controlled observation is not a success claim. A missing
input is a visible gap, not a default.

## Admission

A change that adds a numeric output without a formula and Basis inputs, or a
FINAL section without provenance, SHALL be rejected. A change that adds a gate
SHALL prove it can go red before delivery.

## Anti-pattern

Prose numbers ("roughly", "about") with no unit, time scope, or source; a test
that would pass even if the behavior regressed.
