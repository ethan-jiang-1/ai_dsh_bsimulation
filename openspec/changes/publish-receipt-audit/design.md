# Design

## Context

`findReceiptContainmentError` in `present-receipt.mjs` already wraps `readPresentReceipts` in `try/catch` and converts `EISDIR`/`EACCES` into a `GrammarError`. However, `publishRun` called `findPresentReceipt` first without a `try/catch`, crashing before `fail(runDir, ...)` could append the `publish | FAIL` audit row to `logs/checks.md`.

## Goals / Non-Goals

- Goals: invoke `findReceiptContainmentError` before `findPresentReceipt` and wrap `findPresentReceipt` with `fail(runDir, ...)` fallback.
- Non-Goals: no change to `present-receipt.mjs` semantics or log-only publishing.

## Decisions

- Reorder `findReceiptContainmentError` ahead of `findPresentReceipt` in `publish.mjs` and guard `findPresentReceipt` with `try/catch` calling `fail`.

## Alternatives

- `none: reordering and routing through fail() is the minimal invariant fix in publishRun`.

## Risks / Trade-offs

- Low risk: existing valid receipt and log-only tests remain unchanged.

## Migration Plan

- None required.
