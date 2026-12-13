# Proposal: host-typed-tools-and-calc-hardening

## Why

The host typed tools (`bizsim_calc`, `bizsim_state`, `bizsim_check`) and deterministic `calc` entry share four fail-open / boundary bugs across session binding and calculation write-back:

1. **BUG-721**: An unbound `lead` session on a workspace containing one unowned (`session_id: null`) case resolves and executes all three BizSim typed tools through `sessionDirectoryOf`'s `allowSingle: true` fallback, mutating an unrelated case.
2. **BUG-722**: A read-only `mode: 'view'` viewer session opened via `POST /bizsim/session/enter` against a foreign-owned case (`state.session_id !== currentSessionId`) still receives Lead typed tools and can mutate foreign `scenarios/`.
3. **BUG-723**: `bizsim_calc({ write: true })` delegates directly without `assertAgentPack`, `withLock`, or terminal/blocked-state rejection, and CLI `bsim calc` also mutates `closed`/`accepted_working_view`/`superseded`/`blocked` cases without `withLock`.
4. **BUG-726**: `bizsim_calc({ explain_ref, write: false })` violates the schema's `write` default (`default: false`) by checking `args.write === undefined` instead of `!write`, and `explain_ref` fails to resolve across registered simulation methods (e.g., `calc.runway.v1` during a `multi-period-cashflow` case).

Shared contract: Lead-only host typed tools and case calculation execution enforce explicit writable non-viewer non-foreign case binding (`R-020`), canonical locked/pack-verified/non-terminal write-back (`R-019`/`R-028`), and schema-faithful cross-method `explain_ref` dispatch.

## 可观察断言

- 入口: Host plugin `ToolsService` (`ctx.tools.resolve()` / `ctx.tools.execute()`) and CLI `bsim calc <runDir>`.
- 看到: Unbound Lead sessions and read-only `mode: 'view'` / foreign-owned sessions see zero BizSim typed tools and receive `BIZSIM_TOOL_ROLE_DENIED`; `write: true` and `bsim calc` serialize under `withLock`, verify `assertAgentPack`, and refuse terminal/blocked cases; `bizsim_calc({ explain_ref, write: false })` returns `mode: 'explain'` across registered methods while preserving `{ write: true, explain_ref }` case calculation + explanation.
- 反例: Restoring `sessionDirectoryOf` fallback in `typed-tools.ts`, bypassing `withLock`/`assertAgentPack`/terminal guard in `runCaseCalculation`, or checking `args.write === undefined` drives `tests/lib/host/host-typed-tools.spec.ts` red.

## What Changes

- Add strict `activeLeadCaseDirOf(ctx, agent)` in `packages/bizsim-pack/src/host/workspace.ts` rejecting `isHostViewSession`, `allowSingle` fallback, legacy `cwd === run` headers (`R-020`), and foreign-owned runs (`state.session_id !== sessionId`), while marking dormant `mode: 'view'` enters in `enterSession` and keeping `sessionDirectoryOf` intact for egress/HITL hooks.
- Update `packages/bizsim-pack/src/host/typed-tools.ts` to bind `when`, `guard()`, and tool handlers to `activeLeadCaseDirOf`, trigger `mode: 'explain'` on `explainRef !== null && !write`, and resolve `explain_ref` across registered simulation methods.
- Extract single-owner `runCaseCalculation(runDir, { write })` in `packages/bizsim-pack/src/lib/methods/run-calc.ts` enforcing `withLock`, `assertAgentPack`, and terminal/blocked write rejection when `write: true`, and delegate both `scripts/bsim/commands/calc.ts` and `src/host/bizsim-service.ts` to it.
- Modernize legacy `{ cwd: runDir }` fixtures in `tests/lib/host/host-typed-tools.spec.ts` to `{ cwd: ws }` + `workingDirectory.set()` and add four per-bug permanent regressions.
- 明确不做: Do not alter `sessionDirectoryOf` semantics for non-tool host hooks, do not mutate `state.json` from `bizsim_calc`, and do not add exports to `src/lib/state.ts`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/host/bizsim-service.ts`, `packages/bizsim-pack/src/lib/methods/run-calc.ts`, `packages/bizsim-pack/scripts/bsim/commands/calc.ts`, `tests/lib/host/host-typed-tools.spec.ts`.
- Compatibility: Unbound Lead sessions and read-only viewers lose write-capable typed tools (`R-020`); active owned/bound Lead sessions, egress/HITL hooks, and `{ write: true, explain_ref }` preserve existing behavior.
- Acceptance: Real DSH `ToolsService` + `AgentLoop` host tests (`tests/lib/host/host-typed-tools.spec.ts`) and per-card `pnpm backlog:prove-red` RED -> GREEN for BUG-721, BUG-722, BUG-723, BUG-726.

## Decomposition

- source_issue: `BUG-721-typed-tools-unbound-single-run-leak`
- change_count: 1
- this_change: `host-typed-tools-and-calc-hardening`
- carried_issues: `BUG-722-typed-tools-readonly-viewer-mutates-foreign-case`, `BUG-723-bizsim-calc-bypasses-pack-lock-and-closed-guards`, `BUG-726-bizsim-calc-explain-ref-breaks-on-explicit-write-false`
- why_this_many: One contract family governing Lead host typed tool active-case binding and deterministic case calculation execution/explanation (`host-typed-tool-and-calc-boundary`).
- not_split_because: `typed-tools.ts`, `workspace.ts`, `bizsim-service.ts`, and `calc.ts` share the same `ToolsService` + `ctx.bizsim` execution seam and regression harness (`tests/lib/host/host-typed-tools.spec.ts`).
- landing_order: 1/2

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/typed-tools.ts`
- seam: protocol
- bounded question: How should Lead typed tools bind strictly to active writable owned cases and dispatch calculations/explanations through one locked fail-closed authority?
- adjacent contracts: `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/bizsim-service.ts`, `packages/bizsim-pack/src/lib/methods/run-calc.ts`, `packages/bizsim-pack/scripts/bsim/commands/calc.ts`
- evidence seam: Real DSH `ToolsService` + `ToolExecutionPipeline` + CLI `calc` in `tests/lib/host/host-typed-tools.spec.ts`
- not in scope: Multi-period cashflow math/unit/UI defects (handled separately in Change 2: `multi-period-cashflow-contract-hardening`)
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/typed-tools.ts`
- discovery entry: `packages/bizsim-pack/src/index.ts`
- earliest capture layer: in-process DSH `ToolsService` (`tests/lib/host/host-typed-tools.spec.ts`)
