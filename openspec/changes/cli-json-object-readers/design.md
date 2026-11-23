# Design

## Context

`commands/calc.mjs`, `lib/research.mjs#readJson`, and `lib/case-export.mjs#importCase` still used raw `JSON.parse`, so `null` JSON parsed cleanly and crashed on subsequent property reads (`.derived`, `.results`, `.run_id`).

## Goals / Non-Goals

- Goals: switch all three readers to `readJsonObject` / `parseJsonObject` while preserving missing-file errors (`missing <file>`) and existing `invalid case manifest` / `archive state.json is not valid JSON` prefixes.
- Non-Goals: no change to `calc` formula logic or `research` schema validation.

## Decisions

- Use `readJsonObject` in `commands/calc.mjs` and `lib/research.mjs`, and `parseJsonObject` in `lib/case-export.mjs` (which parses in-memory tar entry buffers).

## Alternatives

- `none: readJsonObject and parseJsonObject are the single object-JSON readers`.

## Risks / Trade-offs

- Low risk: valid object JSON passes identically.

## Migration Plan

- None required.
