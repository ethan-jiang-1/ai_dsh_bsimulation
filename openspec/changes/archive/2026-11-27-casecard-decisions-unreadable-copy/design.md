# Design: casecard-decisions-unreadable-copy

## Context

`readCase` (`packages/bizsim-pack/src/cockpit/cases.mjs`) populates `row.error = 'decisions/DECISIONS.md: ...'` when `state.json` parses cleanly but `pendingHitl` throws reading `decisions/DECISIONS.md`. `CaseCard` previously mapped every non-empty `row.error` to `cases.unreadableHint`, which names `state.json`.

## Goals / Non-Goals

- **Goal**: Display localized `decisions/DECISIONS.md` guidance when `row.error` starts with `decisions/DECISIONS.md:` while keeping `state.json` guidance for `state.json` failures.
- **Non-Goal**: Do not alter `/bizsim/cases` JSON schema or break existing `cases.unreadableHint` assertions.

## Decisions

Add `'cases.unreadableDecisionsHint'` in both `zh` and `en` dictionaries and branch on `/^decisions\/DECISIONS\.md:/i.test(String(row.error))` in `CaseCard` (`packages/bizsim-pack/src/client/surfaces/cases.mjs`).

## Alternatives

Parameterizing `cases.unreadableHint` with `{file}` would alter an existing key tested directly against literal text in `reachability.spec.mjs`; adding a sibling dictionary key preserves full backwards compatibility.

## Risks / Trade-offs

- None; any non-`DECISIONS.md` `row.error` safely falls back to `cases.unreadableHint`.
