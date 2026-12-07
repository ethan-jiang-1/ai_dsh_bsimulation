# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-621` | Opening unlinked case from `Cases` | Uses `mode: 'bind'` instead of `'view'`, leaking blank viewer sessions and skipping instant lock | `tests/contracts/cockpit-cases-client.spec.mjs` :: `Cases always opens unlinked cases in view mode so prior blank viewers retire and composer locks immediately` |
| `BUG-622` | Unopened linked session hover & `human_review` pending HITL | `SessionRowHover` shows placeholder instead of `run.question`; raw `human_review` leaks | `tests/contracts/cockpit-client-surfaces.spec.mjs` :: `useCases passive seeding preserves run.question for SessionRowHover and hitl.human_review is localized in zh and en` |
| `BUG-623` | Readonly historical `not_ready` case | `briefNotReady` claims "Simulation in progress" contradicting readonly viewer banner | `tests/contracts/cockpit-client-surfaces.spec.mjs` :: `briefNotReady does not claim simulation is in progress when rendered in readonly mode` |
| `BUG-624` | Cases empties with lingering `selectedPath`, Escape inside section with host dialog, concurrent `openSelected` | Broken split grid on empty state, Escape leaks through host modal, stale rejection clobbers latest open | `tests/contracts/cockpit-cases-client.spec.mjs` :: `Cases clears split grid when cases empty out, honors host modal guard in section onKeyDown, and ignores stale openSelected rejections` |

## Context

- Deterministic software plane (`packages/bizsim-pack/src/client/`).
- Checked rejected: `R-001`, `R-042`.

## Goals / Non-Goals

- Goals: enforce `view: true` for all non-reused Cases opens, preserve `run.question` and localize `hitl.human_review`, keep readonly `not_ready` copy honest, and close Cases empty-state/Escape/async gaps.
- Non-Goals: changing host `retirePriorViewers` heuristics or adding new Cases views.

## Decisions

1. Pass `{ view: true }` unconditionally from `Cases.openItem`: `openCase` already checks live non-blank linked reuse first, so any newly created viewer session (linked-dead or unlinked) properly retires prior viewers and locks the composer immediately.
2. Include `question: run.question || null` in `passiveBySession` seeding and add symmetrical `hitl.human_review` entries in `ZH` and `EN`.
3. Require `!props.readonly` for `isLive` in `briefNotReady`.
4. Share `hasHostOverlay()` across both `document` and `<section onKeyDown>`, omit `bsim-cases-page--detail` from `wrapMaster`, clear `selectedPath` whenever `!workspacePending && !view.loading && !selectedItem`, and sequence `openSelected` via `openSeqRef`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| unlinked / readonly not_ready / empty Cases | opens in view mode | shows `brief.notReady` (not in-progress) | unchanged | unchanged | locks immediately, retires prior blank viewers |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-api-workspace-controller` | `archiveSession`, `workspace.json` `sessionIds` | Retiring viewers removes orphan blank sessions from workspace |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Special-casing `unlinked` on the host `enterSession` route: rejected because client `openCase` also needs `view: true` to send `candidates` and call `markViewSession(sessionId, true)` immediately before `workingDirectory` arrives.
- Promote to openspec/rejected/: no (local bug fixes)

## Risks / Trade-offs

- None; live non-blank linked sessions still reuse their existing owner session untouched.

## Migration Plan

none
