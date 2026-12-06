# Design

## Context

- Plane: deterministic software plane (browser client UI headline formatting)
- Checked rejected: `R-037` (read-only projection contract preserved), `R-042` (bilingual `cases.pendingQuestion` copy, raw `run.id` kept on hover `title`), `R-043` (`rolldown` bundle), `R-046` (browser-free 66-plugin & real-React SSR tests).

## Goals / Non-Goals

- Goal: Delete 3 duplicated ad-hoc `p.run.question || p.run.id` fallbacks in `CockpitHub`, `ambient.mjs`, and `DecisionView`, handing commercial headline formatting to the single shared helper `client/cases.mjs::caseQuestion(t, p.run.question)`.
- Non-Goal: Changing `cockpit/projection.mjs` (`run.question: null`) or altering `SessionRowHover` (`tab.title + run.id` contract tested in `cockpit-surface.spec.mjs`).

## Decisions

- Enhanced `client/cases.mjs::caseQuestion(t, question)` to trim whitespace-only strings before checking `'(H0 pending)'`.
- Wired `CockpitHub` (with `SurfaceHeader` `levelTitle`), `ambient.mjs::caseHeadline` (`SessionHeaderChip`, `CaseProgressDock` readonly & active, `DeliverableTurnCard`), and `decision-studio.mjs::decisionDocument` to `caseQuestion(t, p.run.question)` while keeping `title={p.run.id}` on every element for audit hover tooltips.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `H0` pending (`run.question === null`) | `立项待确认` / `Framing pending` (`title=slug`) | `CockpitHub` header shows `立项待确认` (`title=slug`) | Topbar shows `决策台 · 立项待确认` (`title=slug`) | unchanged | `CaseProgressDock` & `SessionHeaderChip` show `立项待确认` (`title=slug`) |
| Confirmed question | `run.question` (`title=slug`) | `run.question` (`title=slug`) | `run.question` (`title=slug`) | unchanged | `run.question` (`title=slug`) |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-locale` (`zh`/`en`) + `@deepseek-ai/dsh-client-ui-primitives` | `ctx.locale.bind('bizsim')('cases.pendingQuestion')` | Bilingual `cases.pendingQuestion` resolves symmetrically in `zh` (`立项待确认`) and `en` (`Framing pending`) |

- [x] Failure & degraded error paths (null/whitespace/pending question and missing `p.run`) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (pure deterministic string formatting)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (concise commercial label with existing `text-overflow: ellipsis`)
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Returning localized `'立项待确认'` directly from `cockpit/projection.mjs`: rejected because the host projection endpoint is locale-neutral and already tested by `cockpit.e2e.mjs` to emit `null` when H0 is pending; localization belongs in the client's bilingual dictionary.
- Promote to openspec/rejected/: no (local client fallback convergence; `R-042` already owns bilingual copy discipline)

## Risks / Trade-offs

- None; hover `title` continues to expose internal `run.id` for debugging and auditability.

## Migration Plan

none
