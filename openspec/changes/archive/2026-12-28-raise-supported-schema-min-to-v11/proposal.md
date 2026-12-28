# Proposal: raise-supported-schema-min-to-v11

## Why

Waves 1–4 settled four-axis orthogonal schema governance, lifecycle write safety, unified artifact schema registry validation, and read-only Cockpit de-noising while preserving all 6 valuable historical `v11` cases in place. Under the approved Pre-MVP sliding-window policy and `T-028`, `SUPPORTED_SCHEMA_MIN` now advances from `7` to `11` (`v11..v14`), retiring `v7..v10` from the supported compatibility window. Simultaneously, `checks/gates/openspec.ts` `supportedSchemaMin()` currently inspects `compat.ts` (which does not declare `SUPPORTED_SCHEMA_MIN`) and silently falls back to `7`, masking dead schema prose in main specs.

## 可观察断言

- 入口: `checkAgentPack`, `mutateState`, `bsim accept-pack`, `bsim migrate-case`, `buildProjection`, `pnpm openspec:check`
- 看到: `SUPPORTED_SCHEMA_MIN === 11`（`v11..v14`）；`v7..v10` 在写入口与兼容门禁 fail-closed 并只读投影为 `incompatible`；`v11..v14` 保持受支持且零改盘；`supportedSchemaMin()` 读取 `state.ts` 真源并返回 `11`；`run/legacy` 清除 4 条 `v7`/`v8` 条目
- 反例: 将 `SUPPORTED_SCHEMA_MIN` 改回 `7` 时，`tests/lib/run/schema-corpus.spec.ts` 与 `tests/contracts/doc-contract.spec.ts` 立即变红（`FALSIFIER_EXIT=1`）

## What Changes

- Raise `SUPPORTED_SCHEMA_MIN` from `7` to `11` in `packages/bizsim-pack/src/lib/state.ts`.
- Fix `supportedSchemaMin()` in `checks/gates/openspec.ts` to read `packages/bizsim-pack/src/lib/state.ts` first (keeping `compat.ts` as fallback).
- Update `docs/architecture/data-and-storage.md`, `docs/architecture/run-state.md`, `openspec/rejected/run.md` (`R-028`), `openspec/CAPABILITIES.md` (`run/legacy`), and `docs/reference/spec-trace.md` to `v11..v14` and remove the 4 retired `v7`/`v8` proof rows.
- Remove the 4 retired `v7`/`v8` requirements from `run/legacy` (retaining unversioned legacy compatibility) and update `run/protocol` to reflect `SUPPORTED_SCHEMA_MIN = 11`.
- Update schema corpus, dirty-home, and in-window compatibility test suites cleanly while keeping frozen disk fixtures untouched.
- 明确不做：不原地改盘 `runtime/default-bsim-workspace/runs/`、不修改 `tests/fixtures/legacy-homes/v7-case` 或 `tests/fixtures/schema-corpus/v7` 磁盘内容、不修改 `vendor/dsh/`、不新增第 33 道门禁。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/protocol`: advance `SUPPORTED_SCHEMA_MIN` from `7` to `11` (`v11..v14`), failing closed on retired schemas below `v11` in compatibility gates and mutators while preserving read-only `incompatible` projection and `v11..v14` support.
- `run/legacy`: remove the 4 retired `v7`/`v8` requirements while retaining unversioned legacy run compatibility.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.ts`, `checks/gates/openspec.ts`, `docs/architecture/data-and-storage.md`, `docs/architecture/run-state.md`, `openspec/rejected/run.md`, `openspec/CAPABILITIES.md`, `docs/reference/spec-trace.md`, `openspec/specs/run/{protocol,legacy}/spec.md`
- Compatibility: `v11..v14` runs (including all 6 real `v11` cases) remain fully supported with zero disk mutation; `v7..v10` are retired below `SUPPORTED_SCHEMA_MIN = 11`.
- Acceptance: `tests/lib/run/schema-corpus.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/cli/cross-consumer-dirty-home.e2e.ts`, and `pnpm verify:closeout`.

## Decomposition

- source_issue: `2026-12-28-raise-supported-schema-min-to-v11`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: single protected `T-028` sliding-window retirement spanning 2 capabilities (`run/protocol`, `run/legacy`; 1 MODIFIED + 4 REMOVED = 5 delta blocks)
- not_split_because: constant, gate source-of-truth, main specs, docs, and test assertions must move atomically
- landing_order: 1. `raise-supported-schema-min-to-v11`

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/state.ts` & `checks/gates/openspec.ts`
- seam: protocol
- bounded question: Which schemas stay in the supported compatibility window and how do retired schemas fail closed without mutating disk?
- adjacent contracts: `run/protocol`, `run/legacy`
- evidence seam: `tests/lib/run/schema-corpus.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/cli/cross-consumer-dirty-home.e2e.ts`
- not in scope: `runtime/default-bsim-workspace/runs/` writes, frozen fixture disk edits, `vendor/dsh/`
- triggered policies: none

## Approval

- decision: approved
- approver: human: bowhead
- date: 2026-12-28
- conditions: preserve all 6 real `v11` cases read-only with zero disk mutation; keep `tests/fixtures/legacy-homes/v7-case` and `tests/fixtures/schema-corpus/v7` untouched on disk; no edits to `vendor/dsh/`
- rejected_impact: R-028 (updates supported range from `v7..v14` to `v11..v14`; keeps zero silent in-place migration)
- reason: User explicitly approved the Pre-MVP sliding-window schema retirement (preserve `v11` cases, raise `SUPPORTED_SCHEMA_MIN` from `7` to `11` under `T-028`) in `_backlog/research/2026-12-28-output-schema-compat-and-legacy-audit/README.md`.

## Routing

- class: protected
- single home: `packages/bizsim-pack/src/lib/state.ts`
- discovery entry: `checks/gates/openspec.ts` (`supportedSchemaMin`)
- earliest capture layer: `tests/lib/run/schema-corpus.spec.ts`
