# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-721 | Unbound `lead` session on workspace with 1 unowned (`session_id: null`) case | Exposes 3 typed tools and mutates unrelated case via `allowSingle` fallback | `tests/lib/host/host-typed-tools.spec.ts :: unbound Lead session on workspace with one unowned case hides and denies BizSim typed tools` |
| BUG-722 | Read-only viewer (`mode: 'view'`) or post-restart session pointed at foreign-owned case | Exposes 3 typed tools and mutates foreign case files | `tests/lib/host/host-typed-tools.spec.ts :: read-only viewer session on foreign-owned case denies BizSim typed tools and blocks writes` |
| BUG-723 | `bizsim_calc({ write: true })` or `bsim calc` on pack-mismatched, locked, or terminal/blocked case | Overwrites `scenarios/` bypassing `assertAgentPack`, `withLock`, and terminal/blocked state guards | `tests/lib/host/host-typed-tools.spec.ts :: bizsim_calc write mode and bsim calc fail closed on pack mismatch and terminal closed/superseded cases under lock` |
| BUG-726 | `bizsim_calc({ explain_ref, write: false })` or cross-method `formula_ref + explain_ref` | Runs case calc and crashes when `timeseries.json` absent; returns `explanation: null` for `calc.runway.v1` on cashflow cases | `tests/lib/host/host-typed-tools.spec.ts :: bizsim_calc explain_ref honors explicit write:false default and resolves cross-method formula_ref explanations` |

## Context

- Host tool registration (`packages/bizsim-pack/src/host/typed-tools.ts`) currently calls `sessionDirectoryOf(ctx, agent)`, which was designed for ambient egress/HITL hooks (`allowSingle: true`, permissive over `isHostViewSession` and foreign ownership).
- Case calculation (`runCaseCalc` in `bizsim-service.ts` and `calc.ts` CLI) duplicated dispatch logic to `getNodeSimulationMethod(method).runCalc`, leaving `runCaseCalc` without `assertAgentPack`, and both paths without `withLock` or closed/blocked state rejection.
- Checked rejected: `R-014`, `R-019`, `R-020`, `R-026`, `R-028`.

## Goals / Non-Goals

- Goals:
  - Enforce `R-020` active writable owned case binding for all three Lead typed tools via one host helper `activeLeadCaseDirOf`.
  - Unify CLI `bsim calc` and `ctx.bizsim.runCaseCalc` onto one `runCaseCalculation` helper enforcing `withLock`, `assertAgentPack`, and terminal/blocked write refusal on `write: true`, while keeping `write: false` lock-free and read-only (`R-026`).
  - Honor `CALC_TOOL_PARAMETERS.properties.write.default: false` when `explain_ref` is passed (`!write`) and resolve `explain_ref` across all registered simulation methods while keeping `{ write: true, explain_ref }` working.
- Non-Goals:
  - Changing `sessionDirectoryOf` for egress/HITL listeners (`tests/lib/host/host-directory.spec.ts`).
  - Mutating `state.json` or adding new exports to `packages/bizsim-pack/src/lib/state.ts`.

## Decisions

1. **Dedicated `activeLeadCaseDirOf` in `packages/bizsim-pack/src/host/workspace.ts`**:
   - Rejects `isHostViewSession(ctx, sessionId)` (including marking dormant `mode === 'view'` enters in `enterSession`).
   - Rejects legacy `isRunDir(header.cwd)` (`R-020`).
   - Resolves via `resolveRunForSession(session, { workingDirectory: service, allowSingle: false })` so unbound single-run workspaces return `null`.
   - Verifies `sessionOwnerOf(resolved.run)` fails closed on unreadable state or foreign owner (`owner !== null && owner !== sessionId`).
2. **Single `runCaseCalculation` in `packages/bizsim-pack/src/lib/methods/run-calc.ts`**:
   - Read-only `write !== true` remains lock-free and read-only (`R-026`/`R-028`).
   - `write === true` acquires `withLock(runDir, ...)`, validates `assertAgentPack(runDir)`, refuses `state.phase === 'closed'` or `state.status` in `{accepted_working_view, closed_unpublished, superseded, blocked}`, and dispatches `getNodeSimulationMethod(method).runCalc(runDir, { write: true })`.
3. **Schema-faithful `explain_ref` & cross-method explanation lookup in `typed-tools.ts`**:
   - Trigger `mode: 'explain'` when `explainRef !== null && !write` (treats omitted `write` and explicit `write: false` identically).
   - Keep `write: true` with optional `explain_ref` running `mode: 'case'` write-back plus explanation.
   - `resolveExplainRef(service, primaryMethod, ref)` checks `primaryMethod` first, then scans `service.listMethods()` deterministically.

## Alternatives

- Promote to openspec/rejected/: no (reuses existing `R-014`, `R-019`, `R-020`, `R-026`, `R-028` guardrails)
- Tightening `sessionDirectoryOf` globally instead of adding `activeLeadCaseDirOf`: rejected because ambient egress/HITL hooks legitimately resolve a single-run workspace before `workingDirectory` is bound (`tests/lib/host/host-directory.spec.ts`).

## Risks / Trade-offs

- Existing fixtures in `tests/lib/host/host-typed-tools.spec.ts` that simulated active cases via legacy `{ cwd: runDir }` must migrate to `{ cwd: ws }` + `workingDirectory.set(agent, runDir)` in alignment with `R-020`.

## Migration Plan

none (tightens host typed tool and `calc` safety boundaries in place while preserving valid active-case Lead sessions).
