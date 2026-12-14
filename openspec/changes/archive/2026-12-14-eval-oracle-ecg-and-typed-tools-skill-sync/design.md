# Design

## Context

- Touched planes: both (`agent/orchestration` model-visible Lead carriers + snapshot pins, and repo evaluation oracle under `probes/eval/`).
- Checked rejected: `R-014`, `R-015`, `R-018`, `R-032`, `R-033`, `R-003`, `R-048`, `R-054`.
- `packages/bizsim-pack/presets/lead/preset.patch.yml` currently measures `5717 B` (budget `<= 6200 B`, `483 B` headroom) and `assembled.json` totals must remain `<= 16500 B` (`skillCatalog <= 2200 B`).
- Note per `R-048`: `probes/` is repo observation infrastructure and is NOT codified into product `openspec/specs/`; product spec delta covers `agent/orchestration` carriers only.

## Goals / Non-Goals

- Goals:
  - Derive formula recognition in `probes/eval/oracle.ts` directly from `SHARED_FORMULAS` (`calc.*.v*`) and `CASHFLOW_METRIC_LABELS` (`cf.*.v*`).
  - Filter out errored tool calls (`call.result?.isError === true`, which `extractToolCalls` already populates via `msg.isError || data.isError || detectShellExitFailure !== null`) before populating `observedPaths`, `bashCommands`, and `ranCalc`.
  - Recognize successful non-explain `bizsim_calc` calls (`write` / `formula_ref`, rejecting pure `explain_ref` calls) as valid calc executions and expand `selfCheckOracle()` with negative control probes.
  - Guide Lead inner-loop reads/calculations/checks toward `bizsim_state`, `bizsim_calc`, and `bizsim_check` across `preset.patch.yml` (`<= 200 B` delta), 5 Lead skills, and `scaffold/AGENTS.md`, enforce `BIZSIM_TYPED_TOOL_NAMES` alignment in `carrier-consistency.spec.ts`, add 2 `bizsim_*` eval cases (`19 -> 21`), upgrade `probes/eval/run.ts` from presetless `DeepSeekHarness` (`bizsim-sdk`) to real DSH Web-host composition (`workspace/create` -> `session/create { agentPreset }` -> `POST /bizsim/session/enter`), and refresh committed snapshots (`assembled.json`, `lead-short/`, and `lead-bsim-init/workspace.expected/` including `0.6.4` release stamps).
- Non-Goals:
  - Do not change `CALC_TOOL_PARAMETERS` (`additionalProperties: true` required by DSH `json-schema.ts:221`) or alter `explain_ref` returning `{ mode: 'explain', explanation: null }`.
  - Do not relax resident preset byte ceilings (`R-015`).

## Decisions

1. **Same-source SSOT formula regex in `probes/eval/oracle.ts` (`R-018`)**:
   - Build formula ID matchers directly from `Object.keys(SHARED_FORMULAS)` (`calc.<id>.v1` family) and `Object.keys(CASHFLOW_METRIC_LABELS)` (`cf.<id>.v1` family) so any new formula in product SSOT is automatically covered and ghost formula names (`calc.cac_ltv.v1`, etc.) disappear.
2. **Errored calls & explain-only filtering in `checkExecutionConsistency()`**:
   - Keep `usedForbiddenTools` checking all called tools (so attempted forbidden calls still fail), while skipping `call.result?.isError === true` when updating `observedPaths`, `bashCommands`, and `ranCalc`.
   - Count `bizsim_calc` toward `ranCalc` only when `call.result?.isError !== true` and NOT explain-only (`isExplainOnlyBizsimCalc(call.args, call.result?.content)` checks for `explain_ref` without `formula_ref`/`write`, and checks result JSON/text for `mode: 'explain'` or `"formula_result":null` + `"outputs":[]` when no calc ran).
3. **Compact resident guidance + full inner-loop detail in on-demand skills (`R-015`)**:
   - Add one compact sentence in `presets/lead/preset.patch.yml` (`<= 200 B`, keeping `lead <= 6200 B`) noting `bizsim_state`/`bizsim_calc`/`bizsim_check` for inner-loop reads/calcs/checks vs `./bin/bsim` for mutations, and expand details inside `basis`, `simulate`, `multi-period-cashflow`, `synthesize`, `deliver` skills + `scaffold/AGENTS.md` without removing any `--gate` or `advance --to` contract tokens.
4. **Atomic snapshot refresh including pre-existing `lead-bsim-init` `0.6.3 -> 0.6.4` drift**:
   - Refresh `snapshots/surface/assembled.json` via `pnpm surface:record`, `snapshots/session/lead-short/` via `BSIM_SNAPSHOT_REFRESH=1`, and `snapshots/session/lead-bsim-init/workspace.expected/` via real `bsim init` + `normalizeWorkspaceText` (`tests/helpers/snapshot-replay.ts`), so every committed evidence fixture matches current pack `0.6.4`.

## Alternatives

- Modify `typed-tools.ts` `CALC_TOOL_PARAMETERS` or throw on unknown `explain_ref`: rejected because DSH `json-schema.ts:221` rejects schema objects on `additionalProperties` and `tests/lib/host/host-typed-tools.spec.ts` locks `explanation: null`.
- Promote to openspec/rejected/: no (`R-015`, `R-018`, `R-048` already capture the architectural rules)

## Risks / Trade-offs

- **Risk**: `snapshots/session/lead-short/` sidecar pinning triggers failures in `carrier-consistency.spec.ts` or `snapshot-scenarios.e2e.ts` if forgotten after editing `preset.patch.yml`.
  - **Mitigation**: Refresh `assembled.json`, `lead-short/`, and `lead-bsim-init/` together and verify `pnpm test:spec`, `pnpm test:e2e`, and `pnpm test:evidence`.

## Migration Plan

- none (snapshot fixtures and docs refresh atomically within this change).
