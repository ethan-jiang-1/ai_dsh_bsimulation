# Design

## Context

`forEachSessionEvent` only incremented `skipped` inside the `JSON.parse` `catch` block, assuming any non-throwing parse result was an object event with `.type`. `firstSessionEvent` also read `event.type` before verifying object shape.

## Goals / Non-Goals

- Goals: count any non-object parsed JSON line (`null`, number, string, boolean, array) in `skipped` and skip `visit(event)`; guard `firstSessionEvent` cleanly.
- Non-Goals: no change to JSONL/zstd framing or event schema beyond non-object exclusion.

## Decisions

- After `JSON.parse(line)` succeeds, check `if (!event || typeof event !== 'object' || Array.isArray(event)) { skipped += 1; continue; }`.
- Check object shape before `event.type` in `firstSessionEvent` so `null`/non-object lines do not trigger an implicit `TypeError` inside `try/catch`.

## Alternatives

- `none: explicit inline object guard matches isRecord semantics`.

## Risks / Trade-offs

- Zero risk for valid `{ ... }` JSONL logs.

## Migration Plan

- None required.
