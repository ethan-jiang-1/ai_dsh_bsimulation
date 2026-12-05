# Design: fix-viewer-lifecycle-and-tab-isolation

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-557` | Client plugin `dispose()` + remount on Cordis `Service` proxy `uiWorkspace` | `===` shadow check fails on dispose; remount wraps `openWorkspace` again causing duplicate retire requests | `tests/contracts/dsh-whole-client.vitest.ts` + `tests/contracts/cockpit-cases-client.spec.mjs` |
| `BUG-563` | Tab B opens a case or clicks `+ New session` while Tab A displays a read-only blank case viewer | Tab B retires Tab A's active blank viewer, evicting Tab A to empty workspace screen | `tests/contracts/cockpit-cases-client.spec.mjs` + `tests/lib/host/host-workspace.spec.mjs` |

## Context

- Checked rejected: `openspec/rejected/cockpit.md` (`R-037`..`R-046` — none triggered; uses native `uiWorkspace` + existing `POST /bizsim/session/enter`, zero `vendor/dsh` edits, zero new routes, zero `setInterval` timers).

## Goals / Non-Goals

- **Goal**: Guarantee `dispose()` deactivates and cleanly restores prototype `openWorkspace` on Cordis `Service` proxies without stacking on remount (`BUG-557`).
- **Goal**: Prevent concurrent tabs or other active `mainView` subscribers from archiving an actively viewed blank session while still retiring abandoned single-tab blank viewers (`BUG-563`).
- **Non-Goal**: Polling timers (`setInterval`) or cross-machine server-side WebSocket tracking inside `vendor/dsh`.

## Decisions

1. **Token-based + prototype-aware guard in `wrapUiWorkspace`**:
   - Store mutable `{ active: true, ctx, wrapped }` state object (non-function, so Cordis Proxy passes it by identity) on `uiWorkspace.__bizsimViewerGuard`.
   - Record `hadOwn = Object.prototype.hasOwnProperty.call(uiWorkspace, 'openWorkspace')` before overriding. On `dispose()`, mark `state.active = false; state.ctx = null;`. If `!hadOwn` (prototype method like real `UiWorkspaceService`), delete both the own override `openWorkspace` and `__bizsimViewerGuard` to restore prototype lookup cleanly; if `hadOwn` on plain mocks where `===` holds, restore `originalOpenWorkspace` and delete the token; otherwise leave deactivated pass-through state and reactivate in-place on remount.
2. **Same-origin cross-tab active viewer coordinator (`viewer-tabs.mjs`) + external `retainedBy.mainView` guard + host defense**:
   - Each tab allocates an ephemeral in-memory `TAB_ID` and syncs its current active session (`sessions.list` row with `retainedBy.mainView > 0`, falling back to `activateCaseSession`) into `localStorage['bizsim.activeViewers.v1']`, removing its `TAB_ID` on `dispose` / `pagehide` / `beforeunload`.
   - `blankWorkspaceMembers` excludes any session held by another `tabId !== TAB_ID` in `localStorage`, and excludes any session with `retainedBy?.mainView > 0` when not tracked by this tab's `viewSessions` (preserving single-tab retirement of this tab's own departing `viewSessions` on `+ New session` or switching cases).
   - `openCase` and `retireWorkspaceViewers` pass `activeSessions` (from other tabs) inside the existing `POST /bizsim/session/enter` body; `sessionEnterRoute` forwards `activeSessions` to `retirePriorViewers` (`host/workspace.mjs`), which skips both `activeSessions` and any session whose live host agent has `status === 'running'`.

## Alternatives

- Blindly skipping all `summary.retainedBy?.mainView > 0` without checking `!viewSessions[id]` or `localStorage`: rejected because in single-tab DSH, `+ New session` runs `retireWorkspaceViewers` *before* `openWorkspace` releases the departing tab's own `mainView` viewer (`navigation.ts:507`), which would resurrect single-tab New-session hijacking.
- Promote to openspec/rejected/: no (local implementation fix within existing cockpit/ui viewer isolation contract)

## Risks / Trade-offs

- Incognito/separate browser origins do not share `localStorage`, though normal multi-tab usage on the isolated dev GUI shares origin `localStorage` reliably. All `localStorage` access is wrapped with guarded `try/catch` and covered by fault-injection tests.

## Migration Plan

none
