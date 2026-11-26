# Delta Spec: cockpit (`cockpit-ambient-and-live-sync`, 3/3)

## ADDED Requirements

### Requirement: The cockpit renders read-only ambient conversation perception slots and stays silent on non-BizSim sessions

The client SHALL register read-only additive entries in `conversation.session.header.utilities`, `conversation.input.dock`, `sidebar.session.row.leading`, `sidebar.session.row.hover`, and `conversation.chat.turnTail` with zero run-file writes or HITL answer controls, returning `null` for non-BizSim or `no-case` sessions and reading only passive store cache in sidebar rows.

#### Scenario: Bound BizSim session renders read-only ambient awareness

- **WHEN** a session is bound to a BizSim case with projection data
- **THEN** the header chip, compact input dock, sidebar row mark/hover card, and latest deliverable turn card render read-only status and navigation with no HITL write control

#### Scenario: Non-BizSim session stays silent

- **WHEN** a session has no BizSim case (`no-case` or no case metadata in passive cache)
- **THEN** all five ambient slot renderers return `null` and add no visual chrome

### Requirement: The cockpit integrates native commands, shortcuts, quick-pace menu, and one-shot right-sidebar auto-open

Via guarded optional `ctx.inject`, the client SHALL register `/bizsim` and `/pace` commands on `commandUi` and a cockpit toggle shortcut on `shortcuts`, offer a quick-pace popover on the Composer `SettingsEntry`, and expand the right sidebar via `ctx.sidebarRight.mounted` at most once per bound session on first readable brief or pending H1/H2.

#### Scenario: Optional commandUi, shortcut, and Composer quick-pace work cleanly

- **WHEN** optional `commandUi` and `shortcuts` are present and the human triggers `/pace` or the Composer quick-pace menu
- **THEN** `/bizsim` and `/pace` register without changing top-level `inject`, and choosing a pace saves via `_run-settings.json`

#### Scenario: Auto-open fires at most once per bound session

- **WHEN** `ctx.sidebarRight.mounted` reports a bound BizSim session whose brief is ready or H1/H2 is pending
- **THEN** `sidebarRight.openTab` fires once for that session, never re-fires on subsequent renders/collapses, and never fires on non-BizSim sessions

### Requirement: The cockpit invalidates projections on workspace file events and degrades cleanly on minimal hosts

Via guarded optional `ctx.inject(['remote'], ...)`, the client SHALL invalidate active projections on `workspaceFiles.changes` and `connection/reset` while keeping bounded fallback polling, SHALL render optional read-only `dsh-resource://subagentchat/session/...` links in Process when subagent metadata exists, and SHALL activate cleanly without optional services.

#### Scenario: Workspace file change invalidates projection cache immediately

- **WHEN** optional `remote.workspaceFiles.changes` emits an update or `connection/reset` fires while a bound projection is active
- **THEN** `refreshProjection` triggers a conditional fetch without waiting for the 2s fallback timer

#### Scenario: Minimal host activates cleanly and Process links subagent chats

- **WHEN** the bundle activates on a host missing `commandUi`, `shortcuts`, `remote`, `resources`, and `uiWorkspace`
- **THEN** activation succeeds without throwing, and Process renders a read-only `dsh-resource://subagentchat/...` opener when subagent session ids exist
