# Design

## Context

Every capability describes what must be rejected; only `run-protocol` describes a
completed run. The asymmetry is not theoretical: `acceptance-satisfiable` had to
add the close scenario before anyone noticed the terminal step could never run.

Each proposed success scenario already has a keyless test:

| Scenario | Proving test |
|---|---|
| a filled Basis passes | `tests/lib/run.test.mjs` "a filled Basis and a real D-* claim pass their gates" |
| a filled driver tree and matrix pass | `tests/lib/scenario.test.mjs` "filled driver tree and scenario matrix pass" |
| three structured verdicts pass | `tests/lib/artifact-gates.test.mjs` "panel gate requires top strengths and must-answer questions" |
| a complete FINAL passes | `tests/lib/artifact-gates.test.mjs` "final gate requires the open gaps section" |

## Goals / Non-Goals

- Goal: each capability names at least one accepted artifact.
- Goal: the scenarios describe behavior that already exists and is tested.
- Non-goal: judging whether a Basis row is *true*, a FINAL is *good*, or a panel
  is *independent*. Those stay human review.

## Decisions

1. **Add scenarios, do not add requirements.** A new requirement would imply new
   behavior; the behavior exists and the gap is prose.
2. **Copy every existing scenario in each MODIFIED block.** `openspec validate`
   refuses a MODIFIED block that drops a scenario, which keeps failure paths
   intact.
3. **Name the proving test in the change, not in the spec.** The spec states
   observable behavior; the mapping lives where it can be reviewed once.

## Alternatives

- Add an `## Acceptance` index mapping every requirement to a test. Rejected: a
  second list to maintain; it would drift on renames and need its own gate.
- Rewrite the specs in a success-only style. Rejected: the failure scenarios are
  the stronger half of this contract.

## Risks / Trade-offs

- A success scenario is a promise; if a gate tightens later, the scenario and its
  test must move together. The doc↔code tests cover the gate list, not this map.
- The scenarios say "passes the gate", not "the content is correct". That limit
  is deliberate and named in `docs/evaluation.md`.

## Migration Plan

1. Add four delta specs; run `openspec validate --all --strict`.
2. Confirm each named test still passes.
3. Archive; the merged specs gain one scenario each.
