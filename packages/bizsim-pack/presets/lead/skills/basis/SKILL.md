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
- A `decision_critical` row that is `missing` or `conflicting` routes
  `human_now` or `hard_stop`; `needs ...` is a gap, not a routed decision.
- Every row is also a full `basis.json` item with the same fields. A conflict
  register is a Markdown convention, not a second JSON schema.
- Only `usable` enters base. `conditional` needs a scenario/sensitivity route.
- Every row points to a BP section, a user statement, or an external source.
- Computed outputs are `derived_metric` rows and need a formula plus `B-*` inputs
  in the scenario `## Derived Metrics` table.
- Then run `./bin/bsim check <run> --gate basis`.
- Do not write scenarios or conclusions here.
