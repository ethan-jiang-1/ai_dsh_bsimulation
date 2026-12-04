# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-479 | `webEgressDecision` on `run_schema_version: 1` (or missing) with `secret` source in `basis/sources.json` | Returns `null` allowing `web_fetch`/`web_search` | `tests/hitl/egress.spec.mjs :: webEgressDecision denies web tools on secret/restricted sources even when run_schema_version < 2 or missing` |
| BUG-480 | `shellEgressDecision` with `node /tmp/attacker/scripts/bsim/cli.mjs status .` | Suffix regex matches spoofed path and returns `null` | `tests/hitl/egress.spec.mjs :: shellEgressDecision denies spoofed /scripts/bsim/cli.mjs paths and allows only real pack cli.mjs` |
| BUG-486 | `shellEgressDecision` with `{ command: './bin/bsim', workdir: 'work' }` | Ignores `args.workdir` allowing relative binary inside writable dir | `tests/hitl/egress.spec.mjs :: shellEgressDecision denies escaping bash workdir on restricted runs while allowing runDir itself` |
| BUG-487 | `shellEgressDecision` with `toolName: 'pwsh'` on restricted run | Hardcoded `toolName !== 'bash'` allows unrestricted `pwsh` | `tests/hitl/egress.spec.mjs :: shellEgressDecision enforces restricted shell fence on pwsh alongside bash` |

## Context

DSH mounts `tool-bash` and `tool-pwsh` (both accept `{ command, workdir }`) and delegates `tools/pre-execute` decisions to `webEgressDecision` and `shellEgressDecision` in `packages/bizsim-pack/src/hitl/egress.mjs`. Deterministic containment must fail closed regardless of schema version when a restricted/secret ledger exists.

## Goals / Non-Goals

- **Goals**: Fail closed on restricted/secret or corrupt ledgers before v2-only checks; canonicalize `cli.mjs` against `packRoot()`; canonicalize `args.workdir` against `runDir`; share `SHELL_TOOLS` from `host/trace-log.mjs`.
- **Non-Goals**: Do not block legitimate legacy public runs with absent/public `sources.json`.

## Decisions

1. **Inspect `basis/sources.json` before `run_schema_version < 2` in `webEgressDecision`**: Ensures corrupt/escaped/restricted/secret ledgers always deny Web calls without breaking public legacy runs whose `sources.json` is absent or public.
2. **Canonicalize `cli.mjs` and `args.workdir` via shared `canonicalPath` (`paths.mjs`)**: Prevents both relative-workdir shadowing and symlink or path-prefix spoofing of `scripts/bsim/cli.mjs`.
3. **Export `SHELL_TOOLS` from `host/trace-log.mjs`**: Removes duplicated tool-name sets across host telemetry and egress enforcement.

## Alternatives

- Blocking only `./bin/*` when `workdir` is set instead of validating `workdir === canonicalPath(runDir)`: rejected because `bsim` CLI resolves relative to cwd too; confining `workdir` cleanly eliminates ambiguity.

## Risks / Trade-offs

- Synthetic test paths like `/opt/pack/scripts/bsim/cli.mjs` are rejected by design because they do not resolve to `packRoot()`; `tests/hitl/egress.spec.mjs:175` was updated to use `packRoot()` directly.

## Migration Plan

none
