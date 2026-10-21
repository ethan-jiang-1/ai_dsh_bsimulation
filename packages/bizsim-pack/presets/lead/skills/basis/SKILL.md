---
name: basis
description: Use when the run is framed and the Lead must build the Simulation Basis: turn BP claims, numbers, assumptions, constraints, preferences, and gaps into B-* rows.
---

# Simulation Basis

Output: `basis/BASIS.md` (human) + `basis/basis.json` (machine).

For every simulation-relevant item, emit one `B-*` row with:

```text
basis_id | role | source_ref | value_kind | value | unit | time_scope |
materiality | use_mode | status | confidence | route_or_revisit
```

Rules:

- `role`: bp_claim, bp_number, assumption, constraint, market_fact,
  operating_rule, decision_preference, evidence_gap, derived_metric.
- No default numbers. Missing = `status: missing`.
- Conflicting BP figures = `status: conflicting` and a `human_now` route.
- Only `usable` enters base. `conditional` needs a scenario/sensitivity route.
- Every row points to a BP section, a user statement, or an external source.
- Then run `./bin/bsim check <run> --gate basis`.
- Do not write scenarios or conclusions here.
