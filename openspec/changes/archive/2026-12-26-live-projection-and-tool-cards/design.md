# Design

## Context

- Touched DSH plugin plane(s): deterministic software plane (`shared/contracts.ts`, `cockpit/projection.ts`, `client/**`).
- Checked rejected: R-001 (read-only `vendor/dsh/`), R-037 (strictly read-only projection), R-042 (bilingual dictionaries, `--dsw-*` tokens, raw gate codes kept inside `<details className="bsim-tech">`), R-049 (`2` capabilities, `4` MOD requirements).

## Goals / Non-Goals

- Goals: emit `reliability.validation` hook/finding counts without extra reads; enrich `BizSimToolCard` and `ExpertToolCard` without extra fetches or streaming flicker; add 1-line self-heal & breaker summary above `<details>` in `process.tsx`; organize `BriefPulse` into 3 clear stages.
- Non-Goals: changing `routes.ts`, duplicating `breaker` under `reliability.breaker`, touching `brief.tsx` binding loop below line 214, or implementing clean export (Change 2/2).

## Decisions

- **Zero extra disk reads or fetches**: `parseValidateMetrics` reads the same `VALIDATE.md` string already loaded by `selectLatestPevLane`; `ExpertToolCard` reads passive projection cache (`usePassiveProjection`); `process.tsx` reads top-level `ProjectionData.breaker`.
- **Degrade metrics cleanly**: absent `## Hook results` yields `null`; empty `## Findings` table yields `{ critical: 0, major: 0, minor: 0 }`; absent `## Findings` yields `null`; grammar errors degrade metrics to `null` without losing `verdict`.
- **`R-042` hygiene**: `process.tsx` shows plain-language self-heal count (only gates ending in `PASS`) and breaker kind/gate outside `<details>`, keeping raw `breaker.signature` and gate codes inside `<details className="bsim-tech">`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| live / ready / not_ready / blocked / error | unchanged | 3-stage `BriefPulse` (`facts`/`check`/`next`) with optional hooks pill | unchanged | 1-line self-heal + breaker notice above folded `<details className="bsim-tech">` | strictly read-only |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| Existing `tool.call.toolview` & passive projection store | `usePassiveProjection` / `store[cacheKey]?.data` | zero extra HTTP fetch on streaming tool cards |

- [x] Failure & degraded error paths (absent/malformed `VALIDATE.md`, missing `hints[]`) degrade cleanly without throwing
- [x] Rapid streaming lifecycle transitions guarded with fixed-height `.bsim-expert-skeleton` (zero flicker)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (verified via `pnpm test:page`)
- [x] Keyboard Enter / Escape disclosure retention preserved on `<details className="bsim-tech">`

## Alternatives

- Fetch `detail=process` per tool card: rejected because it multiplies HTTP traffic during live streaming; passive cache gives zero-fetch updates.
- Promote to openspec/rejected/: no (reuses existing R-001, R-037, R-042, R-049)

## Risks / Trade-offs

- None; live DSH visual verification (`pnpm test:page:dsh`) runs at Issue `06` closeout (Change 2/2).

## Migration Plan

none
