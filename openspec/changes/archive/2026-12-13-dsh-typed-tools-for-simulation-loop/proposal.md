# Proposal: dsh-typed-tools-for-simulation-loop

## Why

With the `SimulationMethod` registry and `ctx.bizsim` Cordis service in place and verified across `what-if` and `multi-period-cashflow`, the Lead's deterministic simulation inner loop still drops to ad-hoc shell invocations (`bsim calc`, `bsim status`, `bsim check`) that lack typed parameter schemas, structured JSON output rendering, and in-process `ctx.tools` guard enforcement. Registering thin host-side typed tools directly on `ctx.tools` eliminates avoidable inner-loop retries while keeping `ctx.bizsim` and `bsim` as the single calculation and `state.json` governance authority.

## 可观察断言

- 入口: Host plugin startup registers `bizsim_calc`, `bizsim_state`, and `bizsim_check` on DSH `ToolsService` (`ctx.tools`), visible in `toolSchemas` and callable inside an active case `lead` session.
- 看到: A case-bound `lead` session resolves schemas and executes read-only preview (`bizsim_calc`), controlled scenario write-back (`write: true`, preserving `state.json`), formula explanation (`explain_ref`), case state (`bizsim_state`), and gate check (`bizsim_check`) across both `what-if` and `multi-period-cashflow`; worker presets or sessions without an active case see zero BizSim tools and fail closed with `BIZSIM_TOOL_ROLE_DENIED`.
- 反例: Removing either the `when` activation filter or the monotonic `ctx.tools.guard()` lets worker or unbound sessions resolve/execute BizSim tools, driving the host typed-tool contract and tool-parity suites red.

## What Changes

- Add `BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED = 'BIZSIM_TOOL_ROLE_DENIED'` to shared contracts.
- Register three thin DSH typed tools (`bizsim_calc`, `bizsim_state`, `bizsim_check`) via `ctx.tools.register(definition, { when })` backed by `ctx.bizsim` (with fallback service construction when sibling resolution is unavailable).
- Enforce dual `R-014` isolation: `when` activation restricts schemas to `lead` + active case session directory, and monotonic `ctx.tools.guard()` denies non-`lead` callers and unbound sessions with `BIZSIM_TOOL_ROLE_DENIED`.
- Update Lead host tool parity contracts and host runtime documentation.
- 明确不做: Do not adopt `dsh-ptc-runtime` or `dsh-tool-workflow` before stable upstream support; do not add runtime npm dependencies; do not import `experimental/*`; do not allow typed tools to mutate `state.json`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-boundary`: Register `bizsim_calc`, `bizsim_state`, and `bizsim_check` on `ctx.tools` with DSH-compliant JSON Schemas, lossless JSON outputs, optional controlled `scenarios/` write-back, and dual `when` + `ctx.tools.guard()` isolation.
- `agent/orchestration`: Expose `bizsim_calc`, `bizsim_state`, and `bizsim_check` exclusively to active case `lead` sessions while isolating all worker presets.

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/host/bizsim-service.ts`, `packages/bizsim-pack/src/index.ts`.
- Compatibility: Backwards compatible with sessions that lack an active case or run non-Lead presets (no tools exposed); zero `cordis.patch.yml` schema breaks and zero external npm dependencies.
- Acceptance: Real DSH `ToolsService`, `ToolExecutionPipeline`, and `AgentLoop` host specs prove schema compliance, two-method execution, controlled `write: true` without touching `state.json`, disposal cleanup, and dual `R-014` fail-closed isolation.

## Decomposition

- source_issue: `2026-12-13-dsh-typed-tools-for-simulation-loop`
- change_count: 1
- this_change: `dsh-typed-tools-for-simulation-loop`
- carried_issues: none
- why_this_many: Single cohesive host-adapter surface binding `ctx.bizsim` to `ctx.tools` for Lead simulation loops.
- not_split_because: Tool definitions, role guards, error code constant, and host plugin registration share one `ToolsService` lifecycle and must be verified together.
- landing_order: Wave 4 of 4 (depends on Wave 2 `ctx.bizsim` and Wave 3 `multi-period-cashflow`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/typed-tools.ts`
- seam: protocol
- bounded question: How should Lead simulation inner-loop actions bind cleanly onto DSH `ToolsService` without breaking `R-014` worker isolation or `R-019` single `state.json` ownership?
- adjacent contracts: `packages/bizsim-pack/src/host/bizsim-service.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/shared/contracts.ts`
- evidence seam: Real DSH `ToolsService` + `AgentLoop` harness execution across `what-if` and `multi-period-cashflow` with fail-closed `R-014` worker probes
- not in scope: `dsh-ptc-runtime`, `dsh-tool-workflow`, worker-facing host tools, or mutating `state.json` from host tools
- triggered policies: `openspec/policies/agent-eval-and-harness.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/typed-tools.ts`
- discovery entry: `packages/bizsim-pack/src/index.ts`
- earliest capture layer: in-process DSH `ToolsService` and `AgentLoop` host specification
