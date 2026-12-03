# Design

## Context

- Owners: `openspec/methods/bug-fix.md`, `docs/engineering/testing.md`, `openspec/schemas/bizsim/templates/tasks.md`.
- Evidence: `BUG-354` (`consistency.mjs` green on broken projections), `BUG-336` (invalid zstd poison test), and `BUG-337..360` audit in `_backlog/research/2026-12-02-prevention-odds/2026-12-02-wave-evidence.md`.

## Goals / Non-Goals

- Goal: Make probe independence (`known-bad` committed fixture), AC completeness (`X and Y` instead of blind-spot hiding `X or Y`), and honest `未执行的检查` reporting mechanically citable in review without adding new CI gates.
- Non-Goal: Do not wire `probes/e2e/consistency.mjs` into CI or touch `packages/bizsim-pack/src/`.

## Decisions

- Place probe-evidence and AC-conjunction review checks directly in `openspec/methods/bug-fix.md` Step 8 and `docs/engineering/testing.md` (anti-blindspot section), and clarify the `未执行的检查:` template prompt in `openspec/schemas/bizsim/templates/tasks.md`.

## Alternatives

- Write a prose-regex AST gate rejecting `"or"` in ACs: rejected because natural English/Chinese prose uses `"or"` legitimately; human/subagent review against explicit method criteria avoids false-positive gate churn.

## Risks / Trade-offs

- Relies on review discipline for semantic AC checks; `family-oracle-pilot` immediately tests the `known-bad` probe fixture pattern in practice.

## Migration Plan

- none
