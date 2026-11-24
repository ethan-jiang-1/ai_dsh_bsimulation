# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-261` | `basis.json` and `## Basis Items` declare different values for one `B-*` | the gate reconciles ids only and passes | `tests/lib/gates/artifact-gates.spec.mjs :: the two Basis views must agree on every declared field` |
| `BUG-266` | a frame table or `## Coverage` repeats an id | no gate remembers the id, so the duplicate passes | `tests/lib/gates/frame-binding.spec.mjs :: a duplicated FC, SM, DP, or coverage item fails its table` |

## Context

`checkBasis` keeps a Markdown id set and a JSON id set and compares membership. `frame.mjs checkTable` and `sources.mjs checkCoverage` validate row-by-row with no memory, unlike `basis`/`sources`/`assessment` which all keep a seen-set.

## Goals / Non-Goals

- Goals: uniqueness inside every table; field agreement across the two Basis views.
- Non-Goals: `value`/`unit` (the Markdown view may carry a unit text), routing rules, id-set reconciliation.

## Decisions

- The comparison joins by `basis_id` and checks the eight *declared* fields; `value`/`unit` are excluded because the Markdown table may hold a unit text where the JSON holds a bare number.
- Uniqueness errors name the heading and the id; the first occurrence wins so the message points at the repeat.
- `checkTable` gained the set inside its existing loop so the `required`/placeholder behavior is untouched.

## Alternatives

- Comparing every column: rejected — `value`/`unit` legitimately differ in shape, and a byte comparison would fail the shipped fixtures.
- A shared table-validator module: considered, but `checkTable` and `checkCoverage` have different columns and defaults; one Set each is the smaller honest change.

## Risks / Trade-offs

- A hand-written Basis that carried a unit text only in the Markdown keeps passing (the excluded fields), by design.

## Migration Plan

- None.
