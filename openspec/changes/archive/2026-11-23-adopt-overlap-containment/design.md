# Design

## Context

`withCaseMove` in `case-ops.mjs` already implements bidirectional overlap rejection (`insidePath(resolvedSource, resolvedTarget)` and `insidePath(resolvedTarget, resolvedSource)`) gated by `checkOverlap: true`. `migrate-case` already passes `checkOverlap: true`, while `adopt.mjs` omitted it.

## Goals / Non-Goals

- Goals: enable `checkOverlap: true` in `adopt.mjs`'s `withCaseMove` options.
- Non-Goals: no changes to `withCaseMove` kernel or `adopt` home-confinement checks.

## Decisions

- Pass `checkOverlap: true` in `adopt.mjs` `withCaseMove(...)`.

## Alternatives

- `none: withCaseMove already owns checkOverlap`.

## Risks / Trade-offs

- Low risk: non-overlapping `adopt` paths are unaffected.

## Migration Plan

- None required.
