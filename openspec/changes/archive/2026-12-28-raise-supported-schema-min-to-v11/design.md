# Design

## Context

`packages/bizsim-pack/src/lib/state.ts` declares `SUPPORTED_SCHEMA_MIN = 7` and `RUN_SCHEMA_VERSION = 14`. After Waves 1–4 completed protocol hardening, lifecycle write safety, the 27-entry artifact schema registry, and Cockpit read-only polish, all 6 real historical cases sit on `v11`. Meanwhile, `checks/gates/openspec.ts:104-116` scans `packages/bizsim-pack/src/lib/compat.ts` (which re-exports helpers without defining `SUPPORTED_SCHEMA_MIN`) and silently falls back to `7`.

- Checked rejected: R-028 (updates supported range from v7..v14 to v11..v14; keeps zero silent in-place migration)

## Goals / Non-Goals

- Goals:
  - Raise `SUPPORTED_SCHEMA_MIN` from `7` to `11` so `v11..v14` is the active compatibility window and retired schemas below `v11` fail closed on compatibility gates and mutators while projecting read-only as `incompatible`.
  - Point `supportedSchemaMin()` in `checks/gates/openspec.ts` at `packages/bizsim-pack/src/lib/state.ts` first (keeping `compat.ts` as fallback).
  - Retire the 4 `v7`/`v8` requirements from `openspec/specs/run/legacy/spec.md` and matching `spec-trace.md` rows while keeping unversioned legacy compatibility intact.
  - Synchronize `docs/architecture/{data-and-storage,run-state}.md`, `openspec/rejected/run.md`, `openspec/CAPABILITIES.md`, and affected test suites.
- Non-Goals:
  - Do not delete or rewrite frozen fixtures (`tests/fixtures/legacy-homes/v7-case`, `tests/fixtures/schema-corpus/v7`) or `runtime/default-bsim-workspace/runs/`.
  - Do not remove low-level read-only `< 9` / `>= 7` helpers still exercised safely by unversioned legacy inspection or direct unit checks.
  - Do not add a 33rd verify gate.

## Decisions

1. **Single floor bump (`7 → 11`) in `state.ts`**: No duplicate constant; `describeSupportedSchemaRange()` and `isSupportedSchemaVersion()` automatically enforce `v11..v14`.
2. **True-source `supportedSchemaMin()`**: Check `packages/bizsim-pack/src/lib/state.ts` first, falling back to `compat.ts` so `openspec` gate enforces `minSchemaVersion = 11` cleanly against real code.
3. **Keep `run/legacy` alive for unversioned legacy runs**: Remove only the 4 `v7`/`v8` requirements via `## REMOVED Requirements`; do not set `retire_capabilities: true` because `Unversioned legacy runs keep filtered gates without migration` remains active.
4. **Frozen fixtures become retired proof**: Keep `v7-case` and `schema-corpus/v7` untouched on disk and assert retired fail-closed behavior (`incompatible`, refused `checkAgentPack`/`mutateState`/`accept-pack`/`migrate-case`). Migrate in-window compatibility tests to `v11` (or unversioned legacy where testing unversioned skip).

## Alternatives

- **Retire `run/legacy` entirely**: Rejected because unversioned legacy runs are explicitly still supported read-only with filtered `LEGACY` gates.
- **Keep `SUPPORTED_SCHEMA_MIN = 7` indefinitely**: Rejected under Pre-MVP sliding-window governance approved by `human: bowhead`; dead `v7..v10` obligations accumulate drift across docs, specs, and tests.
- Promote to openspec/rejected/: no (controlled T-028 floor advancement under existing R-028)

## Risks / Trade-offs

- Any test that assumed `v7..v10` passes `checkAgentPack`/`accept-pack`/`migrate-case` or repeated `mutateState` fails loudly and must be updated cleanly to `v11` or retired-rejection assertions.

## Migration Plan

none — zero historical runs or frozen fixtures are mutated on disk.
