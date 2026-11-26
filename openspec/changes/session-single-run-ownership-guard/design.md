# Design

## Context

In `packages/bizsim-pack/src/host/workspace.mjs`, `resolveRunForSession(session, { workingDirectory, bound })` falls back to returning `runs[0]` whenever `runsIn(workspace).length === 1`. That fallback was designed as a convenience for workspace-path lookups (`?run=<workspace>`) and headless fallback callers, not for live session-scoped cockpit queries (`/bizsim/projection?session=<id>`).

When a user has 1 historical case in a project and opens a brand-new blank session to paste a new BP, `bindRoute` in `packages/bizsim-pack/src/cockpit/routes.mjs` resolves `?session=<id>` via `resolveRunForSession(agent.session, { workingDirectory })`. Before H0 creates or binds the new case, `workingDirectory.get` returns null/workspace, so `resolveRunForSession` hits `runs.length === 1` and returns the unrelated historical run, causing the cockpit to project the old case on top of H0.

## Goals / Non-Goals

- **Goal:** Prevent `/bizsim/projection?session=<id>` (`bindRoute`) from falling back to an unrelated single run when the session has no `bound`, `workingDirectory`, or matching `state.session_id` owner.
- **Goal:** Recognize explicit `state.session_id === sessionId` ownership in `resolveRunForSession` even if `workingDirectory` is temporarily unset.
- **Non-Goal:** Changing `?run=<workspace>` (`runFrom`), `sessionDirectoryOf`, or `enterSession` semantics.

## Decisions

1. Add `{ allowSingle = true }` to `resolveRunForSession(session, { workingDirectory, bound, allowSingle })`.
   - When `session?.header?.id ?? session?.id` matches a run's `sessionOwnerOf(r)` (ignoring corrupt sibling bundles via `try/catch`), return `{ run: r, source: 'owner' }`.
   - When `allowSingle === false` and neither `bound`, `workingDirectory`, nor `owner` matches, return `{ error: 'no run bound to this session', runs }` instead of `runs[0]`.
2. Pass `allowSingle: false` in `bindRoute` (`packages/bizsim-pack/src/cockpit/routes.mjs`).

## Alternatives

- Remove the `runs.length === 1` fallback globally from `resolveRunForSession`: rejected because `host-directory.spec.mjs`, `host-workspace.spec.mjs`, and `cockpit.e2e.mjs` explicitly require workspace-level single-run resolution for `?run=<workspace>` and header-only fallback tests.

## Risks / Trade-offs

- If an older v10/v11 case has no `workingDirectory` set in memory yet after restart, checking `sessionOwnerOf(r) === sessionId` ensures the owning session still finds its own case while non-owning fresh sessions stay clean.

## Migration Plan

- None; stateless runtime change.
