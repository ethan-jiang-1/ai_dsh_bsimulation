# Design

## Context

- Touched DSH plugin plane: deterministic software plane only (`packages/bizsim-pack/src/lib/`, `src/cockpit/projection.ts`, `scripts/bsim/commands/rerun.ts`, bundled specimen `cafe-payback`). No `vendor/dsh/` edits, no preset/skill edits, no client bundle edits.
- Checked rejected: R-019 (sole `state.json` writer unchanged), R-024 (all reads keep `caseFiles` and `document.ts`), R-028 (zero silent in-place mutation or auto-migration of historical cases; compatibility stays version-gated), R-032 (Basis remains declared inputs with append-only digest versioning).
- Existing frozen module surface: `tests/contracts/module-surface.spec.ts` pins exports of `src/lib/state.ts`; this change adds zero new exports to `state.ts`.

## Goals / Non-Goals

- Goals:
  - Restore exact pre-Dec-23 `v2` `JSON.stringify` ledger hashing while adding `v3` (`stableStringify`) as the default for new runs.
  - Let `readState` return minimal validated envelopes for out-of-range (`<7` / `>14`) `run_schema_version` without rejecting future phases, statuses, methods, or digest versions.
  - Fail closed on `> RUN_SCHEMA_VERSION` in `runGate`/`runGates` and short-circuit `buildProjection` with `pack_compat.status === 'incompatible'`.
  - Route every schema-version consumer through `effectiveStateSchemaVersion` and stop passing `undefined` into `phaseGates`.
  - Freeze desensitized corpus fixtures under `tests/fixtures/schema-corpus/`.
- Non-Goals:
  - Blocking pre-v7 single gates in `runGate` (existing legacy unit tests deliberately exercise v3–v5 single gates; `<7` remains blocked in `checkAgentPack`/`all`/`advance`/`accept-pack`/`mutateState`).
  - Modifying `brief`, `final`, `sources`, `panel`, or `what-if` gate rules (Change 2/2).
  - Raising `SUPPORTED_SCHEMA_MIN` (deferred to post-Wave-4 `T-028` retirement).

## Decisions

1. **Append-only `basis_digest_version` table (`digest.ts` + `state.ts`)**:
   - `canonicalLedger(text, version)` returns `version >= 3 ? stableStringify(payload) : JSON.stringify(payload)`.
   - `canonicalBasisText(text, version)` already branches on `version >= 2` for header-name `readiness` blanking, covering both `v2` and `v3`.
   - `newState()` emits `basis_digest_version: 3`; `validateState()` accepts `[1, 2, 3]` for supported schemas.
   - Bundled `v14` specimen `packages/bizsim-pack/specimens/cafe-payback` explicitly records `basis_digest_version: 3` with recomputed digest across its 7 references and synced brief digest/region.
2. **Two-phase `validateState()` (`state.ts`)**:
   - Phase 1 checks plain object, positive-integer `run_schema_version` (when present), and non-empty `run_id`.
   - Phase 2 skips strict current-schema enum/method/digest/field checks when `typeof state.run_schema_version === 'number' && !isSupportedSchemaVersion(state.run_schema_version)`, checking only that `agent_pack` is a record if non-null. Supported (`v7..v14`) and unversioned states run the full strict validator.
3. **Fail-closed future schema guard (`check.ts`) & projection short-circuit (`projection.ts`)**:
   - Both `runGate` and `runGates` return `unsupportedSchemaError(version)` immediately when `typeof version === 'number' && version > RUN_SCHEMA_VERSION`.
   - `buildProjection` checks `!isSupportedSchemaVersion(effectiveVersion)` right after `readState(runDir)` and returns a typed `RunProjection` with `pack_compat.status: 'incompatible'`, `recoverable: false`, `legacy: true`, `brief: null`, readable `final`, and `errors: [unsupportedSchemaError(effectiveVersion)]`.
