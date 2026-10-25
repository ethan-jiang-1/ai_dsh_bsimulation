# Design

## Context

`run-gates` owns six gate requirements after batches 1 and 2. Two phase
acceptance gates remain in `run-protocol`; this batch moves them and closes the
card.

## Goals / Non-Goals

- Goal: every gate requirement in `run-gates`; `run-protocol` keeps phases,
  state, and the single writer.
- Non-goal: changing any gate behavior or artifact.

## Decisions

- **Verbatim move.** Text and scenarios unchanged.
- **Close on batch 3.** `openspec archive --close` closes the card after the
  three changes exist.

## Alternatives

- **Leave the plan/brief gates in `run-protocol`.** Rejected: the split would stay
  half-done, which is worse than not starting.
- **Move them into `candidate-plan`/`decision-brief` instead.** Rejected: both are
  phase acceptance gates; the gate capability is their owner.

## Risks / Trade-offs

- **Risk:** the card closes with a missing change. **Mitigation:** `--close`
  checks that all three named changes exist.
- **Risk:** trace drift. **Mitigation:** the trace test runs in `pnpm test`.

## Migration Plan

`openspec archive` applies the delta; no code or data migration.
