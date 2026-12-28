# Proposal: schema-version-and-digest-compat

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Changing `canonicalLedger` from `JSON.stringify` to `stableStringify` without bumping `basis_digest_version` broke `basis_digest` verification across all 6 historical `v11` business cases in `runtime/default-bsim-workspace/runs/`. In addition, `validateState()` rejects unknown future/retired fields before checking `isSupportedSchemaVersion()`, `runGate`/`runGates` do not refuse `> RUN_SCHEMA_VERSION`, and several readers omit `effectiveStateSchemaVersion` or pass `undefined` to `phaseGates(..., version = RUN_SCHEMA_VERSION)`, causing unversioned legacy runs to inherit `v14` gates.

## 可观察断言

- 入口: `bsim digest`, `bsim check --gate all|structure|panel`, and `GET /bizsim/projection`
- 看到: `v11` runs (`basis_digest_version: 2`) match pre-change `JSON.stringify` digests while new `v14` runs default to `basis_digest_version: 3` (`stableStringify`); `v6` and `v15+` runs report unsupported schema range (not corrupt `state.json`) and fail closed in gates; unversioned runs evaluate `v0` gate sets instead of `v14`.
- 反例: reverting `v2` in `digest.ts` to `stableStringify`, skipping the envelope-first check in `validateState`, removing the `> RUN_SCHEMA_VERSION` guard in `check.ts`, or letting `nextGate`/`projection` pass `undefined` into `phaseGates` turns `schema-corpus.spec.ts` red.

## What Changes

- Restore append-only `basis_digest_version` semantics: `v1` positional readiness + `JSON.stringify`, `v2` header-name readiness + `JSON.stringify`, and new `v3` header-name readiness + `stableStringify` as `newState()` default (updating bundled `cafe-payback` specimen to `v3`).
- Implement two-phase `state.json` validation so out-of-range (`< SUPPORTED_SCHEMA_MIN` or `> RUN_SCHEMA_VERSION`) envelopes parse without rejecting future phases, statuses, simulation methods, or digest versions, and add fail-closed `> RUN_SCHEMA_VERSION` refusal in `runGate`/`runGates` plus an unsupported-schema short-circuit in `buildProjection`.
- Unify schema-version resolution onto `effectiveStateSchemaVersion` across compass, gates, calc methods, pack export, brief modules, and rerun, passing explicit `0` (never `undefined`) for unversioned runs.
- Commit desensitized frozen schema corpus fixtures (`unversioned`, `v7`, `v11`, `v14`, `v6-retired`, `v15-future`) with regression coverage in `tests/lib/run/schema-corpus.spec.ts`.
- 明确不做：不改动 `brief`/`final`/`sources`/`what-if` 历史门禁宽松规则与 `adoptionGuardsRejection` 作用域（交由 Change 2/2 落地），不改动生命周期写动词（Wave 2），不建统一产物 Schema 注册表（Wave 3），不改动 Cockpit 过程页/UI 组件（Wave 4），不原地修改 `runtime/default-bsim-workspace/runs/`，不上调 `SUPPORTED_SCHEMA_MIN`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/basis`: Define append-only `basis_digest_version` `v1`/`v2`/`v3` semantics with `v3` as new-run default.
- `run/protocol`: Define two-phase out-of-range schema envelope handling, fail-closed `>CURRENT` gate evaluation, and canonical `RUN_RECORD.md`-aware schema resolution with `v0` unversioned fallback.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/digest.ts`, `state.ts`, `check.ts`, `navigation.ts`, `pack.ts`, `brief-core.ts`, `brief-render.ts`, `gates/structure.ts`, `gates/basis.ts`, `methods/what-if.ts`, `methods/multi-period-cashflow.ts`, `cockpit/projection.ts`, `scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/specimens/cafe-payback/*`, `tests/fixtures/schema-corpus/*`, `tests/lib/run/schema-corpus.spec.ts`.
- Compatibility: Restores bit-identical compatibility for all `v11` (`basis_digest_version: 2`) cases with zero disk edits (`R-028`); keeps `v7..v14` supported and fails closed cleanly on `<7`/`>14`.
- Acceptance: `schema-corpus.spec.ts`, `state.e2e.ts`, `sources.spec.ts`, `specimen.spec.ts`, `owner-pair-parity.spec.ts`, `module-surface.spec.ts`, `projection-v9.spec.ts`, `typecheck`, `verify:closeout`.

## Decomposition

- source_issue: `2026-12-28-schema-compat-protocol-and-gate-boundaries`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: Split along OpenSpec capability budget (<=2 capabilities/change): Change 1 establishes digest versioning, two-phase state parsing, version resolution, and frozen corpus; Change 2 lands historical gate scoping and adoption-guard deadlock fixes.
- not_split_because: Digest versioning, two-phase envelope validation, and canonical schema resolution share the same protocol boundary and corpus regression proof.
- landing_order: 1. schema-version-and-digest-compat -> 2. historical-gate-version-gating-and-adoption-guard

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/state.ts` & `packages/bizsim-pack/src/lib/digest.ts`
- seam: protocol
- bounded question: How do `basisDigest`, `readState`, gate entrypoints, and projections keep `v2` historical runs intact, introduce `v3`, fail closed on `>CURRENT` without misdiagnosing future envelopes as corrupt, and stop leaking `v14` defaults into unversioned runs?
- adjacent contracts: `artifacts/basis`, `run/protocol`, `run/gates`, `cockpit/projection`
- evidence seam: `tests/lib/run/schema-corpus.spec.ts`, `tests/lib/run/state.e2e.ts`, `tests/contracts/owner-pair-parity.spec.ts`, `tests/lib/cockpit/specimen.spec.ts`
- not in scope: Change 2 historical gate loosenings and `adoptionGuardsRejection` scoping, Wave 2 lifecycle writes, Wave 3 schema registry, Wave 4 UI/process polish, raising `SUPPORTED_SCHEMA_MIN`
- triggered policies: none

## Approval

- approver: human: bowhead
- date: 2026-12-28
- decision: approved
- conditions: Keep v7..v14 active during Wave 1; append-only basis_digest_version (restore v2 JSON.stringify, add v3 stableStringify); never mutate historical cases in place (R-028); pin frozen schema corpus regressions.
- rejected_impact: R-028

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/digest.ts` & `packages/bizsim-pack/src/lib/state.ts`
- discovery entry: `docs/reference/spec-trace.md`
- earliest capture layer: `tests/lib/run/schema-corpus.spec.ts`
