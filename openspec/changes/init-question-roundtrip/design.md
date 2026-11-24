# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-276` | `--question '# Foo'` / `<!-- x -->` / indented code | RUN.md is legal but `## Decision question` is empty | `tests/cli/lifecycle.e2e.mjs :: a structural single-line question is refused or read back verbatim after H0 confirm` |

## Context

`writeRunMd` checked structure only; `assertStructuralClean` accepts a document whose section lost its body.

## Goals / Non-Goals

- Goals: refuse a structural shape; verify the round trip.
- Non-Goals: the template, `(H0 pending)` sources, legal bytes.

## Decisions

- Two checks, in order: a shape regex (leading `#`, comment, fence, four-space indent) refuses the class the grammar reinterprets; then a round-trip comparison (`sectionBody(...).trim() === question.trim()`) catches anything else.
- The corrupt-JSON message stays `must be a JSON object` so the existing adversarial contract holds.

## Alternatives

- Only the round-trip check: rejected — it compares trimmed text, so indentation loss slips through.
- Only the shape check: rejected — it would not catch a future template change.

## Risks / Trade-offs

- A question that legitimately starts with four spaces is refused; the message names the shape.

## Migration Plan

- None: existing legal cases are unaffected.
