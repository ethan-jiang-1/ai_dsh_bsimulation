# Design

## Context

Plane: deterministic software plane. One ledger writer (`ledger.appendDecision`),
one state commit (`state.mutateState`), one compass renderer
(`navigation.deriveCompass`).

- Checked rejected: run (R-019 single state writer). None forbids this repair.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-768 | `frame/GOAL.md` replaced by a directory | the DEC row survives the failed decide | `tests/cli/commands.spec.ts :: a decide whose compass derivation fails leaves no decision row and no state change` |
| BUG-768 | `CURRENT.md` unwritable | same, second mechanism | `tests/cli/commands.spec.ts :: a decide whose state write is refused leaves no decision row` |

## Goals / Non-Goals

- Goal: one transaction, one derivation, and a compass that matches what the gate reads.
- Non-goal: changing the ledger format or adding a gate.

## Decisions

- **The compass is rendered from facts, not from a file view.** `deriveCompass`
  already takes `state`; it will also take the facts the commit is about to make
  (route, disposition). `structure` compares the `- Gate:` line against
  `phaseGates(state)`, so the facts must be the *committed* ones — which means the
  row is written first inside the same transaction and the compass is rendered by
  the same function with those facts, not with a synthetic ledger view.
- 明确不做：no new gate, no `structure` change unless the gate line genuinely needs
  a matching derivation.

## Alternatives

- Render the compass after the commit: excluded — the card's own test fails.
- Synthetic ledger view for the derivation: excluded — `structure` disagrees on `- Gate:`.

## Risks / Trade-offs

- A decide now refuses where it used to half-apply; operators see an error instead of
  an inconsistent ledger.

## Migration Plan

none: no artifact format moves.

## Open Questions

none

- Promote to openspec/rejected/: no (local; R-019 already carries the single-writer prohibition)
