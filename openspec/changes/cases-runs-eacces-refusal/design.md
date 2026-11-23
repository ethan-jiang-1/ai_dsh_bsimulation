# Design

## Context

`readRunSetEntries(runsDir)` in `workspace.mjs` already returns `[]` when `runsDir` does not exist and throws on `EACCES` or `ENOTDIR`. `casesRoute` in `routes.mjs` already wraps `readCases(payload.paths)` in `try/catch` and responds `400`. `readWorkspace` in `cockpit/cases.mjs` had a leftover blanket `catch` around `readRunSetEntries(runsDir)` that turned `EACCES` into `{ isWorkspace: false, runs: [] }`.

## Goals / Non-Goals

- Goals: remove the blanket `try/catch` around `readRunSetEntries(runsDir)` in `readWorkspace` so `EACCES` propagates to `readCases` and `casesRoute`.
- Non-Goals: no change to `readCase` per-bundle row degradation or missing `runs/` behavior.

## Decisions

- Direct call `const entries = readRunSetEntries(runsDir);` in `readWorkspace`.

## Alternatives

- `none: readRunSetEntries already handles absent runs/ and casesRoute already handles thrown refusals`.

## Risks / Trade-offs

- Low risk: existing `readRunSetEntries` returns `[]` for missing `runs/` without throwing.

## Migration Plan

- None required.
