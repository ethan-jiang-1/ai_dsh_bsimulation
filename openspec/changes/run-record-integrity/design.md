# Design

## Context

`structure` reads `state.json`, then checks files exist and that `CURRENT.md` mentions the
phase. `record` compares `RUN_RECORD.md` with state but returns `legacy` before that when
the state has no version. `BP.source.json` is written at init and never read again.
`assessment.checkSettlement` builds a `Map` by id, so a duplicate keeps the last row.

## Goals / Non-Goals

- Goal: a record the run wrote about itself is verified against state, not trusted.
- Goal: a genuinely legacy run (no record, no note) keeps its legacy reading.
- Non-goal: change what the compass carries or how it is generated.
- Non-goal: validate timestamps or free-text fields the contract does not fix.

## Decisions

1. **Compare compass fields by parsing the exact line.** A small `compassValue(text,
   field)` reads `- <field>: <value>` and the status check reads the parenthetical raw
   status; a substring match would let `schema: 1` satisfy `schema: 11`.
2. **The record cross-check runs regardless of the state version.** `structure` always
   calls `checkRecord`; `record` itself decides: no version + a `RUN_RECORD.md` that
   declares one is an error, no version + no declaration is legacy.
3. **A present BP note is data.** `schema` must be 1, `sha256` must equal
   `state.bp_sha256`, and `name` must be a basename (no `/` or `\`); a missing note stays
   legacy-friendly.
4. **A duplicate register id is an error, once.** `assessment` scans ids before the
   settlement loop and reports each repeated id once; the settlement map is unchanged.

## Alternatives

- **Regenerate the compass and compare bytes.** Rejected: the compass embeds ledger-derived
  facts (posture, next action) that need the same inputs; comparing the state-derived
  fields is the contract and is testable per field.
- **Treat any missing version as legacy.** Rejected: that is the downgrade hole.
- **Reject a note with any path anywhere.** Rejected: `captured_at` and `schema` are not
  paths; the three facts are the contract.

## Risks / Trade-offs

- A future compass field must be added to the comparison; the test mutates six fields and
  the helper is one line per field.
- A hand-edited compass that a user actually wants is not supported by design ("Derived
  compass. Do not edit.").
- The duplicate error fires before the settlement loop; the loop still runs, so the other
  diagnostics stay.

## Migration Plan

No migration. Land the four regressions red, add the cross-checks, re-cut the artifact,
run the spec lane, and archive with the cards.
