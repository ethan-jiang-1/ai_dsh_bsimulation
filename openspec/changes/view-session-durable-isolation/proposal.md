# Proposal: view-session-durable-isolation

## Why

`POST /bizsim/session/enter` with `mode: 'view'` opens a read-only viewer on a case. The host marks that session in a process-local `Set`, and the DSH session log only ever records the working-directory change, never the mode. After a host restart the mark is gone, `isHostViewSession` answers `false` for the same session id, and the restored viewer becomes an ordinary writable Lead: it sees `bizsim_calc`/`bizsim_state`/`bizsim_check`, can rewrite `scenarios/`, and `installSessionLink` claims an unclaimed case's `state.session_id` for it (BUG-735). `R-019` forbids a second `state.json` writer and `R-020` forbids accepting the legacy `cwd === run` header or a writable `mode: 'view'` session, so the fix has to persist the fact session-side.

## 可观察断言

- 入口: a Lead session opened through `POST /bizsim/session/enter` with `mode: 'view'`, then the host process restarts and the same session id is resumed (`agentLoop.resume`).
- 看到: the restored viewer still sees no BizSim typed tools, `bizsim_calc({ write: true })` is denied with `BIZSIM_TOOL_ROLE_DENIED`, the case's `scenarios/` bytes are unchanged, and `state.session_id` stays `null`.
- 反例: deleting the durable mark (or reverting to the process-local set) makes the restored viewer writable again, and the named regression goes red.

## What Changes

- `markHostViewSession` / `clearHostViewSession` / `isHostViewSession` keep one host-owned file per viewer session under the host state directory (`<home>/logs/view-sessions/<session-id>.json`), alongside the process-local set that already covers child contexts inside one process.
- A bare context with no resolvable home keeps the in-memory set as the fallback; a write failure is reported through the host logger instead of throwing into `enterSession`.
- 明确不做: no `mode` field in `state.json` (`R-019`), no custom DSH session event types (host-boundary spec), no `vendor/dsh` edit, no change to the bind/reset/retire semantics beyond clearing the mark only after a committed move.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/trace-log.ts`
- Compatibility: same-process behavior is unchanged (the in-memory set still short-circuits); a host with no resolvable home keeps the old behavior rather than guessing a path; explicit `mode: 'bind'`, `reset`, and retire all clear the durable mark.
- Acceptance: `tests/lib/host/host-typed-tools.spec.ts` (`mode=view viewer session remains read-only ... after host restart`) + `pnpm backlog:prove-red BUG-735`.

## Decomposition

- source_issue: `BUG-735-host-view-session-lost-on-restart-allows-write-and-hijack`
- change_count: 1
- this_change: `view-session-durable-isolation`
- carried_issues: none
- why_this_many: one contract (`R-020` read-only viewers) with one owner (`host/workspace.ts`); the cluster candidates BUG-732/733/734 belong to the pre-execute fence contract and landed separately.
- not_split_because: one mechanism (where the view fact lives) explains every symptom; the tools, the write, and the claim all read the same predicate.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/workspace.ts`
- seam: protocol
- bounded question: does the read-only viewer fact survive a host restart without putting it in `state.json` or inventing a session event?
- adjacent contracts: `platform/host-boundary` session binding and Lead-only typed tools, `cockpit/ui` viewer isolation, `R-019`, `R-020`
- evidence seam: in-process DSH `AgentLoop` + `agentLoop.resume` over a fresh module graph (a restarted host process)
- not in scope: the routes' own spectator semantics, `retireViewersBestEffort` selection, the client `mode=view` URL contract
- triggered policies: `openspec/policies/human-decision-boundaries.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/workspace.ts`
- discovery entry: `POST /bizsim/session/enter` → `enterSession`
- earliest capture layer: in-process DSH `AgentLoop` (`tests/lib/host/host-typed-tools.spec.ts`)
