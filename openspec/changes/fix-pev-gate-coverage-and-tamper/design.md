# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-510 | Confirmed comparison set (`C1,C2`) with empty `candidates/C2/pev/c/` | `inspectedMembers.add('C2')` runs before `iters.length === 0` skip, returning `ok: true` | `tests/lib/gates/comparison-round.e2e.mjs :: checkPev rejects empty candidate pev-c directory without iter folders under confirmed comparison set` |
| BUG-518 | Lead `tool/call` uses `str_replace_editor` or `pwsh` (`Set-Content ... VALIDATE.md`) | `mutatingValidateToolCall` returns `null`, passing PEV gate despite Lead tampering | `tests/lib/gates/pev-contract.e2e.mjs :: checkPev detects Lead str_replace_editor mutations and pwsh writes targeting VALIDATE.md while allowing view` |

## Context

`packages/bizsim-pack/src/lib/gates/pev.mjs` validates PEV-A and PEV-C lanes and scans Lead session logs against subagent validator catalogs.

## Goals / Non-Goals

- **Goals**: Defer `inspectedMembers.add` until a lane has at least one valid `iter-*`; share `WRITE_TOOLS`/`SHELL_TOOLS` from `host/trace-log.mjs`; catch `str_replace_editor` (excluding `command === 'view'`) and `pwsh` mutations targeting `VALIDATE.md`.
- **Non-Goals**: Do not flag read-only `view` calls on `VALIDATE.md`.

## Decisions

1. **Mark `inspectedMembers` after `valid.length === 0` check**: Ensures empty `pev/c/` directories or directories with only malformed `iter-*` names fail the confirmed comparison-set completeness check.
2. **Compose tool sets from `host/trace-log.mjs`**: Avoids drifting tool allow/deny lists across `host/trace-log.mjs` and `lib/gates/pev.mjs`.

## Alternatives

- Checking `files.list(lane.dir)` before loop: equivalent, but simply moving `inspectedMembers.add` after `if (valid.length === 0) continue;` reuses existing validation cleanly with 0 duplication.

## Risks / Trade-offs

- None; valid lanes always contain `iter-<n>` and Lead agents should never mutate `VALIDATE.md`.

## Migration Plan

none