4. **Canonical schema-version reader**:
   - Replace direct `stateSchemaVersion(state)` / raw `state.run_schema_version` uses in `navigation.ts`, `gates/structure.ts`, `gates/basis.ts`, `methods/what-if.ts`, `methods/multi-period-cashflow.ts`, `pack.ts`, `brief-core.ts`, `brief-render.ts`, `scripts/bsim/commands/rerun.ts`, and `cockpit/projection.ts` with `effectiveStateSchemaVersion(runDir, state) ?? 0` (or safe inline equivalent on partial state in `adoptionGuardsRejection`).
   - `nextGate()` uses `state.run_schema_version ?? 0` and passes explicit integer version into every `phaseGates()` call (including `framed` for `intake`).
5. **Frozen schema corpus**:
   - Add desensitized minimal bundles under `tests/fixtures/schema-corpus/{unversioned,v7,v11,v14,v6-retired,v15-future}/` asserted by `tests/lib/run/schema-corpus.spec.ts`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `validateState` two-phase envelope | unversioned enters full validation with version 0 | non-object, non-positive-integer `run_schema_version`, empty `run_id`, or non-object `agent_pack` throws | `v6` (`<7`) returns envelope without failing on retired fields; downstream compat/gates block writes | `v15+` (`>14`) returns envelope without rejecting future `phase`/`status`/`simulation`/`basis_digest_version` | stateless pure read; identical in same or fresh session | deterministic on retry; no disk mutation |
| `runGate` / `runGates` future-schema check | `null` (unversioned) runs `min_schema <= 0` gates | unreadable/corrupt `state.json` returns `{ ok: false, errors }` data | `<7` remains blocked by `pack`/`all`/`advance`/`accept-pack`/`mutateState`; pre-v7 single-gate tests stay intact | `>14` fails closed immediately with `unsupportedSchemaError(version)` (never false `PASS`) | stateless read; identical across sessions | deterministic; failing CLI `bsim check` still appends audit row (`R-026`) |
| `buildProjection` unsupported-schema short-circuit | unversioned continues normal legacy projection | corrupt `state.json` still throws to caller's read-error handler | `v6` returns `pack_compat.status: 'incompatible'`, `legacy: true`, readable `final` | `v15+` returns `pack_compat.status: 'incompatible'`, `recoverable: false`, readable `final`, `errors: [unsupportedSchemaError]` | read-only; no session dependency | idempotent on repeat GET |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `validateState` / `readState` | `caseFiles(runDir).read` containment rejects escaping symlinks before JSON parse | `ENOENT`/`EACCES`/`EISDIR` throws explicit artifact read error |
| `runGate` / `runGates` | caught via `isArtifactReadError` and returned as `{ ok: false, errors }` data | caught and returned as `{ ok: false, errors }` data without crash |

## Alternatives

- Rewriting historical `v11` runs in place to `v14` / `basis_digest_version: 3`: rejected — violates `R-028` and destroys auditability of historical cases.
- Blocking `<7` inside single-gate `runGate`: rejected here — breaks deliberate pre-v7 single-gate tests (`did-settlement`, `scenario`, `iteration-binding` mutant M11, `defensive-coverage`); `<7` is already blocked at `checkAgentPack`, `all`, `advance`, `accept-pack`, and `mutateState`, and full `v7..v10` retirement is scheduled under `T-028`.
- Adding a new exported reader helper to `state.ts`: rejected — `tests/contracts/module-surface.spec.ts` pins `state.ts`'s export list and `effectiveStateSchemaVersion` already exists.
- Promote to openspec/rejected/: no (R-028 already rejects silent in-place mutation; append-only digest versioning is positive contract)

## Risks / Trade-offs

- Changing `newState()` default to `basis_digest_version: 3` updates `cafe-payback` and `tests/lib/run/state.e2e.ts`; existing `v2` cases remain bit-identical without any migration.
- Two-phase `validateState` returns an object cast to `RunState` for unsupported schemas; callers that mutate or project unsupported schemas must check `isSupportedSchemaVersion` first (`assertAgentPackCompat`, `checkAgentPack`, `acceptPackForRun`, `runGate`/`runGates`, and `buildProjection` all do).

## Migration Plan

none — zero historical runs are modified on disk; `v11` `basis_digest_version: 2` digests immediately verify again under restored `v2` logic, and new runs start on `basis_digest_version: 3`.
