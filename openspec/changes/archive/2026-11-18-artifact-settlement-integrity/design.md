# Design

## Context

`checkFinal` already resolves `D-*` against the assessment register and `DEC-*` against
`decisions/DECISIONS.md`; it computes the H2 `disposition` for `outcome_kind` but lets the
human record cite any DEC. Its source map ignores the `basis` cell and the `evidence` cell.
`checkPanel` validates the brief's labels, verdict structure, and the four chair sections,
but not the brief's run binding or the chair's agreement with the verdicts.

## Goals / Non-Goals

- Goal: an aggregate names what it aggregates — the H2 decision, real basis ids, real
  evidence files, the same run, and a consensus the verdicts support.
- Goal: keep the section lists, the settlement rules, and the verdict schema.
- Non-goal: judge citation quality or the chair's prose beyond the one consistency line.
- Non-goal: change the panel's four labels or the brief's field list.

## Decisions

1. **The human record must cite the H2 row.** When a `candidate_disposition` exists at
   reviewed/validated, its `DEC-*` id must appear in `## Human decision record`; any other
   existing id is not the decision it records.
2. **The source map resolves what it names.** `B-*` refs resolve in `basis/basis.json`
   items; `SRC-*` refs resolve in `basis/sources.json`; evidence cells that look like paths
   (a token with a known extension) must exist under the case dir. A missing basis file
   makes every `B-*` unresolved, which is the honest reading.
3. **The brief is bound to the run.** `- Run:` equals `state.run_id`; an absent state is
   the record gate's problem, not the panel's.
4. **The chair agrees with the verdicts.** Unanimous verdicts require the consensus line to
   start with that verdict; a split panel requires `mixed`/`split` in the consensus and a
   non-`none` dissent. Verdict values are free strings in the schema, so the comparison is
   on the trimmed lowercase word.
5. **Fixtures become honest.** `writeFinal` cites the H2 id (read from the ledger) and
   `writePanel` writes the run's `run_id`; a fixture that had to be wrong to pass was the
   bug's camouflage.

## Alternatives

- **Require the human record's DEC to be the latest disposition only.** Same rule; the id
  comparison is simpler and testable.
- **Resolve evidence cells against the runs root.** Rejected: evidence is case-local; a
  path that leaves the case is not evidence the case carries.
- **Compare the whole chair report with the verdicts.** Rejected: only the consensus and
  dissent lines are the aggregation; conditions/unanswered are the chair's prose.

## Risks / Trade-offs

- A legitimate FINAL that quotes an older DEC in prose (outside the human record) still
  passes; the rule is the record section.
- A unanimous panel may still record dissent in prose; the gate only checks the two lines.
- The fixture correction touches several tests that relied on the wrong ids; each change is
  mechanical and the gates then assert the honest value.

## Migration Plan

No migration. Land the four regressions red, add the checks, correct the fixtures, re-cut
the artifact, run the spec lane, and archive with the cards.
