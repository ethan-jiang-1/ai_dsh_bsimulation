# Proposal: openspec-specs-controlled-rebaseline

## Why

After 381 archived changes, `openspec/specs/` had grown to 13 flat directories / 327 requirements / 7,451 lines with four oversized buckets (`run-protocol` 82, `cockpit` 77, `deployment` 38, `run-gates` 37), 7 non-product internal linter/TS requirements, dead `v0..v6` run-schema clauses below `SUPPORTED_SCHEMA_MIN = 7`, stale `0.3.x` prose, internal React/CSS component names, and unclosed `T-017` / `STATUS.md` debt. Now that Phase 1 control-plane and recursive anti-drift gates are landed, executing the Controlled Rebaseline mapped in [`rebaseline-mapping.md`](../../../_backlog/research/2026-11-30-openspec-specs-truth-and-governance/rebaseline-mapping.md) rebuilds `openspec/specs/` cleanly with zero product runtime changes.

Source card: [`2026-11-30-openspec-specs-controlled-rebaseline`](../../../_backlog/issues/2026-11-30-openspec-specs-controlled-rebaseline.md).

## 可观察断言

- 入口: `openspec list --specs --json`, `openspec validate --specs --strict`, `pnpm openspec:check`, `pnpm verify:fast`, `pnpm test:spec`, and `node --test tests/lib/cockpit/retired-entry-carrier.e2e.mjs`
- 看到: 5 domains / 17 nested `<domain>/<capability>` specs (138 total requirements, max 17/cap), 17/17 strict pass, 0 main-spec health errors with `LEGACY_SPEC_RATCHET = {}`, 138/138 1:1 `spec-trace.md` proof rows, `D150` registered, `T-017` closed, `run-protocol-map.md` retired
- 反例: removing any Capability Catalog row, adding `BUG-1` / `v5+ run` / `checks/...` to any spec, or dropping a `spec-trace.md` row immediately fails `pnpm verify:fast` / `pnpm test:spec`

## What Changes

- Rebuild `openspec/specs/` from 13 flat directories (327 requirements) into 5 domains / 17 nested capabilities (138 requirements, max 17/cap): `platform/{host-boundary,distribution,deployment}`, `agent/orchestration`, `run/{protocol,lifecycle,evidence,gates,legacy}`, `artifacts/{basis,scenarios,assessment,candidate-plan,expert-panel,decision-brief}`, `cockpit/{projection,ui}`.
- Evict 7 non-product requirements (`run-gates` #20/#21/#22/#28/#29 AST lint/`strictNullChecks`/`Bug-227..247`; `run-protocol` #62/#63 internal TS conventions), purge dead `v0..v6` run-schema clauses and internal React/CSS symbols, and clear `LEGACY_SPEC_RATCHET = {}` in `checks/gates/openspec.mjs`.
- Sync all repository anchors: 17-row thin Capability Catalog in `openspec/methods/issues-to-openspec.md`, 138/138 `docs/reference/spec-trace.md`, `CHARTER.md`, `docs/reference/{decisions,decision-homes}.md` (`D150`), `openspec/triggers.md` (close `T-017`), `openspec/changes/archive/STATUS.md` (`v11`/`v7..v11`, settle `Current-spec debt`, add old→new mapping table), `docs/README.md`, `docs/distribution/*`, `docs/architecture/*`, `tools/openspec/map-guard.mjs`, and retire `run-protocol-map.md`.
- Update contract and carrier tests (`spec-trace.spec.mjs`, `authority.spec.mjs`, `engine-range-authority.spec.mjs`, `doc-contract.spec.mjs`, `retired-entry-carrier.e2e.mjs`).
- 明确不做：不修改 `packages/bizsim-pack/` 任何产品代码、提示词、技能或脚手架；不改写任何历史归档目录 `openspec/changes/archive/`；新增模型可见面契约留待 Issue 4 走标准 `delta + archive` 落地。

## Capabilities

### New Capabilities

- none: controlled rebaseline of `openspec/specs/` (`skip_specs: true`, D150; zero runtime behavior change)

### Modified Capabilities

- none: zero product runtime behavior changes; all existing external behaviors preserved losslessly under the 5-domain 17-capability nested taxonomy

## Impact

- Owner files: `openspec/specs/`, `checks/gates/openspec.mjs`, `openspec/methods/issues-to-openspec.md`, `openspec/triggers.md`, `openspec/changes/archive/STATUS.md`, `CHARTER.md`, `docs/README.md`, `docs/distribution/contract.md`, `docs/distribution/pack-conformance.md`, `docs/architecture/artifact-grammar.md`, `docs/architecture/cockpit.md`, `docs/architecture/data-and-storage.md`, `docs/architecture/overview.md`, `docs/architecture/roles-and-pev.md`, `docs/architecture/run-state.md`, `docs/architecture/simulation-method.md`, `docs/architecture/traces-and-feedback.md`, `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, `docs/reference/spec-trace.md`, `tools/openspec/map-guard.mjs`, `tests/contracts/authority.spec.mjs`, `tests/contracts/doc-contract.spec.mjs`, `tests/contracts/engine-range-authority.spec.mjs`, `tests/contracts/spec-trace.spec.mjs`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`
- Compatibility: zero product runtime or CLI compatibility impact; archived flat capability deltas stay readable and `removedRequirementErrors` safely skips paths moved/retired by D150.
- Acceptance: `openspec list --specs --json`, `openspec validate --specs --strict`, `pnpm openspec:check`, `pnpm verify:fast`, `pnpm test:checks`, `pnpm test:spec`, `node --test tests/lib/cockpit/retired-entry-carrier.e2e.mjs`.

## Decomposition

- source_issue: `2026-11-30-openspec-specs-controlled-rebaseline`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: structural taxonomy rebaseline across all capability paths, Catalog, spec-trace, anchors, and ratchet removal must land atomically so no half-flat/half-nested broken state exists
- not_split_because: spec paths, Catalog parity, spec-trace 1:1 proof rows, docs links, and zero-ratchet gate enforcement are mutually invariant
- landing_order: 1/1

## Change Focus

- primary owner: `openspec/specs/` and `docs/reference/spec-trace.md`
- seam: gate
- bounded question: how to execute a lossless, zero-runtime-change Controlled Rebaseline from 13 flat specs (327 reqs) to 5 domains / 17 nested capabilities (138 reqs) and eliminate all legacy ratchets
- adjacent contracts: `checks/gates/openspec.mjs`, `checks/gates/process.mjs`, `tests/contracts/spec-trace.spec.mjs`, `CHARTER.md`
- evidence seam: `openspec validate --specs --strict` + `tests/contracts/*.spec.mjs` + `tests/lib/cockpit/retired-entry-carrier.e2e.mjs` + `pnpm verify:fast`
- not in scope: modifying `packages/bizsim-pack/` or authoring new `agent/orchestration` requirements (Issue 4)
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface (zero runtime behavior change; does not relax any human business-decision boundary; authorized by owner and governed by D150 + independent subagent review per CHARTER §6 D114)

## Routing

- class: contract
- single home: `openspec/specs/` and `openspec/methods/issues-to-openspec.md`
- discovery entry: `openspec/methods/issues-to-openspec.md`
- earliest capture layer: `openspec validate --specs --strict` and `tests/contracts/spec-trace.spec.mjs`
