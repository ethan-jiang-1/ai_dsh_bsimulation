# Proposal: runtime-native-trace-and-logging

## Why

During the 2026-11-28 forensic review of a real multi-agent BizSim run (`case-overseas-expansion`: 1,489 Lead events + 9 subagent sessions, archived as `BUG-311`–`BUG-320`), runtime host decisions (`tools/pre-execute` egress denials, headless HITL routing, `/bizsim/*` HTTP 4xx/5xx refusals, and runtime tool anomalies) left almost no durable structured trace. Meanwhile, DSH already provides Cordis `ctx.logger` (with its 1,000-entry buffer and pluggable `ctx.logger.exporter()`), `$DSH_HOME/logs/` (used by `startup-diagnostics.ts`), and the non-waterfall `tools/result` observation event — while explicitly forbidding external plugins from appending custom `SessionEvent` types (`practices.md`). BizSim needs to wire its runtime traces through these DSH-native seams so post-mortem diagnosis never faces a black box and Session logs stay strictly canonical.

## 可观察断言

- 入口: `packages/bizsim-pack/src/index.js` (`apply(ctx, config)`), `tools/pre-execute`, `user-questions/request`, `tools/result`, `/bizsim/*` routes, and `$DSH_HOME/logs/bizsim-host.jsonl`
- 看到: Egress denials, headless HITL answers, Cockpit 4xx/5xx refusals, and `tools/result` runtime smell observations emit structured records through `ctx.logger('bizsim:...')` and persist redacted, byte-bounded rotating JSONL lines via `ctx.logger.exporter()` into `$DSH_HOME/logs/bizsim-host.jsonl` without appending custom Session events or mutating `tool/result`.
- 反例: Removing `installHostLogExporter` or `installRuntimeToolObserver` from `packages/bizsim-pack/src/index.js` makes `tests/lib/host/host-trace-log.spec.mjs` fail red.

## What Changes

- Add `packages/bizsim-pack/src/host/trace-log.mjs` owning DSH-native host trace emission (`emitHostTrace` via `ctx.logger('bizsim:...')`), recursive secret/token redaction (`redactLogValue`), bounded single-backup rotating JSONL persistence registered through Cordis `ctx.logger.exporter()` (`installHostLogExporter` writing `$DSH_HOME/logs/bizsim-host.jsonl`, capturing `bizsim:*` and host `warn`/`error`, fail-soft on write errors), and read-only `tools/result` runtime smell observation (`detectRuntimeToolSmells` + `installRuntimeToolObserver`).
- Wire `installHostLogExporter`, `installRuntimeToolObserver`, egress denial logging (`bizsim:egress`), headless HITL routing logging (`bizsim:hitl`), and Cockpit 4xx/5xx refusal logging (`bizsim:cockpit`) in `packages/bizsim-pack/src/index.js` and `packages/bizsim-pack/src/cockpit/routes.mjs`.
- Document the new host module in `packages/bizsim-pack/src/README.md` and the `$DSH_HOME/logs/bizsim-host.jsonl` data card row in `docs/architecture/data-and-storage.md` and `docs/architecture/traces-and-feedback.md`.
- 明确不做：Does not edit `vendor/dsh/` (CHARTER §1), does not append custom `SessionEvent` types or call DSH-internal `appendPluginRecord()` (DSH `practices.md`), does not mutate `tool/result` or block tool execution on runtime smells, does not duplicate `bsim` CLI `logs/checks.md` or `journal.md`, and does not implement the offline multi-role diagnostic probe or troubleshooting playbook (Change 2/2).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `host-boundary`: The host half emits structured runtime decision and `tools/result` observation traces via Cordis `ctx.logger` and persists redacted, bounded rotating JSONL through `ctx.logger.exporter()` into `$DSH_HOME/logs/bizsim-host.jsonl` without writing custom Session events or blocking execution.

## Impact

- Owner files: `packages/bizsim-pack/src/host/trace-log.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/README.md`, `docs/architecture/data-and-storage.md`, `docs/architecture/traces-and-feedback.md`, `docs/reference/spec-trace.md`
- Compatibility: Backwards-compatible. Optional `config.hostLog` configures `maxBytes`/`enabled`/`logDir`; when no DSH home or logger exporter is available (e.g. minimal unit mocks), installation degrades silently with zero behavior change.
- Acceptance: `tests/lib/host/host-trace-log.spec.mjs`, `tests/lib/host/host-apply.spec.mjs`, `pnpm verify:fast`, `pnpm test:spec`, and `pnpm test`.

## Decomposition

- source_issue: `2026-11-28-runtime-logging-and-diagnostic-probes`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: Crosses two independent capability contracts with a clear producer/consumer boundary — Change 1 (`host-boundary`) emits and retains DSH-native runtime traces via `ctx.logger` / `ctx.logger.exporter()` and `tools/result`; Change 2 (`run-protocol` + `probes/analyze/` + `docs/engineering/`) builds the multi-role trajectory diagnostic probe (`--run` and `/export` `--zip`) and troubleshooting playbook on top.
- not_split_because: Structured host logging, the thin `ctx.logger.exporter()` rotating sink, and the `tools/result` runtime smell observer share one `host-boundary` runtime observability contract and one host module.
- landing_order: runtime-native-trace-and-logging -> trajectory-diagnostic-probe-and-playbook

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/trace-log.mjs` + `packages/bizsim-pack/src/index.js` + `packages/bizsim-pack/src/cockpit/routes.mjs`
- seam: protocol
- bounded question: How should BizSim retain structured host decisions and runtime tool anomaly observations using only DSH-native plugin seams (`ctx.logger`, `ctx.logger.exporter()`, `tools/result`) without violating Session format rules or blocking execution?
- adjacent contracts: `host-boundary` (`vendor/dsh` read-only, isolated `$DSH_HOME`), `cockpit` (4xx/5xx error response shape unchanged), `run-protocol` (canonical DSH session log untouched)
- evidence seam: `tests/lib/host/host-trace-log.spec.mjs` + `tests/lib/host/host-apply.spec.mjs`
- not in scope: Modifying `vendor/dsh/`, appending custom Session events, offline multi-role trajectory analysis probe, or troubleshooting docs in `docs/engineering/dev-environment.md` (Change 2/2)
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/trace-log.mjs`
- discovery entry: `packages/bizsim-pack/src/index.js` / `$DSH_HOME/logs/bizsim-host.jsonl`
- earliest capture layer: `tests/lib/host/host-trace-log.spec.mjs`
