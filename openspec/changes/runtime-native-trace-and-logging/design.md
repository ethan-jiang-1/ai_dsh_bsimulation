# Design

## Context

`vendor/dsh` provides three directly relevant observability mechanisms for host plugins:
1. Cordis `ctx.logger` (`vendor/dsh/vendor/cordis/src/logger.ts`), which maintains a 1,000-entry ring buffer (`ctx.logger.buffer`) and supports fiber-scoped sinks via `ctx.logger.exporter(exporter)`.
2. `$DSH_HOME/logs/` (`vendor/dsh/apps/cli/src/startup-diagnostics.ts`), already used by DSH for `startup-*.log` with `0o700` dir / `0o600` file permissions, and `ctx.get('dshHomePath')` provided by `app-boot`.
3. `tools/result` (`vendor/dsh/packages/core/tools/src/index.ts`), the weakest non-waterfall observation hook for finalized tool outcomes (`exec` and `result` are frozen; listener failures are contained by DSH).

Meanwhile, DSH's official plugin practices (`vendor/dsh/packages/preset/agent-preset/skills/cordis-plugin-development/references/practices.md`, line 21) explicitly forbid external plugins from appending custom `SessionEvent` types (since live `Session.append()` cannot set `ignorable: true`, breaking session resume, and `appendPluginRecord()` is reserved for DSH's internal `packages/experimental/` packages).

## Goals / Non-Goals

- **Goals**:
  - Emit structured `bizsim:*` runtime traces through Cordis `ctx.logger('bizsim:...')` at key host boundaries (`egress`, `hitl`, `cockpit`, `runtime`, `host`).
  - Persist `bizsim:*` records and host `warn`/`error` records via a thin, disposable `ctx.logger.exporter()` into `<DSH_HOME>/logs/bizsim-host.jsonl` with secret/token redaction, bounded single-backup rotation (`.1.jsonl`), and fail-soft write containment.
  - Observe finalized tool outcomes on `tools/result` to record runtime anomaly smells (`protected-artifact-write`, `bash-sleep-polling`, `source-tree-fishing`, `tmp-out-of-workspace`, `tool-error`) without mutating results or blocking execution.
- **Non-Goals**:
  - No custom `SessionEvent` types or `appendPluginRecord()` calls.
  - No replacement logging library or external telemetry collector.
  - No duplication of `bsim` CLI `logs/checks.md` or `journal.md`.
  - No blocking veto on runtime smells in this change.

## Decisions

1. **Single native logging seam (`ctx.logger` + `ctx.logger.exporter`)**: All host trace producers call `emitHostTrace(ctx, topic, level, payload)`, which resolves `ctx.logger(topic)` and calls its `level` method with the redacted payload when Cordis's callable logger is present (falling back to `ctx.logger` directly for simple mocks). One disposable `ctx.logger.exporter()` persists `bizsim:*` records plus host `warn`/`error` records into `$DSH_HOME/logs/bizsim-host.jsonl`.
2. **Strict home isolation**: Log directory resolution follows `config.logDir` -> `config.home` -> `ctx.get('dshHomePath')('logs')` -> `BSIM_HOME` -> `DSH_HOME`. When none is available (e.g. an unconfigured unit test mock), the file sink stays inactive rather than writing `~/.dsh`.
3. **Weakest hook for runtime smell observation (`tools/result`)**: Per DSH `practices.md` line 17, observing tool outcomes uses `ctx.on('tools/result', ...)` instead of `tools/post-execute`, ensuring zero interference with post-execute transforms and zero KV-cache impact.
4. **Route error tracing without touching response contracts**: `registerCockpitRoutes` wraps each registered route handler with a lightweight observer that inspects `res.writeHead` status (`>= 400`) and emitted JSON `code`/`error` fields without logging request bodies (preserving BP confidentiality and existing HTTP status/body shapes verbatim).
5. **Defensive redaction & bounded rotation**: Keys matching `/token|secret|password|passwd|api[-_]?key|authorization|cookie|credential/i` and inline patterns (`Bearer ...`, `sk-...`, `[?&]token=...`) are replaced with `[REDACTED]`; strings are capped at 400 chars; file rotates to `bizsim-host.1.jsonl` at `maxBytes` (default 1 MiB).

## Alternatives

- **Appending custom Session events (`Session.append` / `appendPluginRecord`)**: Rejected after inspecting `vendor/dsh/packages/core/session/src/index.ts` and `practices.md` line 21 — `Session.append` cannot set `ignorable: true` (breaks session reopen) and `appendPluginRecord` is explicitly restricted to DSH's own `packages/experimental/` packages.
- **Standalone private rotating logger bypassing `ctx.logger`**: Rejected because it creates a parallel logging system, misses Cordis's built-in `ctx.logger.buffer`, and misses DSH host `warn`/`error` messages in the same timeline.
- **Using `tools/post-execute` waterfall for observation**: Rejected per DSH `practices.md` line 17 ("Observe final tool outcomes on `tools/result`; use `tools/post-execute` only to transform a result").

## Risks / Trade-offs

- **Log write failure in restricted environments**: Mitigated by wrapping all filesystem operations in fail-soft `try/catch` (documented with `// bizsim-lint-allow` only where writing external `$DSH_HOME/logs/`).
- **High-frequency `tools/result` volume**: Mitigated by logging only detected smells or `result.isError === true`, never routine successful tool calls.
- **Complexity ratchet**: Keep `trace-log.mjs` decomposed into small, shallow pure helpers (`redactLogValue`, `detectRuntimeToolSmells`, `appendRotatingJsonl`, `installHostLogExporter`, `installRuntimeToolObserver`).

## Migration Plan

Additive and backwards-compatible. Existing profiles pick up `installHostLogExporter` and `installRuntimeToolObserver` automatically on next host load with zero config changes required. Rollback is reverting `packages/bizsim-pack/src/index.js` and `routes.mjs` wiring.
