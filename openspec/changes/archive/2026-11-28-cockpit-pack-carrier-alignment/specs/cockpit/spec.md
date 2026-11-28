## MODIFIED Requirements

### Requirement: The cockpit has a cases home

The client SHALL register left-sidebar `sidebar.panellist` (`dsh-bizsim-cases`) and full-width `main` (`dsh-bizsim-cases`) Master-Detail panel with status filters, `DshInput` search, workspace-grouped cards, read-only Brief preview, Open/View actions, and New session via `uiWorkspace.startSession` (falling back to `sessions.create` + `openSession` or `chooseProject`, never `createNewCase`), never scanning a runs root.

#### Scenario: Left-sidebar Master-Detail hub

- **WHEN** the client bundle applies and `CasesMainPage` renders inside `main`
- **THEN** it renders status filters, `DshInput` search, workspace-grouped cases, a right-pane read-only Brief preview on selection, and a New session CTA

#### Scenario: New session invokes Lead preset when uiWorkspace exists

- **WHEN** `uiWorkspace.startSession` is available and the user activates New session
- **THEN** it calls `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })`, falling back to `ctx.sessions.create({ workspaceId, agentPreset: 'lead' })` + `uiWorkspace.openSession` or `chooseProject` when unavailable, without calling `createNewCase`

#### Scenario: Cases list

- **WHEN** a registered project workspace holds two runs, and the registry also
  holds a row whose path is a run
- **THEN** the home lists the project and both runs with their phase and question,
  and does not treat the run row as a project

#### Scenario: Open a case

- **WHEN** the manager opens a run
- **THEN** the client creates a session on that project workspace, calls
  `POST /bizsim/session/enter`, and the projection reads that run

#### Scenario: Two runs in one workspace

- **WHEN** a project workspace holds two runs
- **THEN** the Cases home renders two distinct cards, opening one marks only that
  run busy, and each card carries its own run path

#### Scenario: The current run

- **WHEN** the session is bound to one of the workspace's runs
- **THEN** that run is marked current and sorted first; the project workspace path
  alone does not mark another run current

#### Scenario: No root scan

- **WHEN** no project workspace is known
- **THEN** the home shows the picker and reads no directory

#### Scenario: A list revision

- **WHEN** the workspace list notifies with the same paths and a changed run phase
- **THEN** the cases rows are fetched again and the new phase renders

#### Scenario: A failed refresh

- **WHEN** a refresh answers 500 after a row was shown
- **THEN** the row stays on the page and the failure is named with a retry

### Requirement: The cases home groups cases by what the manager must do

The home SHALL group runs by which human action is due (a pending HITL, an
active run, a closed run) and SHALL state the workspace each run belongs to. It
SHALL NOT mark any run as latest.

#### Scenario: A case waiting on H2

- **WHEN** a run has a pending human decision
- **THEN** it appears in the needs-you group with that decision named

#### Scenario: No cases

- **WHEN** the workspace holds no run
- **THEN** the home states the first action and offers the New session entry
