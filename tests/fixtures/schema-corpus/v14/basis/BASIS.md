# Basis

## Readiness Summary

| class | refs | summary | route |
|---|---|---|---|
| decision_critical | B-01 | Synthetic pricing ready | verify bill |

## Basis Items

| basis_id | role | source_ref | value_kind | materiality | use_mode | status | route_or_revisit | frame_ref |
|---|---|---|---|---|---|---|---|---|
| B-01 | bp_number | SRC-1 | number | decision_critical | base | usable | check invoice |  |

## Sources

| source_id | kind | locator | owner | sha256 | readiness | sensitivity |
|---|---|---|---|---|---|---|
| SRC-1 | bp | input/BP.md | lead | ea38327dc6473e8615d411fb0d1e51146dbc4c70153d0f3e096c68826ee2765d | evidence_ready | internal |

## Coverage

| item | requirement | state | route |
|---|---|---|---|
| Monthly fee | required | available | none |
| Renewal cohort | required | missing | revisit:2027-01-15 |
