# Design

## Context

- Touched plane: deterministic software plane (Host plugin `tools/pre-execute`, `tools/result` runtime observer, `ctx.logger` trace persistence, optional `inspector` observation channel, offline `trajectory-diagnose`).
- Conforms to: `platform/host-boundary::The host half emits and persists redacted bounded traces via ctx.logger` (preserves `bizsim-host.jsonl` persistence and redaction while adding optional read-only observation mirroring and `code` metadata).
- Checked rejected: R-001, R-003, R-006, R-008, R-016, R-041 (zero `vendor/dsh/` edits, zero npm dependencies, zero `Session.append` custom events, zero top-level `inject` additions for optional `inspector`, keeps `askTimeoutDecision` behavior unchanged).

## Goals / Non-Goals

- Goals:
  - Attach `{ name: 'BizSimPolicyError', code: 'BIZSIM_*' }` (`ToolErrorInfo`) on every `kind: 'deny'` returned by `packages/bizsim-pack/src/hitl/egress.mjs` (22 sites) and the fail-closed `try/catch` in `packages/bizsim-pack/src/index.js`.
  - Include `code` on `bizsim:hitl` (`ask.unbounded.deny`) and `bizsim:egress` (`egress.deny`) log records.
  - Mirror redacted `emitHostTrace` records to optional `ctx?.get?.('inspector')?.publish?.(topic, ...)` without letting logger style (`scoped[level]` vs `ctx.logger[level]`) or missing/throwing `inspector` interrupt logging or tool execution.
  - Propagate `errorCode` (`result.error.info.code ?? result.error.code`) through `detectRuntimeToolSmells` / `installRuntimeToolObserver` (`bizsim:runtime`) and extract `errorCode` / `errorCodes` / `policy-deny` smells + code-based `FS_NOT_OBSERVED` in `trajectory-diagnose.mjs`.
  - Cover every added branch so `checks/quality/coverage-baseline.json` passes strictly without raising `maxUncovered`, then cleanly settle `pnpm export-dist` and `pnpm test:mutants --record-baseline`.
- Non-Goals:
  - Changing which tool calls are allowed vs denied, mutating tool outputs, or introducing any dependency on `@deepseek-ai/dsh-inspector` at runtime.

## Decisions

1. **Zero-dep `denyPolicy(code, reason)` internal helper in `egress.mjs`**:
   - Keeps the exported module surface of `egress.mjs` completely unchanged (`askTimeoutDecision`, `answersWriteDecision`, `shellEgressDecision`, `webEgressDecision`).
   - Preserves mutant anchor `M48` (`if (SHELL_CHAIN.test(command)) {`) verbatim.
2. **Optional `ctx.get('inspector')` mirror via `publishInspectorMirror(ctx, topic, level, safe)`**:
   - Avoids early `return` on the scoped-logger branch in `emitHostTrace` by tracking `let logged = false`, ensuring both scoped logger and flat logger invoke `publishInspectorMirror` after logging (and even if `ctx.logger` throws, best-effort mirroring runs independently inside its own `try/catch`).
   - Sanitizes payloads via `JSON.parse(JSON.stringify({ level, ...body }))` so undefined properties or non-plain values cannot break strict `InspectorJsonValue` validation (`checks/types/dsh-host-bridge.d.ts` already verifies `(topic: string, payload: InspectorJsonValue) => void`).
3. **Trajectory `tool/result` errorCode extraction**:
   - Reads `data.error?.code` (canonical DSH `0.2.2` `SessionEvent<'tool/result'>` `error` field) with fallback to `data.error?.info?.code`, populating per-session `errorCodes` map and classifying `BIZSIM_*` errors under `smells` (`kind: 'policy-deny'`), plus detecting `FS_NOT_OBSERVED` even if text prose is rewritten.

## Alternatives

- Alternative 1 (rejected per `R-041`): Add `inspector` to top-level `inject` in `packages/bizsim-pack/src/index.js`. That breaks hosts and tests where `inspector` plugin is disabled and violates `R-041`.
- Alternative 2 (rejected per `R-006`): Write custom deny-code events into `Session.append`. DSH owns the native `'tool/result'` envelope populated from `PreToolDecision.info`, so returning `PreToolDecision.info` lets DSH persist it natively.
- Promote to openspec/rejected/: no (all rejected routes already live in R-001, R-003, R-006, R-016, R-041)

## Risks / Trade-offs

- **Coverage baseline (`checks/quality/coverage-baseline.json`)**: Adding `denyPolicy` and `publishInspectorMirror` branches adds coverable lines to files with strict `maxUncovered` (`egress.mjs: 2`, `index.js: 4`, `trace-log.mjs: 17`, `trajectory-diagnose.mjs: 30`). Mitigated by writing direct tests for every new branch in the 4 host/hitl/evidence test files.
- **Complexity budget (`checks/quality/complexity-budget.json`, max 40)**: Small single-purpose helpers (`denyPolicy`, `publishInspectorMirror`, `errorCodeOf`, `extractToolErrorCode`) keep function complexity low and well under cap.

## Migration Plan

- None (strictly additive metadata fields on existing deny objects, logs, and diagnostic reports).
