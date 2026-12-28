# Design

## Context

- Touched DSH plugin plane: deterministic software plane (`src/cockpit/**` and `src/client/**` + optional `arDaysDeltaStrategyId` in `shared/methods/multi-period-cashflow.ts`). Zero `vendor/dsh/` or preset/skill changes.
- Checked rejected: R-028 (zero disk edits on historical runs), R-037 (read-only projections, draft-only lab), R-039 (unified intake entry intact), R-042 (bilingual dictionary 1:1 parity, `--dsw-*` tokens).

## Goals / Non-Goals

- Goals: eliminate false red alerts on historical closed `v11` runs, silence `compatible_drift` on terminal runs, render distinct `superseded` state, fix dead subagent links, show first-rerun diff (`iteration >= 1`), scope `CashflowLab` AR slider to selected strategy, fix error misattribution / English leaks / `other` panel count / orphaned export bullets.
- Non-Goals: changing `v14` post-publish tamper detection, changing `POST /bizsim/run-settings` HTTP `500`, raising `SUPPORTED_SCHEMA_MIN` (`T-028` final change).

## Decisions

1. **Terminal & historical `process.ts` semantics**:
   - Pass `runDir` to `aggregateGates` / `markCoveredGates`, use `effectiveStateSchemaVersion(runDir, state) ?? 0`, and delete `check:trace` when `target === 'closed'`.
   - In `stageOf`, check `phase.id === 'closed' && (accepted_working_view | closed_unpublished) && isHistoricalSchema` (`version < RUN_SCHEMA_VERSION`) before `blockedByGate`. Current `v14` retains `blockedByGate` priority.
   - In `exceptionOf`, skip `pev.verdict === 'fail'` on `closed` or `superseded` runs.
2. **Terminal `pack_compat` & `superseded` visuals**:
   - In `projection-enrichment.ts`, set `recoverable: false` for `compatible_drift` on terminal runs and omit it from `blockers[]`. Keep `incompatible` visible.
   - In `dossier-sections.tsx`, hide `compatible_drift` banner on terminal runs, render `dossier.publishStatus.superseded` when `p.run?.status === 'superseded'`, localize `research.status`, `latestVerdict`, `simulation.method`, `pack_compat.status`, and `'unknown'`.
   - Add `.bsim-dot--superseded, .bsim-dot--idle` to `surface.css`; map `'superseded'` cleanly in `LiveStepStrip`.
3. **Studio & client accuracy**:
   - `studio.ts`: filter `subagents` to `s.available === true` in `matchSubagentForLens`.
   - `iteration-diff-card.tsx`: change `iteration < 2` to `iteration < 1` and render `tr(t, 'studio.iterDiffBasisUnavailable')` when `!diff.basis.available`.
   - `multi-period-cashflow.ts` + `cashflow-lab.tsx`: add optional `arDaysDeltaStrategyId` to `CashflowLevers` so `CashflowLab` applies `arDaysDelta` only to the active strategy.
   - `cases.ts`: route non-`state.json` artifact prefixes (`basis/`, `research/`, `panel/`, `assessment/`) to `cases.unreadableArtifactHint`.
   - `brief.tsx` & `dossier-sections.tsx`: filter `gateFileNames`/`gateArtifactList` to real filename-like tokens (falling back cleanly to generic label instead of raw English sentences).
   - `trust-proof.ts` & `dictionaries-{zh,en}.ts`: normalize `-`/spaces to `_` in `canonicalSeatLabel` and add missing `seat.*` entries with 1:1 bilingual parity.
   - `charts.tsx`: count `bucket === 'other'` in `PanelSpectrumMatrix`.
   - `clean-export.ts`: drop orphaned empty bullet markers (`-` / `*`) left after stripping digest lines.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| historical closed `v11` / `superseded` / artifact-error | non-`state.json` error uses artifact hint | no false `compatible_drift` banner or raw English error sentence | `IterationDiffCard` from `iter >= 1`; dead subagents hidden; AR slider scoped | historical closed shows `done` with no false gate/PEV exception; `superseded` gray dot | read-only, zero writes |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `--dsw-*` tokens & `DshStateDot` | `surface.css`, `primitives.tsx` | existing `.bsim-dot--*` styling only; zero vendor edits |

- [x] Failure & degraded error paths verified without unhandled rejection
- [x] Rapid double-click / race concurrency untouched (read-only projections + local React state)
- [x] 390x820 + 1280x800 checked via `pnpm test:page`
- [x] Keyboard Enter / Escape focus retention untouched

## Alternatives

- Suppress `blockedByGate` on `v14` closed runs as well: rejected — breaks `cockpit-process.spec.ts:496` which guards current-schema post-publish tamper detection.
- Promote to openspec/rejected/: no (local cockpit UX and projection polish)

## Risks / Trade-offs

- `IterationDiffCard` now shows for `iteration === 1` when `diff.available` is true; check existing test `cockpit-studio.spec.ts` around line 1800 and align intentionally.

## Migration Plan

none — zero historical runs are modified on disk.
