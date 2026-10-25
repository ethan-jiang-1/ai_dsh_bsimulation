# Design

## Context

Batch 1 created `run-gates` with three requirements. Batch 2 moves the failure
ledger, the trace gate, and the publish evidence out of `run-protocol`.

## Goals / Non-Goals

- Goal: the gate capability owns failure accounting, the trace gate, and publish
  evidence.
- Non-goal: changing any gate, artifact, CLI, or test.

## Decisions

- **Verbatim move.** The text and scenarios are copied; only the owner changes.
- **Reason and Migration on each REMOVED block.**
- **Three per batch.** Six blocks is the D54 maximum.

## Alternatives

- **One change for all eight.** Rejected: sixteen blocks, twice the envelope.
- **Leave publish evidence in `run-protocol`.** Rejected: publish is a gate a
  phase must pass, not a phase transition rule.
- **Move the HITL rules too.** Rejected: they are decisions, not gate
  applicability.

## Risks / Trade-offs

- **Risk:** trace drift. **Mitigation:** the trace test and the archive commit
  move the rows.
- **Risk:** a half-split. **Mitigation:** batch 3 closes the card.

## Migration Plan

`openspec archive` applies the delta; no code or data migration.
