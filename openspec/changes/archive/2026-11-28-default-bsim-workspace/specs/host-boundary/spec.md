## ADDED Requirements

### Requirement: The host half bootstraps and exposes a dedicated default-bsim-workspace

On a fresh DSH home with an empty `workspaceRegistry` and no sessions, the host half SHALL bootstrap a dedicated workspace via `ctx.workspaceRegistry` (preferring valid existing `BSIM_WORKSPACE`, then `setup.json`, then `<Documents>/deepseek-harness/default-bsim-workspace`) unless `BSIM_AUTO_DEFAULT_WORKSPACE` is disabled. The host half SHALL also register `POST /bizsim/workspace/default` to idempotently ensure and register `default-bsim-workspace`.

#### Scenario: Fresh home bootstraps default-bsim-workspace without touching vendor/dsh

- **WHEN** the host half activates on a fresh DSH home with an empty `workspaceRegistry`, no sessions, and no `BSIM_WORKSPACE` or `setup.json` workspace
- **THEN** it creates `<Documents>/deepseek-harness/default-bsim-workspace` outside protected roots and registers it in `workspaceRegistry` so first-use startup opens `default-bsim-workspace` instead of DSH's generic `default-workspace`

#### Scenario: Existing home or opt-out leaves workspaces untouched

- **WHEN** `workspaceRegistry` already holds a workspace, sessions exist, or `BSIM_AUTO_DEFAULT_WORKSPACE=0` is set
- **THEN** host bootstrap creates no directory and registers no workspace

#### Scenario: POST /bizsim/workspace/default idempotently ensures and registers default-bsim-workspace

- **WHEN** a client sends `POST /bizsim/workspace/default`
- **THEN** the route validates boundaries, ensures `<Documents>/deepseek-harness/default-bsim-workspace` exists, registers or reuses it in `workspaceRegistry`, and returns `200` with `{ workspaceId, path, title: 'default-bsim-workspace', created }`
- **AND** a `GET` request answers `405` while a missing `workspaceRegistry` answers `503`
