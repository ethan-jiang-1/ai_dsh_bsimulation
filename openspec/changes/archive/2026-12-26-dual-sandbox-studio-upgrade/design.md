# Design

## Context

- Touched DSH plugin plane(s): deterministic software plane (`shared/contracts.ts`, `shared/methods/multi-period-cashflow.ts`, `lib/iteration-diff.ts`, `lib/methods/*`, `cockpit/{studio,routes}.ts`, `client/**`, `specimens/cafe-payback/*`).
- Checked rejected: R-001 (read-only `vendor/dsh/`), R-015 (zero `preset.patch.yml` edits), R-032, R-033 (no silent unit conversion), R-037, R-038 (read-only projection & shared isomorphic engine), R-042 (bilingual dictionaries + `--dsw-*` tokens), R-049 (`2` capabilities, `3` MOD requirements).

## Goals / Non-Goals

- Goals: expose `conditional_refs`, `model.scenarios[]`, `subagent_session_id`, `iterationDiff`, and `posture` read-only; upgrade `WhatIfLab` with scenario preset pills; upgrade `CashflowLab` with risk badges, interactive SVG readout, profitable-yet-cash-strained insight, `basis_refs`/`conditional_refs` chips, honest `payback_kind` display, and conditional AR-days slider; render `IterationDiffCard` at `iteration >= 2`; upgrade `cafe-payback` v13 links.
- Non-Goals: editing `vendor/dsh/` or `preset.patch.yml`, adding a second read-only cashflow specimen, or mutating case files from client controls.

## Decisions

- **Single shared DTOs**: `lib/iteration-diff.ts` re-exports diff types from `shared/contracts.ts` so host and browser stay shadow-free and satisfy `verify-client-domain-graph`.
- **Safe `subagent_session_id`**: matches unique exact/token lens from `preloadedSubagents` / `listChildSubagents` / `state.subagents`; strictly `null` when `session_id === null` (including `cafe-payback`) or ambiguous.
- **Honest `CashflowLab` payback & conditional AR slider**: branches directly on `summary.payback_kind` (`'positive_from_start'` never renders "Not reached"); 4th `arDaysDelta` slider mounts only when active strategy has `ar_days > 0` or `ap_days > 0`.
- **Zero-dependency SVG interactivity**: click/hover/focus/keyboard arrow inspection of per-period cashflow rows using theme tokens (`--dsw-*`).

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | unchanged | unchanged | ready & specimen render preset pills, cash risk badges, SVG readout, honest `payback_kind`, conditional AR slider, `IterationDiffCard` (`iter >= 2`); legacy/missing degrade cleanly | unchanged | strictly read-only, zero file writes |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| Existing `openResource` + `subagentChatAddress` | `@deepseek-ai/dsh-client-ui-primitives` / host `sessionQuery.traceSession` | `openResource` stays optional; `routes.ts` degrades cleanly if `sessionQuery` absent |

- [x] Failure & degraded error paths (unreadable state, missing prior `basis/`, ambiguous child session) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (stateless read-only pure derivation)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (verified via `pnpm test:page`)
- [x] Keyboard Enter / Escape focus retention verified on interactive period readout

## Alternatives

- Render preset pills only when `run_schema_version >= 13`: rejected because `v12` cases with declared `scenarios[]` (like `cafe-payback`) also benefit immediately without schema migration.
- Promote to openspec/rejected/: no (reuses existing R-001, R-015, R-032, R-033, R-037, R-038, R-042, R-049)

## Risks / Trade-offs

- Keeping `cafe-payback` at `run_schema_version: 12` preserves existing v12 test expectations while populating and validating v13 link fields against simulated v13 `crossCheckBrief`.

## Migration Plan

none
