# Design

## Context

- Host boundary (`packages/bizsim-pack/src/index.ts`) already installs `ctx.bizsim` via `installBizSimService(ctx)` and resolves session run directories via `sessionDirectoryOf(ctx, agent)`.
- DSH `@deepseek-ai/dsh-core-tools` (`ToolsService`) validates every tool's parameter and output JSON Schema with `assertSupportedJsonSchema`, enforcing a closed keyword subset (`type`, `oneOf`, `properties`, `required`, `additionalProperties`, `items`, `enum`, `const`, `description`, `title`, `default`, `examples`) and lossless JSON values (no `undefined`, `NaN`, or `-0`).
- DSH `AgentPresetRegistry` registers on Cordis under service name `'agentPresets'` and exposes `composedPreset(ctx): string | undefined` (for an agent's own Cordis `agent.ctx`) and `presetForSession(session): string | null`, while `SessionHeader` carries `agentPreset?: string` and `origin?: 'subagent'`.
- Checked rejected: `R-003`, `R-006`, `R-008`, `R-014`, `R-019`, `R-026` (all active guardrails remain respected: zero new npm deps, DSH-native logging, strict host exports, Lead-only tool surface, single `state.json` writer, read-only checks)

## Goals / Non-Goals

- Goals:
  - Expose `bizsim_calc`, `bizsim_state`, and `bizsim_check` on `'tools'` (`ToolsService`) for active case `lead` sessions via `ctx.inject(['tools'], (child) => { child.effect(...) })` for startup-order safety and clean disposal.
  - Default `bizsim_calc` to read-only preview (`write: false`, `isConcurrencySafe: (args) => !isRecord(args) || args.write !== true`) and support explicit `write: true` via `ctx.bizsim.runCaseCalc(runDir, { write: true })` (writing derived `scenarios/` artifacts only, never `state.json`) plus `explain_ref` via `ctx.bizsim.explainMethod(...)`.
  - Provide strictly read-only `bizsim_state` (resolved method summary + active case status) and `bizsim_check` (`gate` selection mapped onto `GATES`, defaulting to `all`, with `parts` mapped to `NamedGateResult.name`).
  - Enforce dual `R-014` isolation via `{ when }` registration filter and monotonic `tools.guard()` returning `{ reason, info: { name: 'BizSimPolicyError', code: 'BIZSIM_TOOL_ROLE_DENIED' } }`.
  - Preserve full disposable cleanup when the plugin fiber unmounts.
- Non-Goals:
  - Integrating `dsh-ptc-runtime` or `dsh-tool-workflow` (kept deferred).
  - Adding shell/filesystem mutation powers to typed tools or touching `state.json`.
  - Modifying `presets/*/preset.patch.yml` in a way that adds tools to worker roles.

## Decisions

1. **Thin host adapter over `ctx.bizsim` (`packages/bizsim-pack/src/host/typed-tools.ts`)**:
   - Tools resolve `runDir` exclusively via `sessionDirectoryOf(ctx, exec.agent)` (throwing explicit error if null).
   - Tools resolve `BizSimHostService` from `hostService(ctx, 'bizsim')`, falling back to the host-created singleton passed into `installBizSimTypedTools(ctx, fallbackService)` when sibling property lookup isn't wired in minimal test harnesses.
   - Outputs sanitize numeric values (`Object.is(n, -0) ? 0 : n`, throwing on non-finite numbers) and avoid `undefined` keys so DSH's lossless JSON serializer accepts every response deterministically.
2. **Closed DSH JSON Schema subset**:
   - Every optional nullable output field uses `oneOf: [{ type: '...' }, { type: 'null' }]` instead of JSON Schema `type: ['string', 'null']` or unsupported keywords (`minimum`, `minLength`, `pattern`).
   - Parameter schemas validate enum gates (`GATES`) and non-empty string checks in TypeScript execute handlers if runtime strings are empty, keeping schemas strictly within DSH's allowed keyword set.
3. **Dual `R-014` enforcement**:
   - Registration option `{ when }`: resolves `callerPreset = resolveCallerPreset(ctx, activation.agent)` and `runDir = sessionDirectoryOf(ctx, activation.agent)`. Only returns `true` when `callerPreset === 'lead'` and `runDir !== null`.
   - Monotonic `tools.guard()`: inspects `guardExecution.name`; if it is one of `BIZSIM_TYPED_TOOL_NAMES`, denies with `{ reason: ..., info: { name: 'BizSimPolicyError', code: BIZSIM_ERROR_CODES.TOOL_ROLE_DENIED } }` unless `callerPreset === 'lead'` and `runDir !== null`.
   - Caller preset resolution looks up `'agentPresets'` on `agent.ctx` or host `ctx` and checks in order: `agentPresets.composedPreset(agent.ctx)` -> `agentPresets.presetForSession(agent.session)` -> `agent.session.header.agentPreset`. If `agent.session.header.origin === 'subagent'` and the resolved preset is missing or `'lead'`, it fails closed (`null`).
4. **Concurrency & write boundary**:
   - `bizsim_state` and `bizsim_check`: `isConcurrencySafe: () => true` (strictly read-only).
   - `bizsim_calc`: `isConcurrencySafe: (args) => args.write !== true`; defaults to read-only `write: false`, calling `runCaseCalc(runDir, { write: Boolean(args.write) })`.

## Alternatives

- Promote to openspec/rejected/: no (local extension following existing `R-014` Lead isolation and `R-019` state boundary)
- Exposing tools unconditionally without `when` or without `guard`: rejected because `when`-only would still permit direct invocation if a toolSet leak occurred, and `guard`-only would pollute worker and non-case model prompts with unusable schemas.
- Adopting experimental `dsh-ptc-runtime` now: rejected per `R-003`/host stability boundary until upstream stabilizes PTC outside `experimental/`.

## Risks / Trade-offs

- Snapshot session tests (`lead-short`) mount the plugin on workspaces without an active case bundle: because `when` requires `sessionDirectoryOf(ctx, agent) !== null`, non-case Lead sessions keep their exact existing `toolSchemas` snapshot without breaking baseline snapshots.
- If `ctx.tools` is absent (for example in stripped unit contexts), `installBizSimTypedTools` no-ops gracefully while registering full tools + guard whenever `ctx.tools.register` is present.

## Migration Plan

none (additive host tool surface activated automatically for case-bound `lead` sessions when `ctx.tools` is present).
