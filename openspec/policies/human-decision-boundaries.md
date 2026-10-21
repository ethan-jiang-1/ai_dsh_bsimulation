# Policy: human decision boundaries

> role: guidance only
> scope: OpenSpec change admission; not runtime authority

## Boundary

Agents may analyze, draft, simulate, and recommend. Humans own goals,
priorities, risk appetite, internal-fact validity, organizational feasibility,
scenario choice, candidate adoption, and FINAL sign-off.

## Admission

A change that moves any of those to an agent decision SHALL be rejected or
returned for a human-owned decision. A checker PASS, a panel verdict, or a PEV
PASS is evidence, not consent.

## Anti-pattern

An "agent decides, human reviews later" flow that has no explicit human decision
row. If the decision is business-owned, H0/H1/H2 must record it.
