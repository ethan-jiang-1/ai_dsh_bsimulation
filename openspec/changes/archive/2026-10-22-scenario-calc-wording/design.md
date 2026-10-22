# Design

## Context

The scenario spec names `src/lib/calc`, but the repository has no such module.
`docs/design/30` says “`src/lib/calc`, planned”, and the scenario gate checks
declared formulas and `B-*` refs rather than arithmetic. The “or an explicit
formula” clause keeps the requirement satisfiable, so this is a wording
correction, not a capability gap.

## Goals / Non-Goals

- Goal: the authority stops naming a module that does not exist.
- Goal: a keyless test catches the phantom path if it returns.
- Non-goal: implementing a calculator, changing the scenario gate, or changing
  the `derived_metric` schema.

## Decisions

1. **Correct the text, do not add an empty module.** A stub module would satisfy
   the letter and add a second lie.
2. **Keep the enforceable minimum.** `derived_metric` rows with `formula_ref`
   and `input_basis_refs` remain required; the scenario gate already checks
   formula/ref presence.
3. **Pin the correction with a contract test.** The test reads the spec and
   fails on `src/lib/calc`; it is red before the archive and green after.

## Alternatives

- **Build `src/lib/calc` now**: rejected; it is a capability change and not
  needed to remove the phantom reference.
- **Leave the “or explicit formula” escape**: rejected; the path still reads as
  a real module to a fresh agent.
- **Edit the spec directly without a change**: rejected; `openspec/specs/` is
  authority and changes go through a delta.

## Risks / Trade-offs

- If a calculator is built later, the test must be updated with that change.
  That is the point: the test records the current truth.

## Migration Plan

None; archive merges the delta.
