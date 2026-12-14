# Proposal: dsh-native-reanchor-breaker-and-session-query

## Why

1. `dsh-agent-instructions` does not track `bash`-driven updates (`bsim advance`) to `CURRENT.md`, leaving long-session Lead turns stale after compaction (`openspec/triggers.md` `T-012`) unless re-anchored via `ctx.systemPrompt.context(...)` (`required: true`, `interpolate: false`).
2. DSH `dsh-repeat-tool-reminder` advises only on exact-same arguments and never blocks, while `dsh-tool-bash` non-zero exits arrive with `isError: false`. Mutating `tools/post-execute` payloads violates `R-006`, whereas unreset blocking causes deadlocks.
3. Online `detail=process` in `src/cockpit/routes.ts` falls back directly to disk scanning (`listChildSubagents`) instead of preferring live+persisted lineage from `ctx.sessionQuery.traceSession()`.

## 可观察断言

- 入口: DSH Web/AgentLoop Lead turn over an active case + `/bizsim/projection?detail=process`
- 看到: Bound `lead` receives `<= 250 B` `[BizSim Case Anchor]` reflecting `bsim advance` and compaction replacement without static `sections` drift; 3 same-code policy denials or 4 non-readonly `bash` non-zero exits block with `BIZSIM_RETRY_CIRCUIT_BREAKER` and reset immediately on `read`/`edit`/`turn/start`/`state.json` change; online `detail=process` surfaces `ctx.sessionQuery.traceSession()` descendants with bounded fallback
- 反例: Breaking `required: true`, skipping `detectShellExitFailure`, omitting `read`/`state.json` reset, or throwing in `traceSession()` without fallback must fail the new host/cockpit/evidence suites

## What Changes

- Add `RETRY_CIRCUIT_BREAKER: 'BIZSIM_RETRY_CIRCUIT_BREAKER'` to `packages/bizsim-pack/src/shared/contracts.ts`
- Add `packages/bizsim-pack/src/host/case-anchor.ts` (`installCaseAnchor`) and `packages/bizsim-pack/src/host/retry-breaker.ts` (`installRetryCircuitBreaker`), wired in `packages/bizsim-pack/src/index.ts` and exported helper alignment in `trace-log.ts`
- Update `packages/bizsim-pack/src/cockpit/process.ts` (`preloadedSubagents`) and `packages/bizsim-pack/src/cockpit/routes.ts` (`ctx.sessionQuery.traceSession()` with `1500ms` timeout and bounded fallback)
- Add `tests/lib/host/host-reanchor-and-breaker.spec.ts`, cockpit process/route tests, 2 `/compact` eval slices (`21 -> 23`), `$0` `dsh-llm-mock-server` recovery test in `tests/evidence/`, close `T-012` in `openspec/triggers.md`, and update `docs/reference/spec-trace.md` + `README.md` registries
- 明确不做：editing `vendor/dsh/`, mutating tool results in `tools/post-execute` (`R-006`), writing state files from host hooks (`R-019`), or reimplementing `dsh-repeat-tool-reminder` / `goal-round-driver`

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-boundary`: add DSH-native Lead case anchor (`T-012`) and non-mutating observe+guard retry circuit breaker (`R-006`)
- `cockpit/projection`: prefer live `ctx.sessionQuery.traceSession()` descendants in online `detail=process` with bounded fallback

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/host/case-anchor.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/README.md`, `tests/lib/README.md`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/evidence/reanchor-and-breaker-recovery.e2e.ts`, `probes/eval/cases/`, `probes/eval/run.ts`, `tests/checks/eval/eval-runner.test.ts`, `openspec/triggers.md`, `docs/reference/spec-trace.md`
- Compatibility: `buildProcessDetail(runDir, state, options)` stays synchronous; `BizSimHost` runtime exports remain `{ name, Config, apply }`
- Acceptance: all spec/e2e/evidence/checks/client suites + `verify --strict-warnings` + `probe:eval -- --self-check` pass and `T-012` closes

## Decomposition

- source_issue: `2026-12-14-dsh-native-reanchor-breaker-and-session-query`
- change_count: 1
- this_change: dsh-native-reanchor-breaker-and-session-query
- carried_issues: none
- why_this_many: single cohesive host/cockpit change wiring DSH-native prompt context, non-mutating guard/observer, and sessionQuery projection
- not_split_because: reanchor (`T-012`), retry breaker (`R-006`), and live sessionQuery projection share the `src/index.ts` plugin boundary and host regression proof
- landing_order: 3/4

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/` + `packages/bizsim-pack/src/cockpit/`
- seam: protocol
- bounded question: how to re-anchor Lead post-advance/compaction, curb varied-arg retry loops without mutating tool results (`R-006`), and prefer `ctx.sessionQuery` in online Cockpit process detail without breaking sync CLI callers
- adjacent contracts: `platform/host-boundary`, `cockpit/projection`
- evidence seam: real Cordis `SystemPrompt` + `RuntimeContextProjection` + `ToolsService` (`tests/lib/host/host-reanchor-and-breaker.spec.ts`), Cockpit route tests, and `$0` `dsh-llm-mock-server` `AgentLoop` replay (`tests/evidence/`)
- not in scope: `vendor/dsh/` edits, client UI components, mutant expansion / `baseline-guard` (Phase 4)
- triggered policies: openspec/policies/simple-reliable-control.md, openspec/triggers.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/case-anchor.ts` / `packages/bizsim-pack/src/host/retry-breaker.ts` / `packages/bizsim-pack/src/cockpit/routes.ts`
- discovery entry: `packages/bizsim-pack/src/index.ts`
- earliest capture layer: `tests/lib/host/host-reanchor-and-breaker.spec.ts`
