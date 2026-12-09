# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-687 | H1 card offers `rerun` | decide rejects the option | `preset-instruction-truth.spec.ts` :: the Lead persona offers only the H1 options review_route accepts |
| BUG-688 | method library names | 8 methods resolve nowhere | :: every method named by the method library is a shipped skill |
| BUG-689 | research plan path | approve/plan reject the documented draft | :: the intake skill documents an approvable research plan |
| BUG-690 | stress_test roster | no validator child, pev/trace red | :: the stress_test roster carries the validator child its gates require |
| BUG-691 | basis enums unstated | `usable` used as use_mode | :: the basis skill states the closed materiality and use_mode enums |
| BUG-692 | PEV-C lane calls subagent | tool not mounted | :: the PEV-C lane uses the fixed validator tool |
| BUG-693 | candidate_selection phase | reconfirmation treated illegal | :: candidate_selection is legal at reviewed and candidates |
| BUG-694 | candidates offered everywhere | route cannot advance | :: the synthesize skill restricts the candidate route to decision_review |

## Context

- Checked rejected: `R-030`, `R-046`.
- Owners: the presets/skills and the case scaffold; the suite pins them.
- Constraint: `carrier-consistency` checks command/skill existence, not option
  sets or method names, so the drift had no detector.

## Goals / Non-Goals

- Goals: model-visible instructions match the CLI/gates/tool face; one suite
  resolves the names.
- Non-Goals: changing the CLI or gate vocabulary.

## Decisions

- **Fix the instruction, not the vocabulary.** `rerun` is a CLI verb and
  `candidates` is decision_review-only; the persona and skills now say so.
- **Resolve method names against the shipped skills.** The library is rewritten to
  the eleven real skills and the test derives the list from the filesystem.
- **State the closed enums where the agent writes them.** The basis skill carries
  the materiality/use_mode/status sets.

## Alternatives

- Adding a `rerun` option to `review_route`: rejected (rerun is not a route).
- Keeping the old method names and adding alias skills: rejected (dead names).
- Promote to openspec/rejected/: no (local carrier decisions)

## Risks / Trade-offs

- **The persona text is longer**, so the resident-prompt byte ceiling moves; the
  preset test asserts the ceiling and passes with the new text.
