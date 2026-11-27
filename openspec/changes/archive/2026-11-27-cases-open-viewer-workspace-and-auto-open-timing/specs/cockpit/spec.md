## MODIFIED Requirements

### Requirement: The Cases page opens a transient viewer session

When creating a new session for a case on `Cases` (unlinked or stale `sessionId`), `openCase` SHALL attach via `{ workspaceId, agentPreset: 'lead' }` when `workspaceId` is known (falling back to `cwd` only when absent), bind via `mode: view` while retiring prior blank workspace viewers, and `activateCaseSession` SHALL wait for `sidebarRight.mounted` to match the opened session before consuming one-shot `markAutoOpenedSession`.

#### Scenario: A case is opened

- **WHEN** a user opens an unlinked or stale case from the Cases page
- **THEN** the client creates the session with `workspaceId` (or `cwd` fallback) and binds the case with `mode: view`

#### Scenario: The viewer is not a workspace member

- **WHEN** prior blank viewers exist in the workspace
- **THEN** `/bizsim/session/enter` and `workspaces.archiveSession` retire them so blank-session reuse does not re-select an old viewer

#### Scenario: A new session follows

- **WHEN** a new session is created in the same workspace after the viewer
- **THEN** its projection is 404 `no-run` and the cockpit shows the no-case state

#### Scenario: Explicit bind is unchanged

- **WHEN** a session is explicitly bound to its own run
- **THEN** its projection still returns that run

#### Scenario: Legacy cwd-is-run is still refused

- **WHEN** a session whose header cwd is a run has no view binding
- **THEN** the resolver still rejects it as legacy

#### Scenario: Viewer session waits for sidebarRight mount before consuming one-shot auto-open

- **WHEN** `activateCaseSession` runs while `sidebarRight.mounted.getSnapshot()` is another session
- **THEN** `markAutoOpenedSession` and `sidebarRight.openTab` do not run until `sidebarRight.mounted` switches to the opened session id
