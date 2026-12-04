# Design: fix-host-session-binding-and-receipts

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-458` | Reopening a linked historical session after host restart (`agents.get(id) === undefined`) | `projection` returns `no-run`, `cases` returns `currentRun: null`, `/session/enter` returns 400 | `tests/lib/host/host-workspace.spec.mjs :: persisted session without live agent resolves projection and bind after restart via sessionQuery` |
| `BUG-468` | `deliverables/presented` carries case-relative `files[].path` when `process.cwd()` is outside the case | `recordPresentEvent` skips writing `logs/present.jsonl` | `tests/lib/host/host-receipt.spec.mjs :: recordPresentEvent resolves relative deliverables/presented paths against workingDirectory and session cwd` |

## Context

Host plugin side (`host/workspace.mjs`, `cockpit/routes.mjs`, `host/receipts.mjs`) reading DSH public `agents`, `workingDirectory`, and `sessionQuery` services. Conforms to `platform/host-boundary`.

## Goals / Non-Goals

- Goals: Resolve persisted dormant sessions cleanly via `sessionQuery.observeSession` (always disposed in `finally`) across `enterSession`, `bindRoute`, and `casesRoute`; resolve relative presented file paths using session `workingDirectory` and `header.cwd` (falling back to owned run under workspace).
- Non-Goals: Activating DSH `Agent` instances from plugins (`SessionController` owns agent lifecycle); mutating `vendor/dsh/`.

## Decisions

1. Export `async resolveSessionRun(ctx, sessionId, { allowSingle = false } = {})` in `host/workspace.mjs` alongside synchronous `resolveRunForSession`. When `agents.get(sessionId)` is present, it delegates synchronously to `resolveRunForSession`. When absent, it queries `sessionQuery.observeSession(sessionId)` (bounded by `RETIRE_READ_TIMEOUT_MS` and disposed cleanly) to inspect persisted `header.cwd` + last `working-directory/change` event (ignoring `change.cwd === header.cwd` so project workspace events do not mask `state.session_id` ownership lookup!).
2. In `enterSession`, when `!agent`, query `sessionQuery.observeSession(sessionId)`; if absent or `sessionQuery` unavailable, keep returning `{ error: 'session ... has no live agent' }`. When observed, validate workspace/containment/ownership identically; if the persisted session already binds `run` (`persistedBound === canonical(run)`) or owns it (`mode === 'bind' && owner === sessionId`), return `{ run, retired: [] }` idempotently (and retire prior viewers on `mode === 'view'`).
3. In `bindRoute(ctx, handler)` (`cockpit/routes.mjs`), preserve synchronous dispatch when `agents.get(sessionId)` exists (so synchronous unit tests continue passing verbatim), and switch to `async` `resolveSessionRun` fallback only when `agent` is absent. Update `casesRoute` to await `resolveSessionRun(ctx, payload.session)` (`source === 'binding' || source === 'owner'`) for `currentRun`.
4. In `recordPresentEvent` (`host/receipts.mjs`), resolve relative `entry.path` against candidate directories in order (`workingDirectory.get(session)`, `session.header?.cwd`, `resolveRunForSession(session, { allowSingle: false }).run`), passing the resolved path to both `findCaseRootForFile` and `makePresentReceipt`. Update `installPresentReceipts(ctx)` to pass `workingDirectory` lazily/safely from `ctx`.

## Alternatives

- Scanning `$DSH_HOME/sessions/*.jsonl.zstd` manually on every HTTP request: rejected; DSH already provides `ctx.get('sessionQuery').observeSession(id)`.

## Risks / Trade-offs

- If `observeSession` hangs or throws, `AbortSignal.timeout(RETIRE_READ_TIMEOUT_MS)` bounds waiting and falls back safely to empty (`no-run` / `no live agent`).

## Migration Plan

`none`
