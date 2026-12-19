# Design

## Context

- Checked rejected: R-014 (no worker authority escape / no view write), R-023 (human-owned HITL), R-029 (restricted egress); role isolation is already a positive host-boundary requirement.
- This change repairs the role-isolation portion of `ctx.tools.guard()`; the shell, H2-option and retry-order repairs are separate contract-family changes.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-813 | panelist A fails an edit on panelist B's verdict | execution-before claim unlocks sibling verdict read/write | `tests/hitl/round1-host-guard-boundary.spec.ts` :: a failed panelist edit cannot claim another panelist verdict |
| BUG-817 | host view session invokes `analyst` subagent | read-only viewer can delegate to a writable worker | `tests/hitl/round1-host-guard-boundary.spec.ts` :: a host-marked view session cannot delegate to a writable subagent |

## Goals / Non-Goals

- Goal: role boundary follows authenticated session identity; view sessions become read-only allowlists.
- Non-Goal: shell guards, H2 prompt option texts, or retry breaker ordering.

## Decisions

1. **Panelist ownership (`BUG-813`)**: a panelist may not claim an existing verdict file it does not own, and may not claim a target owned by another session; ownership is only for a new/owned path (checked via `caseFiles().exists`).
2. **View allowlist (`BUG-817`)**: host-marked view sessions may invoke only `isReadInvocation` tools; typed BizSim tools are still left to the typed-tool guard so their documented `BIZSIM_TOOL_ROLE_DENIED` code stays stable. Other non-read tools, including subagent delegation, are rejected.
3. **No guard shortcut**: the `evaluateGuardedInvocation` view check runs before every weight give-away, with no tool-name allowlist beyond read-only invocation and typed tools.

## Alternatives

- Promote to openspec/rejected/: no (this restores existing host-boundary role-isolation behavior; no new route is introduced)
- Alternative not chosen: a static tool-name denylist for view sessions; it misses future writable tools and is the exact reason BUG-817 slipped through.

## Risks / Trade-offs

- Fail-closed view behavior may reject previously allowed non-read tools; view sessions are documented read-only and the existing allowed read forms remain covered.
- Panelist ownership now refuses editing pre-existing verdict files; legitimate panelist flow writes a new file and remains green.

## Migration Plan

none
