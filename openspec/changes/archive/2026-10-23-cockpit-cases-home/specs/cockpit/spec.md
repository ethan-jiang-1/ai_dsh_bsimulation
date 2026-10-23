# cockpit Delta

## ADDED Requirements

### Requirement: The cockpit has a cases home

The client SHALL provide a BizSim Cases page that lists run workspaces from the public `workspaces` snapshot and a bounded host projection, and SHALL open a selected case through `sessions.create` plus `uiWorkspace.openSession`. The page SHALL NOT scan `runs/`; the host projection SHALL read only the posted workspace paths, return case metadata, and write nothing.

#### Scenario: Cases list

- **WHEN** the Cases page opens with at least one run workspace
- **THEN** it shows the case question, phase, updated time, and readiness from the host projection

#### Scenario: Open a case

- **WHEN** the user selects a case
- **THEN** a session is created or reused in that workspace and opened through `uiWorkspace.openSession`

#### Scenario: No root scan

- **WHEN** the Cases page fetches metadata
- **THEN** the client posts only the workspace paths it has; the host reads those paths and performs no recursive `runs/` walk
