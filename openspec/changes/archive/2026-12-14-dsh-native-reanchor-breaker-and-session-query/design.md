# Design

## Context

- Touched DSH plugin planes: both deterministic software plane (`ToolsService` guard/observe, Cockpit HTTP route) and model-visible agent plane (`SystemPrompt.context()` runtime-context injection across turns/compaction).
- Checked rejected: R-001, R-006, R-008, R-015, R-016, R-019, R-022, R-037, R-054, R-059

## Goals / Non-Goals

- Goals:
  - Keep KV-Cache static `systemPrompt.sections` byte-identical while giving bound `lead` sessions a live `<= 250 B` `[BizSim Case Anchor]` refreshed via DSH `RuntimeContextProjection` on every step and compaction replacement (`T-012`).
  - Enforce a non-mutating observe+guard retry circuit breaker (`tools/result` + `ctx.tools.guard()`) honoring `R-006`, catching `bash` `isError: false` non-zero exits via `detectShellExitFailure`, exempting read-only inspection, and resetting cleanly on any success, `turn/start`, or `state.json` change.
  - Prefer `ctx.sessionQuery.traceSession()` in `/bizsim/projection?detail=process` with bounded `1500ms` timeout and transparent fallback to `listChildSubagents`, keeping `buildProcessDetail()` synchronous.
- Non-Goals:
  - Modifying `vendor/dsh/`, mutating tool results in `tools/post-execute`, writing sidecar files (`R-019`), or duplicating `dsh-repeat-tool-reminder`.

## Decisions

1. **Dynamic Case Anchor via `ctx.systemPrompt.context()`**:
   - Register inside `ctx.inject(['systemPrompt'], ...)` with `name: 'bizsim:case-anchor'`, `order: 45`, `required: true`, `interpolate: false`.
   - Resolve `agent` from `context.agent ?? context.scope`, gate strictly on `resolveCallerPreset(ctx, agent) === 'lead'` and non-null `activeLeadCaseDirOf(ctx, agent)`, read `state.json` via `readJsonObject`, and cap formatted output to `<= 250` UTF-8 bytes.
2. **Non-Mutating Retry Breaker via `tools/result` Observe + `ctx.tools.guard()`**:
   - Export `toolErrorCodeOf` and `toolErrorMessageOf` from `src/host/trace-log.ts` so classification shares one SSOT.
   - Maintain a bounded per-session state map keyed by session ID (`turn/start` & `session/disposed` hooks + `dispose()` teardown).
   - Exempt read-only inspection tools (`read`, `read_image`, `glob`, `grep`, `list_dir`, `fs_read`, `read_file`, `fs_grep`, `fs_glob`, `bizsim_state`) from incrementing and blocking; reset immediately on ANY successful call, `turn/start`, or `state.json` fingerprint (`mtimeMs:size:phase:status:iteration:revision`) change.
   - Trip `BIZSIM_RETRY_CIRCUIT_BREAKER` at `>= 3` consecutive same-code policy denials or `>= 4` consecutive same-error non-readonly failures (skipping self-emitted breaker denials so tripped state holds until a reset signal arrives).
3. **Sync-Compatible Cockpit `sessionQuery.traceSession()`**:
   - Keep `buildProcessDetail(runDir, state, options)` synchronous and add optional `preloadedSubagents?: readonly ChildSubagentSummary[]`.
   - Update `routes.ts` line 700 so `bindRoute` returns `projectionRoute(...)` instead of discarding async promises; await `traceSession` only when `detail === 'process'`, `state.session_id` is non-empty, and `hostService(ctx, 'sessionQuery')?.traceSession` exists, recursively flattening `descendants` (`origin === 'subagent'`, cap 32) and falling back with a `bizsim:cockpit` warning on error/timeout.

## Alternatives

- Rewriting `tools/post-execute` payloads to inject retry warnings or self-block markers (rejected: violates `R-006`).
- Making `buildProcessDetail()` async across CLI/Cockpit (rejected: breaks synchronous `bsim` CLI and spec helpers).
- Promote to openspec/rejected/: no (host implementation choices already governed by `R-006` and `R-019`)

## Risks / Trade-offs

- Over-eager retry blocking after user/model remediation: mitigated by resetting on any successful tool call (`read`/`bizsim_state`/`edit`), `turn/start`, or `state.json` fingerprint change.
- Async `projectionRoute` breaking existing sync Cockpit callers: mitigated by keeping non-`process` routes and missing-`sessionQuery` paths strictly synchronous, while forwarding returned Promise in `bindRoute` only when `traceSession` is present.

## Migration Plan

- none
