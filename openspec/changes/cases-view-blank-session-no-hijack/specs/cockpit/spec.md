## ADDED Requirements

### Requirement: New session creation retires prior run-bound blank viewer sessions

Before DSH's `uiWorkspace.openWorkspace` selects a blank session for reuse, the client SHALL collect blank unarchived workspace members tracked as read-only viewers or carrying a run `workingDirectory`, retire verified viewers via `/bizsim/session/enter` (`mode: 'retire'`), and sync returned ids through `workspaces.archiveSession` before delegating to the host `openWorkspace` call.

#### Scenario: New session does not reuse a blank viewer left by Cases preview

- **WHEN** a user opens a foreign-linked case in `mode: 'view'` from `Cases` and then invokes `uiWorkspace.openWorkspace` for a new session
- **THEN** `/bizsim/session/enter` is called with `mode: 'retire'` and archives only blank run-bound viewers while leaving run owners and started sessions untouched
- **AND** `workspaces.archiveSession` records the retired viewer before `createInWorkspace` scans blank candidates, resulting in a fresh unbound session
