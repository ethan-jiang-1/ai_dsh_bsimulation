# Tasks

## 1. Contract & Schema Implementation

- [x] 1.1 Write failing DSH `ToolsService` + `AgentLoop` host tests for `bizsim_calc`, `bizsim_state`, `bizsim_check`, multi-method execution, `state.json` immutability, and `R-014` dual isolation (`tests/lib/host/host-typed-tools.spec.ts` + `tests/contracts/tool-parity.spec.ts`).
- [x] 1.2 Add `BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED` (`packages/bizsim-pack/src/shared/contracts.ts`), implement `packages/bizsim-pack/src/host/typed-tools.ts`, and wire registration/disposal cleanly via `packages/bizsim-pack/src/host/bizsim-service.ts` and `packages/bizsim-pack/src/index.ts`.
- [x] 1.3 Update `packages/bizsim-pack/src/README.md`, `tests/lib/README.md`, and `checks/quality/coverage-baseline.json` to document and govern the new host tool seam.

## 2. Sighting

- [x] 2.1 Real entry: real DSH `ToolsService` + `ToolExecutionPipeline` + `AgentLoopTestHarness` executes `bizsim_calc`, `bizsim_state`, and `bizsim_check` in-process for active `what-if` and `multi-period-cashflow` cases under `lead`, while denying worker/non-case sessions.
- [x] 2.2 Falsifier: temporarily forced `isLeadActiveCase` in `packages/bizsim-pack/src/host/typed-tools.ts` to return `true`; `tests/lib/host/host-typed-tools.spec.ts` immediately failed RED (2 failed: `analyst (sess-r014-analyst) must not see bizsim_calc` and Cordis `when()` non-preset exclusion), then restored to GREEN.

## Delivery Record

- 外部行为: Case-bound `lead` sessions gain three typed host tools (`bizsim_calc`, `bizsim_state`, `bizsim_check`) backed by `ctx.bizsim` with lossless JSON schemas/outputs, while worker presets and unbound sessions remain excluded and rejected with `BIZSIM_TOOL_ROLE_DENIED`.
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/host/bizsim-service.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/README.md`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/README.md`, `tests/contracts/tool-parity.spec.ts`, `checks/quality/coverage-baseline.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / role-isolation / state-immutability / host-disposal
- 选层理由: DSH real `ToolsService` + `AgentLoop` host tests directly exercise upstream JSON Schema validation, `when` activation filtering, `ctx.tools.guard()` execution, and `ctx.bizsim` service behavior without needing live model network calls.
- 台阶: 4
- 实际跑了什么: `pnpm build:pack && pnpm typecheck && pnpm lint && pnpm dup (0 clones, 300 files) && pnpm catalog:check && pnpm test:docs (144/144) && pnpm test:coverage (303 files, 2811 tests; host 116 & client 46 PASS) && pnpm test:client:whole (6/6 files, 43/43 tests)` + pre-archive `pnpm verify --strict-warnings`
- 证据坐标: `tests/lib/host/host-typed-tools.spec.ts`, `tests/contracts/tool-parity.spec.ts`, `tests/contracts/host-exports.spec.ts`
- 先红检查: verified `tests/lib/host/host-typed-tools.spec.ts` failed RED when forcing `isLeadActiveCase` -> `true` (2 failures in R-014 worker/non-preset exclusion), then restored and confirmed 6/6 host/contract/snapshot suites (32/32 tests) GREEN before running full repository verification.
- 未执行的检查: none

## Deviation Register

- none: matches planned Wave 4 design and OpenSpec contract.
