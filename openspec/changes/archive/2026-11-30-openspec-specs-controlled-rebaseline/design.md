# Design

## Context

This change executes the Controlled Rebaseline designed in `_backlog/research/2026-11-30-openspec-specs-truth-and-governance/rebaseline-mapping.md` (D150) at a 0-active-change window immediately after Phase 1 landed recursive spec discovery and anti-drift gates. Zero files under `packages/bizsim-pack/` are touched.

## Goals / Non-Goals

- Goals:
  - Reorganize all 327 existing requirements into 5 domains / 17 nested `<domain>/<capability>` specs (138 requirements, max 17/cap, every requirement paragraph <= 500 chars for `openspec validate --specs --strict`).
  - Evict 7 non-product requirements (5 repo AST/tsc lint rules + 2 internal TS return/type conventions), dead `v0..v6` run-schema clauses, and internal React/CSS symbols.
  - Clear `LEGACY_SPEC_RATCHET = {}` in `checks/gates/openspec.mjs` so all 17 specs pass the clean `<= 25` reqs / `<= 500` lines / zero-pollution ceiling unconditionally.
  - Synchronize every repo anchor (`issues-to-openspec.md`, `spec-trace.md`, `CHARTER.md`, `decisions.md`, `decision-homes.md`, `STATUS.md`, `triggers.md`, `docs/`, contract tests) and retire `run-protocol-map.md`.
- Non-Goals:
  - Do not edit any runtime code, presets, skills, or scaffold under `packages/bizsim-pack/`.
  - Do not rewrite frozen archive history under `openspec/changes/archive/`.
  - Do not add the 2 new `agent/orchestration` requirements yet (those land via standard `delta + archive` in Issue 4).

## Decisions

1. **Five-domain 17-capability nested taxonomy (`D150`)**: `platform/`, `agent/`, `run/`, `artifacts/`, and `cockpit/` establish stable growth namespaces (`cockpit/projection` separated from `cockpit/ui`, `run/protocol` split from `run/lifecycle` and `run/evidence`, `agent/orchestration` established for DSH's model-visible plane).
2. **Controlled Rebaseline via `skip_specs: true` structural baseline**: OpenSpec has no capability-level `RENAMED`; rebuilding `openspec/specs/` cleanly at a 0-active-change window with a full old→new mapping table in `STATUS.md` and `D150` in `decisions.md` is cleaner and auditable without corrupting archive history.
3. **Zero-ratchet enforcement immediately upon landing**: deleting all entries in `LEGACY_SPEC_RATCHET` locks the clean baseline so no capability can regress above 25 requirements, 500 non-empty lines, or reintroduce pollution.

## Alternatives

- **Keep flat 13-capability paths**: rejected because flat namespaces degrade discovery as new presets/modes grow and leave `cockpit` (host projection + browser UI) and `run-protocol` (82 reqs) coupled.
- **Simulate path moves via giant delta merges**: rejected because OpenSpec lacks capability-level `RENAMED` and delta envelope caps (`<= 2` caps / `<= 6` blocks) exist precisely for daily incremental changes, not taxonomy migrations.

## Risks / Trade-offs

- [Folding 327 requirements into 138 could accidentally drop a behavioral clause or break a contract test anchor] -> Mitigation: every requirement follows the programmatically verified 327/327 `rebaseline-mapping.md` ledger, all text/contract anchors (`authority`, `engine-range-authority`, `doc-contract`, `retired-entry-carrier`, `spec-trace`) are updated and run, and an independent subagent audits the rebaseline before archive.

## Migration Plan

All live `openspec/specs/` paths move atomically in this change; historical flat paths remain frozen in `openspec/changes/archive/` with the old→new mapping table recorded in `STATUS.md` (D150). Issue 4 immediately follows using the standard `delta + archive` flow on `agent/orchestration`.
