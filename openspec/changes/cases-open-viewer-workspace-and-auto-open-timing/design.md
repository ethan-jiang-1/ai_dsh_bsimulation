# Design

## Context

In `vendor/dsh`, `session.create` accepts `workspaceId` or `cwd` (never both), and `ConversationContent.tsx` requires `sessionWorkspace` membership for blank sessions unless the session stays ungrouped in `"选择工作区"` disabled state. Previously, `openCase` avoided `workspaceId` so blank reuse wouldn't pick the viewer later, relying solely on `cwd`; however `blankWorkspaceMembers` + `/bizsim/session/enter` + `workspaces.archiveSession` already retire blank viewers in `workspaces.list`!

Meanwhile, `uiWorkspace.openSession(sessionId)` updates `sidebarRight.mounted` asynchronously. Calling `markAutoOpenedSession(sessionId)` + `sidebarRight.openTab(...)` before `mounted === sessionId` both missed opening the right sidebar and disabled `useOneShotAutoOpen`.

## Goals / Non-Goals

- Goals:
  - Resolve `workspaceId` (explicit argument, matched `listed.items`, or path lookup) and create viewer/bind sessions with `{ workspaceId, agentPreset: 'lead' }` when available, falling back to `{ cwd: workspacePath, agentPreset: 'lead' }` only when no `workspaceId` exists.
  - Defer `markAutoOpenedSession(sessionId)` + `sidebarRight.openTab` until `sidebarRight.mounted.getSnapshot() === sessionId` (via one-shot subscription) when `sidebarRight.mounted` is present.
- Non-Goals:
  - Do not bypass `liveLinkedSessionId` reuse for already-active non-blank owner sessions.

## Decisions

1. Pass `{ workspaceId: resolvedWorkspaceId, agentPreset: 'lead' }` when `resolvedWorkspaceId` is non-empty, retaining `body.candidates = blankWorkspaceMembers(...)` and `workspaces.archiveSession(...)` so subsequent new sessions do not reuse stale blank viewers.
2. When `sidebarRight.mounted` exists with `getSnapshot`:
   - If `getSnapshot() === sessionId`, mark + open immediately.
   - Else if `typeof mounted.subscribe === 'function'`, subscribe once until `getSnapshot() === sessionId` (or `!hasAutoOpenedSession(sessionId)` already satisfied by `useOneShotAutoOpen`), then unsubscribing immediately.

## Alternatives

- Remove `sidebarRight.openTab` from `activateCaseSession` completely and rely solely on `CaseProgressDock` `useOneShotAutoOpen`: rejected because live hosts or minimal tests where only `sidebarRight.mounted` transitions (before dock mounts or when `view` opens an empty `not_ready` brief without dock ready criteria) still benefit from activating `BizSim` once `mounted === sessionId`.

## Risks / Trade-offs

- Multiple rapid `openCase` calls: guarded by checking `!hasAutoOpenedSession(sessionId)` and unsubscribing right after firing once.
