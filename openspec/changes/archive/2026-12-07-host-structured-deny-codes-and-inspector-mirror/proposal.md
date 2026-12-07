# Proposal: host-structured-deny-codes-and-inspector-mirror

## Why

DSH `0.2.2-rc.5` supports typed `PreToolDecision.info` (`ToolErrorInfo { name, code }`) on `tools/pre-execute`, propagates that metadata into settled `ToolExecutionResult.error.info` and JSONL `'tool/result'` `data.error.code`, and offers an optional `inspector.publish(topic, payload)` Cordis service for structured runtime observations. Currently:
1. All 22 deny sites in `packages/bizsim-pack/src/hitl/egress.mjs` plus the fail-closed catch in `packages/bizsim-pack/src/index.js` return plain `{ kind: 'deny', reason }`, forcing diagnostics to regex-scrape English prose instead of matching stable `BIZSIM_*` codes.
2. `packages/bizsim-pack/src/host/trace-log.mjs` writes redacted traces to `ctx.logger` without mirroring them to optional `ctx.get('inspector')?.publish` or surfacing `result.error.info.code` / `result.error.code` in `runtime.smell`.
3. `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` does not extract structured `errorCode` / `errorCodes` from v4 `'tool/result'` events or classify `BIZSIM_*` denies into structured `policy-deny` smells.

## 可观察断言

- 入口: Host `tools/pre-execute` denials (real `AgentLoop` / `ToolsService` execution via `dsh-tool-testkit`), `bizsim-host.jsonl` + optional `ctx.get('inspector').publish` observations, and `trajectory-diagnose.mjs` (`diagnoseRun` / `analyzeSession`).
- 看到: Every egress/ask/fail-closed deny carries `{ name: 'BizSimPolicyError', code: 'BIZSIM_*' }` in `PreToolDecision.info` -> `result.error.info` -> session `'tool/result'` `data.error.code` -> `bizsim-host.jsonl` (`code`) -> optional `inspector.publish` mirror (`level` + redacted fields) -> `diagnoseRun` `errorCodes` + `policy-deny` smells.
- 反例: Omit `info` on any `egress.mjs` deny or break `errorCode` propagation in `trace-log.mjs` / `trajectory-diagnose.mjs`; `tests/hitl/egress.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, and `tests/lib/evidence/trajectory-diagnose.spec.mjs` fail red immediately.

## What Changes

- Attach stable `ToolErrorInfo` (`{ name: 'BizSimPolicyError', code: 'BIZSIM_*' }`) to all 22 `kind: 'deny'` paths in `packages/bizsim-pack/src/hitl/egress.mjs` and the fail-closed `try/catch` in `packages/bizsim-pack/src/index.js`, and include `code` in `bizsim:hitl` / `bizsim:egress` deny trace payloads.
- Update `emitHostTrace` in `packages/bizsim-pack/src/host/trace-log.mjs` to fail-soft mirror redacted payloads to optional `ctx?.get?.('inspector')?.publish(topic, ...)` (without adding `inspector` to top-level `inject`), and surface `errorCode` in `detectRuntimeToolSmells` / `installRuntimeToolObserver`.
- Update `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` (`analyzeSession`, `summarizeSession`, `detectSessionSmells`) to extract `errorCode` / `errorCodes`, recognize `FS_NOT_OBSERVED` by code, and record `policy-deny` smells for `BIZSIM_*` errors.
- Add full-branch tests (`egress.spec.mjs`, `dsh-agent-loop-host.spec.mjs` with `dsh-tool-testkit`, `host-trace-log.spec.mjs`, `trajectory-diagnose.spec.mjs`) maintaining `coverage-baseline.json` limits, then settle `pnpm export-dist` and `pnpm test:mutants --record-baseline`.
- 明确不做：Zero edits to `vendor/dsh/**` (`R-001`); zero new runtime npm dependencies (`R-003`); never add `inspector` to top-level `inject` (`R-041`); never append custom events to `Session.append` (`R-006`).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/host/trace-log.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `tests/hitl/egress.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `tests/lib/evidence/trajectory-diagnose.spec.mjs`.
- Compatibility: Backward compatible with DSH `PreToolDecision` (`info` is optional on `deny`); `inspector` mirroring is strictly fail-soft via optional `ctx.get('inspector')`.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm export-dist`, and `pnpm test:mutants --record-baseline` pass cleanly.

## Decomposition

- source_issue: `2026-12-07-dsh-0-2-2-tooling-round2-hardening`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: Change 1 isolated repo-side contracts/probes/replay (zero package changes); Change 2 isolates shipped Host changes (`ToolErrorInfo` deny codes, inspector mirror, trajectory `errorCode` extraction) sharing one contract and clean `export-dist`/mutant settlement.
- not_split_because: Structured deny codes produced in `egress.mjs`/`index.js`, mirrored in `trace-log.mjs`, and consumed in `trajectory-diagnose.mjs` form a single producer->mirror->consumer contract best verified and settled together.
- landing_order: 2/2 after archived `dsh-022-round2-contracts-oracles-and-replay` (1/2).

## Change Focus

- primary owner: `packages/bizsim-pack/src/hitl/egress.mjs` & `packages/bizsim-pack/src/host/trace-log.mjs`
- seam: protocol
- bounded question: How can BizSim host egress denies, trace logging, and offline trajectory diagnosis share structured `BIZSIM_*` error identity via DSH `0.2.2` native `PreToolDecision.info` and optional `inspector.publish` without changing behavior, breaking zero-dep bounds, or increasing uncovered lines?
- adjacent contracts: `platform/host-boundary` (`openspec/specs/platform/host-boundary/spec.md`), `run/protocol`, `checks/quality/coverage-baseline.json`, `checks/mutants/run.mjs`
- evidence seam: in-process `egress.spec.mjs`, `dsh-tool-testkit` + `agent-loop-testkit` (`dsh-agent-loop-host.spec.mjs`), `host-trace-log.spec.mjs`, `trajectory-diagnose.spec.mjs`
- not in scope: Client/UI changes, `vendor/dsh/**` edits, or adding `inspector` to top-level `inject` (`R-041`).
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/hitl/egress.mjs`
- discovery entry: `openspec/specs/platform/host-boundary/spec.md`
- earliest capture layer: `tests/hitl/egress.spec.mjs` / `tests/lib/host/dsh-agent-loop-host.spec.mjs`
