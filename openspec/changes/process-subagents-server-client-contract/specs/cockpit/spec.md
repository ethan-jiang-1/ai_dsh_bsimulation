## MODIFIED Requirements

### Requirement: The cockpit invalidates projections on workspace file events and degrades cleanly on minimal hosts

Via `ctx.inject(['remote'], ...)`, the client SHALL invalidate active projections on `workspaceFiles.changes` and `connection/reset`, `buildProcessDetail` SHALL emit real bounded `subagents` metadata for child subagents parsed from session logs or `state.subagents`, `ProcessTab` SHALL render `dsh-resource://subagentchat/session/...` links from `d.subagents`, and activation SHALL work cleanly without optional services.

#### Scenario: Workspace file change invalidates projection cache immediately

- **WHEN** optional `remote.workspaceFiles.changes` emits an update or `connection/reset` fires while a bound projection is active
- **THEN** `refreshProjection` triggers a conditional fetch without waiting for the 2s fallback timer

#### Scenario: Minimal host activates cleanly and Process links subagent chats

- **WHEN** the bundle activates on a host missing `commandUi`, `shortcuts`, `remote`, `resources`, and `uiWorkspace`
- **THEN** activation succeeds without throwing, and Process renders a read-only `dsh-resource://subagentchat/...` opener when subagent session ids exist

#### Scenario: buildProcessDetail exposes real child subagents aligned with ProcessTab

- **WHEN** `buildProcessDetail` reads a run whose `session_id` owns child `origin: 'subagent'` session logs
- **THEN** it populates `d.subagents` with `{ sessionId, mode, role }` and `processDocument` renders clickable `dsh-resource://subagentchat/session/...` actions from that exact payload
