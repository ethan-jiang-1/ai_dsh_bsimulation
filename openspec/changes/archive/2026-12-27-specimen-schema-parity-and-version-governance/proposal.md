# Proposal: specimen-schema-parity-and-version-governance

## Why

The runtime run contract is now `RUN_SCHEMA_VERSION = 14` (`SUPPORTED_SCHEMA_MIN = 7`), yet the bundled read-only specimen `packages/bizsim-pack/specimens/cafe-payback` still declares `run_schema_version: 12` (even though its artifacts already carry `v13` cross-check links and `v14` provenance fields), `docs/architecture/run-state.md` and `docs/architecture/data-and-storage.md` still state `v12` / `v7..v12`, and `checks/gates/pack.ts` does not enforce that bundled specimens track `RUN_SCHEMA_VERSION` and pass `resolveBundledSpecimen`.

## 可观察断言

- 入口: `pnpm verify` (`pack` gate), `GET /bizsim/projection?specimen=cafe-payback`, `docs/architecture/run-state.md`, and `docs/architecture/data-and-storage.md`.
- 看到: `cafe-payback` declares `run_schema_version: 14` across `state.json`, `RUN_RECORD.md`, and regenerated `CURRENT.md`, passes all 14 `SPECIMEN_GATES` and `crossCheckBrief` directly with its own state, `pack` enforces specimen schema parity and gate validity using `RUN_SCHEMA_VERSION` and `resolveBundledSpecimen`, and both architecture docs state `v7..v14` plus the 4-tier asset policy and 3-layer version governance.
- 反例: Downgrading `specimens/cafe-payback/state.json` to `v12`, writing a non-null `session_id`, symlinking/removing `specimens/`, or reverting architecture docs to `v12` / `v7..v12` turns `tests/checks/gates/round8-pack-gate-truth.test.ts` or `tests/contracts/doc-contract.spec.ts` red.

## What Changes

- Extend existing `checks/gates/pack.ts` (`checkPackStatic`, zero new gate; `GATE_LIST` stays 32) to call `checkBundledSpecimens(pack, errors)`, reusing `RUN_SCHEMA_VERSION` and `resolveBundledSpecimen` to verify `specimens/` is a real readable directory with at least one valid specimen at the current `RUN_SCHEMA_VERSION`.
- Upgrade `packages/bizsim-pack/specimens/cafe-payback/{state.json,RUN_RECORD.md,CURRENT.md}` from `v12` to `v14` (`CURRENT.md` regenerated via `deriveCompass`).
- Update `tests/lib/cockpit/specimen.spec.ts` to assert `readState(SPECIMEN_DIR).run_schema_version === RUN_SCHEMA_VERSION` and run `crossCheckBrief` directly against `readState(SPECIMEN_DIR)` instead of a synthetic `v13SimState` override; update `tests/contracts/cockpit-charts-whatif.spec.ts` sample projection schema from `12` to `14`.
- Add Pass → Fail → Pass fault-injection tests in `tests/checks/gates/round8-pack-gate-truth.test.ts` covering clean pass, downgraded `v12`, non-null `session_id`, and missing/symlinked `specimens/`.
- Update `docs/architecture/run-state.md` and `docs/architecture/data-and-storage.md` from `v12` / `v7..v12` to `v14` / `v7..v14`, documenting the 4-tier asset policy, 3-layer version evolution, and honest `bsim migrate-case` boundary (`R-028`), guarded by a new assertion in `tests/contracts/doc-contract.spec.ts`.
- 明确不做：不修改 `vendor/dsh/`；不新增第 33 道门禁；不改变 `bsim migrate-case` 语义；不原地自动迁移 `tests/fixtures/legacy-homes/v7-case`、`tests/fixtures/consistency-known-bad` 或本地 gitignored `runtime/` 运行例子（`R-028`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/distribution`: Bundled read-only specimens shipped inside `packages/bizsim-pack/specimens/` must match the current `RUN_SCHEMA_VERSION` and pass `resolveBundledSpecimen` (all 14 `SPECIMEN_GATES` and `session_id: null`) under the existing `pack` gate.

## Impact

- Owner files: `checks/gates/pack.ts`, `packages/bizsim-pack/specimens/cafe-payback/state.json`, `packages/bizsim-pack/specimens/cafe-payback/RUN_RECORD.md`, `packages/bizsim-pack/specimens/cafe-payback/CURRENT.md`, `docs/architecture/run-state.md`, `docs/architecture/data-and-storage.md`
- Compatibility: Zero change to `RUN_SCHEMA_VERSION` (`14`), `SUPPORTED_SCHEMA_MIN` (`7`), historical `v7..v14` read/evaluate compatibility, or `bsim migrate-case` semantics (`R-028`).
- Acceptance: Confirmed RED on `v12` specimen under new `checkBundledSpecimens`, GREEN after upgrade + tests + doc sync, independent reviewer `APPROVED`, and full `pnpm verify:closeout`.

## Decomposition

- source_issue: `2026-12-27-specimen-schema-parity-and-version-governance`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: Single contract family (`platform/distribution` bundled specimen parity and drift prevention).
- not_split_because: Upgrading `cafe-payback`, enforcing parity in `checks/gates/pack.ts`, and aligning architecture docs must land atomically so `pack` and `doc-contract` stay green.
- landing_order: `specimen-schema-parity-and-version-governance`

## Change Focus

- primary owner: `checks/gates/pack.ts`
- seam: gate
- bounded question: Does `checkPack` reject any missing/symlinked `specimens/` directory, invalid bundled specimen, or specimen lagging `RUN_SCHEMA_VERSION`, while `cafe-payback` and architecture docs align with `v7..v14` and preserve `R-028` for legacy fixtures and `runtime/` runs?
- adjacent contracts: `packages/bizsim-pack/src/cockpit/specimen.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `docs/architecture/run-state.md`, `docs/architecture/data-and-storage.md`
- evidence seam: `tests/checks/gates/round8-pack-gate-truth.test.ts`, `tests/lib/cockpit/specimen.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`
- not in scope: `vendor/dsh/`, 33rd gate, `bsim migrate-case` semantics, legacy test fixtures, local `runtime/` runs.
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/pack.ts`
- discovery entry: `pnpm verify` (`pack` gate) and `GET /bizsim/projection?specimen=cafe-payback`
- earliest capture layer: `tests/checks/gates/round8-pack-gate-truth.test.ts`
