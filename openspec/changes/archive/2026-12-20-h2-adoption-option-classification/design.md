# Design

## Context

- Checked rejected: R-023 (H2 is a human decision; the adoption guard is not optional), R-029 (adoption of an open critical guard is blocked); no new rejected route.
- This change repairs the option text classifier in `checkpointAskDecision`; other host-guard changes remain in their own contract-family changes.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-819 | H2 adopt option with `value: '1'` or label `Adopt (no revision needed)` | adoption guard bypass on option synonyms | `tests/hitl/round1-host-guard-boundary.spec.ts` :: H2 adopt option value and label synonyms still run the adoption guard |

## Goals / Non-Goals

- Goal: any option that offers adoption (by value, protocol option or label) runs `adoptionGuardsRejection`.
- Non-Goal: changing adoption guard criteria or H2 phase transition rules.

## Decisions

1. **Offer detection (`BUG-819`)**: `questionOffersAdopt` inspects `value`/`protocol_option` and then the label; a non-empty value no longer short-circuits the label check.
2. **Text classification (`BUG-819`)**: before the revise/revision regex, neutralise the literal `no revision needed` phrase so an `Adopt (no revision needed)` label classifies as adopt.

## Alternatives

- Promote to openspec/rejected/: no (this restores the existing H2 adoption-guard contract)
- Alternative not chosen: requiring option value to literally equal `adopt`; the user-facing label is the actual offered choice and must not be silently classified away.

## Risks / Trade-offs

- Options containing both adopt and revision wording may classify as non-adopt by design; only the explicitly negated `no revision needed` phrasing is neutralised.

## Migration Plan

none
