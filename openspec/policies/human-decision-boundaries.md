# Policy: human decision boundaries

> role: guidance only
> scope: OpenSpec change admission; not runtime authority

## Boundary

Agents may analyze, draft, simulate, and recommend. Humans own goals,
priorities, risk appetite, internal-fact validity, organizational feasibility,
scenario choice, candidate adoption, and FINAL sign-off. Humans also exclusively
own any decision to adjust `vendor/dsh` (pin/version bumps); agents never edit,
patch, fork, cherry-pick, or autonomously bump `vendor/dsh`.

## Admission

A change that moves any of those to an agent decision SHALL be rejected or
returned for a human-owned decision. A checker PASS, a panel verdict, or a PEV
PASS is evidence, not consent. Any adjustment to `vendor/dsh` without an
explicit, deterministic human instruction (`class: protected`) or by any means
other than clean upstream sync SHALL be rejected.

## Anti-pattern

An "agent decides, human reviews later" flow that has no explicit human decision
row, or an agent-initiated `vendor/dsh` bump, local patch, fork, or cherry-pick
disguised as a bug fix or workaround. If the decision is business-owned, H0/H1/H2
must record it.
