# Design

## Context

- Touched DSH plugin plane: **deterministic software plane** (`checks/gates/pack.ts`, `packages/bizsim-pack/specimens/cafe-payback/`, docs, and tests).
- Checked rejected: `R-028` (do not silently auto-migrate legacy runs/fixtures or invent fake semantic evidence; keep `v7..v14` compatibility and honest `bsim migrate-case` copy-forward). Checked `GATE_LIST <= 32` invariant (reuse existing `pack` gate rather than adding a 33rd gate).

## Goals / Non-Goals

- Goals:
  - Keep bundled read-only specimens synchronized with `RUN_SCHEMA_VERSION` and valid under `resolveBundledSpecimen` (including `SPECIMEN_GATES` and `session_id: null`).
  - Enforce that invariant inside `checks/gates/pack.ts` (`checkPackStatic`) with zero shadow validator logic.
  - Upgrade `cafe-payback` cleanly to `v14` (updating `state.json`, `RUN_RECORD.md`, and regenerating `CURRENT.md` via `deriveCompass`).
  - Align `docs/architecture/run-state.md` and `docs/architecture/data-and-storage.md` with `SUPPORTED_SCHEMA_MIN = 7` / `RUN_SCHEMA_VERSION = 14`, the 4-tier asset policy, 3-layer version evolution, and honest `migrate-case` boundary, backed by `tests/contracts/doc-contract.spec.ts`.
- Non-Goals:
  - Do not touch `vendor/dsh/`.
  - Do not add a 33rd gate to `GATE_LIST`.
  - Do not alter `bsim migrate-case` semantics or mutate `tests/fixtures/legacy-homes/v7-case`, `tests/fixtures/consistency-known-bad`, or gitignored local `runtime/` runs.

## Decisions

1. **Reuse `RUN_SCHEMA_VERSION` and `resolveBundledSpecimen` inside `checks/gates/pack.ts`**: Add `checkBundledSpecimens(pack, errors)` called from `checkPackStatic(root)` after `presets/`. This mirrors `checks/gates/release.ts` importing `packIdentity` directly from `packages/bizsim-pack/src/lib/pack-id.ts`.
2. **Fail-closed directory checks**: Reject missing, symlinked, non-directory, unreadable, or empty `specimens/`, and ignore hidden dotfiles while checking every non-hidden directory/symlink entry via `resolveBundledSpecimen(id, { specimensRoot })` plus `res.state.run_schema_version === RUN_SCHEMA_VERSION`.
3. **Regenerate `CURRENT.md` instead of hand-editing**: Bump `run_schema_version` to `14` in `state.json` and `RUN_RECORD.md`, then regenerate `CURRENT.md` via `deriveCompass` so it matches the canonical writer output byte-for-byte.
4. **Remove synthetic `v13SimState` override**: `tests/lib/cockpit/specimen.spec.ts` asserts `readState(SPECIMEN_DIR).run_schema_version === RUN_SCHEMA_VERSION` and passes the real `readState(SPECIMEN_DIR)` straight to `crossCheckBrief`.
5. **Single doc-contract guard for schema bounds**: Add a test in `tests/contracts/doc-contract.spec.ts` importing `SUPPORTED_SCHEMA_MIN` and `RUN_SCHEMA_VERSION` directly and checking both architecture docs match `v${SUPPORTED_SCHEMA_MIN}..v${RUN_SCHEMA_VERSION}` and `RUN_SCHEMA_VERSION` without stale `v12` wording.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `checkBundledSpecimens` | `specimens/` missing or empty -> error | `state.json` corrupt or gate failure -> `resolveBundledSpecimen` returns `ok: false` -> error | `run_schema_version: 12` (< `RUN_SCHEMA_VERSION`) -> explicit version-mismatch error | `run_schema_version === RUN_SCHEMA_VERSION`, `session_id: null`, 14 gates pass -> ok | non-null `session_id` rejected by `resolveBundledSpecimen` -> error (stateless offline specimen) | pure filesystem check; fixing specimen and rerunning `checkPack` clears error |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `checkBundledSpecimens` | symlinked `specimens/` rejected directly via `lstatSync`; symlinked specimen entry or interior symlink rejected via `resolveBundledSpecimen` | `lstatSync`/`readdirSync` errors caught and pushed as `specimens/` error; unreadable `state.json` rejected by `resolveBundledSpecimen` |

## Alternatives

- **Add a 33rd gate (`specimens`)**: Rejected — violates the `GATE_LIST <= 32` budget and duplicates the pack-content verification already owned by `checks/gates/pack.ts`.
- **Auto-migrate legacy fixtures / local `runtime/` runs or make `bsim migrate-case` fabricate v13/v14 links**: Rejected — directly violates `R-028` (silent in-place mutation destroys auditability; fabricating semantic evidence breaks honesty).
- Promote to openspec/rejected/: no (reuses existing R-028 and GATE_LIST <= 32 invariant)

## Risks / Trade-offs

- Any synthetic test fixture that calls `checkPack` on a temporary pack root without `specimens/` would hit `specimens/ missing`; `tests/checks/gates/round8-pack-gate-truth.test.ts` copies the whole `packages/bizsim-pack`, so it naturally includes `specimens/`.
- Calling `runGates` inside `checkPackStatic` adds negligible local latency (1 specimen, 14 in-process gates) while catching drift before publish/CI.

## Migration Plan

none (historical `v7..v14` cases remain readable under `R-028`; `cafe-payback` is a read-only bundled specimen with `session_id: null`).
