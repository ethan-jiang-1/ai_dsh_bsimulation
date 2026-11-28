## ADDED Requirements

### Requirement: The host half emits structured runtime decision and tool observation traces through ctx.logger

The host half SHALL emit structured `bizsim:*` records via Cordis `ctx.logger` for egress denials, headless HITL answers, Cockpit 4xx/5xx refusals, and `tools/result` anomaly observations without writing custom Session events, mutating `tool/result`, or blocking execution.

#### Scenario: Runtime host decisions and tools/result observations emit structured bizsim:* records

- **WHEN** `apply(ctx)` runs and triggers a `tools/pre-execute` egress denial, a headless `user-questions/request` batch, a Cockpit `404` response, and a `tools/result` call where the Lead writes `pev/a/iter-1/VALIDATE.md` or runs `bash sleep 5`
- **THEN** `ctx.logger` receives structured `bizsim:egress`, `bizsim:hitl`, `bizsim:cockpit`, and `bizsim:runtime` records, the tool result is unchanged, and zero custom events are appended to the Session

### Requirement: The host half persists redacted bounded host logs via ctx.logger.exporter

When `ctx.logger.exporter` is available and a DSH home log directory is resolved, the host half SHALL register a disposable exporter writing redacted rotating JSONL (`bizsim-host.jsonl` -> `bizsim-host.1.jsonl`) for `bizsim:*` and host `warn`/`error` records, failing soft on write errors and never writing `~/.dsh` when unset.

#### Scenario: Redaction and rotation protect secrets and cap log size

- **WHEN** `bizsim:*` or host `warn` records containing `Bearer` tokens, API keys, or query `?token=` strings exceed `maxBytes`
- **THEN** persisted JSONL masks secret values as `[REDACTED]`, rotates `bizsim-host.jsonl` to `bizsim-host.1.jsonl`, and retains subsequent lines cleanly

#### Scenario: Unwritable log directory or unset home fails soft

- **WHEN** the resolved log directory cannot be written or no home directory is configured
- **THEN** host boot, route handling, and tool execution complete without throwing and without writing under `~/.dsh`
