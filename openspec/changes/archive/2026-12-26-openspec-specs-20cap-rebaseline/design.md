# Design

## Context

- Plane: governance / OpenSpec spec taxonomy (zero runtime plane edits).
- Checked rejected: R-048 (5-domain nested taxonomy & controlled-rebaseline rule), R-049 (change cardinality & single-change envelope), R-058 (vocabulary & compact `CHARTER.md`).
- Active triggers checked: `T-028` (fired: `platform/host-boundary` at 22/25 requirements with 15 spec-touching commits since 2026-11-30; `cockpit/ui` at 18/25 requirements / 28.4 KB with 16 spec-touching commits since 2026-11-30).
- Preconditions met: `openspec/changes/` cleared to 0 active changes after archiving `ingest-coverage-contract` (`b9e09a30`), and archive hot window GC'd (`f6d0d229`).

## Goals / Non-Goals

- Goals:
  1. Rebalance `openspec/specs/` from 17 capabilities (179 reqs) to 20 capabilities (164 reqs) with zero dropped observable behaviors or scenarios, putting every capability at `<= 13/25`.
  2. Relocate the 4 misplaced requirements to their true owners (`platform/deployment` #14, `artifacts/basis` #9, `run/gates` #14, `run/protocol` #18).
  3. Encode 3 anti-rot rules in `openspec/CAPABILITIES.md` so future changes consolidate toggles via `MODIFIED` and respect the 18-requirement soft audit cue and expansion anchors.
  4. Sync `docs/reference/spec-trace.md`, `CHARTER.md`, `docs/architecture/`, `openspec/rejected/`, `openspec/changes/archive/STATUS.md`, and 6 `待落地` backlog issue cards.
- Non-Goals:
  - Zero edits under `packages/bizsim-pack/` or `vendor/dsh/`.
  - No new top-level domains (5 domains remain frozen per `R-048`).
  - No speculative empty capability directories (`run/ingest`, `agent/evaluation`).

## Decisions

### Complete `KEEP` / `MOVE` / `FOLD` Mapping (`17 → 20` capabilities, `179 → 164` requirements)

| Old Capability (reqs) | Action | New Capability (reqs) | Exact Mapping |
|---|---|---|---|
| `platform/host-boundary` (22) | SPLIT + FOLD | `platform/host-boundary` (10) | KEEP 8 static/boot reqs (public packages, pinned submodule, effective dir, session bind, default workspace, `ctx.logger`, Loader contract, credentials). FOLD 6 `cordis.patch.yml` defaults + `platform/deployment` #14 into 2 requirements (business defaults; chrome/code/office/team/brand/CUA purification). |
| `platform/host-boundary` (runtime 8) + `artifacts/basis` #9 | MOVE + FOLD | `platform/host-runtime` (8, NEW) | MOVE `ctx.bizsim`, typed tools, `bizsim_enter_case`, `ctx.tools.guard()` (folding `artifacts/basis` #9 restricted shell fence as a scenario), `bizsim:case-anchor`, retry breaker, present receipt, zero approval cards. |
| `platform/deployment` (14) | MOVE out #14 | `platform/deployment` (13) | Relocate #14 (23 chrome rows) to `platform/host-boundary`. |
| `platform/distribution` (8) | KEEP | `platform/distribution` (8) | Unchanged. |
| `cockpit/projection` (14) | FOLD | `cockpit/projection` (13) | Fold #12 (metadata-only intake import) into #9 (`Host intake import route stages external sources into a workspace inbox`); update Purpose refs. |
| `cockpit/ui` (18) | SPLIT + DELETE | `cockpit/workspace-ui` (7, NEW) | Client lifecycle, DSH primitives/brand/responsive, bilingual dictionary, Cases hub, session binding/viewer/new-case entry, sync freshness & `deriveCaseSituation()`, Quickstart/guide/specimen entry. |
| `cockpit/ui` (18) | SPLIT + DELETE | `cockpit/live-ui` (5, NEW) | Ambient conversation slots, 5-stage progress strip, Live Expert Room, typed `tool.call.toolview` cards, adaptive Brief pulse / chrome dedup. |
| `cockpit/ui` (18) | SPLIT + DELETE | `cockpit/decision-ui` (6, NEW) | Unified right-sidebar tab, Decision view & brief cues, 6-section Decision Desk & `composerSeat`, evidence/deliverable link refusals, Decision Studio & `WhatIfLab`, `CashflowLab` via `STUDIO_LABS`. |
| `run/protocol` (18) | FOLD + MOVE out #18 | `run/protocol` (12) | KEEP 8; FOLD #5+#10, #7+#8, #6+#9+#11, #12+#13 into 4 cohesive requirements; MOVE #18 (case move writer lock) into `run/lifecycle` #7. |
| `run/lifecycle` (11) | FOLD in `run/protocol` #18 | `run/lifecycle` (11) | Fold writer-lock contract and 2 scenarios from `run/protocol` #18 into `Archive, restore, and purge are explicit real-directory operations`. |
| `run/gates` (14) | MOVE out #14 | `run/gates` (13) | Move `Simulation methods register isomorphically and declare case method in v12 state` to `artifacts/scenarios`. |
| `run/evidence` (8) · `run/legacy` (5) | KEEP | `run/evidence` (8) · `run/legacy` (5) | Unchanged. |
| `artifacts/basis` (9) | MOVE out #9 | `artifacts/basis` (8) | Relocate `A restricted run fences the shell` into `platform/host-runtime`. |
| `artifacts/scenarios` (5) | MOVE in `run/gates` #14 | `artifacts/scenarios` (6) | Receive `Simulation methods register isomorphically and declare case method in v12 state`. |
| `artifacts/decision-brief` (12) | UPDATE Purpose | `artifacts/decision-brief` (12) | Replace `(cockpit/ui)` with `(cockpit/decision-ui)` in Purpose. |
| `artifacts/expert-panel` (3) · `assessment` (2) · `candidate-plan` (1) | KEEP | same (3 · 2 · 1) | Unchanged (1:1 artifact gate owners). |
| `agent/orchestration` (15) | FOLD | `agent/orchestration` (13) | Fold #10 into #1 (`Shipped carriers stay aligned with phase and gate contracts`) and #6 into #2 (`Role presets declare isolated tool faces, ordering, and localized framing`). |

## Alternatives

- **In-place consolidation only (keep 17 paths)**: Rejected — leaves `cockpit/ui` at 18/25 and 28.4 KB with 6 more UI changes arriving immediately, forcing another structural churn within weeks.
- **2-way split of `cockpit/ui` (`workspace-ui` + `decision-ui`)**: Rejected — couples real-time conversation/expert-room/ToolView churn (`06` 2/3) with Decision Desk/WhatIf/Cashflow/Export (`05`, `06` 1/3, `06` 3/3), whereas the 3-way user-journey split aligns 1:1 with the client codebase and keeps every upcoming change within `<= 2` capabilities (`R-049`).
- Promote to openspec/rejected/: no (reuses existing `R-048` 5-domain nested taxonomy and controlled-rebaseline process)

## Risks / Trade-offs

- Historical archive entries continue referencing old paths (`platform/host-boundary` runtime reqs, `cockpit/ui`); `removedRequirementErrors` safely skips retired paths and `docs-links` respects `everTracked` for frozen archives.
- `CHARTER.md` stays at 133/135 lines; canonical docs omit static inventory numbers (`doc-contract.spec.ts`).

## Migration Plan

Atomic single-commit rewrite of `openspec/specs/`, `openspec/CAPABILITIES.md`, `docs/reference/spec-trace.md`, doc/rejected links, `STATUS.md`, and 6 `待落地` issue cards. Zero data, schema, or runtime migrations.
