# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-275` | a brief scalar carries a line break (and other gate defects) | the page renders as clean and the break injects a heading | `tests/lib/delivery/pack.e2e.mjs :: a brief the gate rejects renders as degraded, never as a clean page` |

## Context

`renderDecisionPack` trusted `readBrief`'s shape check; `line()` interpolated raw values.

## Goals / Non-Goals

- Goals: a folded/broken scalar degrades the page and never injects structure.
- Non-Goals: making the pack a second brief gate (the brief gate already exists); changing the page fields.

## Decisions

- Only `validateBrief` errors matching `single line` degrade the page: they are the injection class. Other defects keep rendering as before, so the page stays a delivery view rather than a duplicate gate.
- `line()` folds CR/LF and strips a leading block marker from every value, so even a non-degraded page cannot start structure.

## Alternatives

- Degrading on every validation error: rejected — the pack fixtures are deliberately minimal, and a delivery page that disappears on an empty owner is worse than the field it omits.

## Risks / Trade-offs

- A brief with an empty owner still renders (as before); the brief gate is the authority for that.

## Migration Plan

- None.
