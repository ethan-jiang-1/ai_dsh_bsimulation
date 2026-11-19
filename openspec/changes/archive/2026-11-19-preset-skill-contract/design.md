# Design

## Context

The pack ships the preset patch, five skills, and the run scaffold. Gates read artifacts
and name fields/sections; the skills tell the model how to write them. Four carriers
describe the H1/H2 card contract, two of them saying H1 and H2 are one card; the spec's
"Each human checkpoint is one decision card" plus the separate-H2 scenario says each
checkpoint is one card. The panel gate's missing-brief message says "copy the template",
but `panel/` ships only `PANEL.md` and `verdict.template.json`. The synthesize skill says
keep the ASSESSMENT brief markers without naming them. The basis skill lists the Basis
Items columns but not `## Readiness Summary`. The candidate skill has no route section.

## Goals / Non-Goals

- Goal: following the shipped text produces artifacts the gates accept.
- Goal: a fresh run still has no later-phase artifact.
- Non-goal: changing a gate, a requirement, or `src/**` behavior.

## Decisions

1. **One card per checkpoint.** synthesize, OPERATIONS, and the preset say H1 records
   `review_route`, then H2 asks `candidate_disposition` on its own card (no timeout, no
   recommended tag); deliver and COMMUNICATION already agree.
2. **A `.template.md` brief.** `panel/brief.template.md` is copied into a run like the
   other `*.template.md` files, but is not the live `panel/brief.md`; the simulate skill
   names it and its labels.
3. **The literal region in the skill.** synthesize carries the exact
   `<!-- bizsim:brief:start -->`/`end` block (the writer's markers), so the ASSESSMENT
   region is writable without shipping a pre-created ASSESSMENT.md.
4. **The basis section and columns.** The skill names `## Readiness Summary` and its four
   columns next to the `Basis Items` columns.
5. **The candidate route.** candidate gains a `## Route` section naming both advances and
   the `pev` gate; synthesize names loading `candidate`.
6. **The surface and trace records.** The scaffold/preset surface snapshot is re-recorded
   and the two new spec requirements get trace rows.

## Alternatives

- **Ship a live ASSESSMENT.md.** Rejected: a fresh run must not pre-create a later-phase
  artifact (the v8 init test).
- **Ship a live brief.md.** Same reason; the `.template.md` convention already exists.
- **Change the gates' messages.** Unneeded; the carriers were wrong, not the gates.

## Risks / Trade-offs

- A carrier edit can drift from a gate again; the five content regressions pin the names.
- The `.template.md` is copied into runs; it is inert and matches the existing convention.

## Migration Plan

No migration. Land the five regressions red, edit the carriers, run the lanes, re-cut, and
archive with the cards.
