# Simulation Basis

- basis_schema_version: 1
- context_policy: frozen_before_simulated

## Decision Frame

| frame_item | safe_summary | authority_ref |
|---|---|---|
| decision question |  |  |
| decision owner |  |  |
| time horizon |  |  |

## Basis Items

| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | route_or_revisit | frame_ref |
|---|---|---|---|---|---|---|---|---|---|---|---|---|

Every `B-*` row here is also a full `basis.json` item with the same fields. A
conflict register may be a second Markdown table, but not a second JSON schema.
A `decision_critical` row that is `missing` or `conflicting` routes `human_now`
or `hard_stop`.

## Readiness Summary

| readiness_class | basis_refs | safe_summary | route_or_revisit |
|---|---|---|---|
| decision_critical |  |  |  |

## Sources

| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |
|---|---|---|---|---|---|---|---|
| SRC-1 | bp | input/BP.md | lead | {{BP_SHA256}} | evidence_ready | internal | business plan |

## Coverage

| item | requirement | state | route |
|---|---|---|---|
