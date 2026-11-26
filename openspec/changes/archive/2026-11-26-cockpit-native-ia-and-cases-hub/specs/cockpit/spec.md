# Delta Spec: cockpit (`cockpit-native-ia-and-cases-hub`, 2/3)

## MODIFIED Requirements

### Requirement: The client tab is read-only and session-local

The client SHALL register one unified right-sidebar tab `bizsim-cockpit` (`BizSim`) with `DshSegmentedTabs` switching `brief` | `process` | `settings` and honoring `navigation.params.section` (including `settings` from the Composer entry), fetching only session/cwd projections without scanning a runs root, writing run files, or adding a second HITL answer path.

#### Scenario: A tab type

- **WHEN** the client bundle applies with the slot and sidebar services
- **THEN** it registers one unified `bizsim-cockpit` right-sidebar tab type, body, and title chip (`BizSim`)

#### Scenario: Segmented sections and deep-link

- **WHEN** `bizsim-cockpit` renders with `navigation.params.section = 'process'` or `'settings'`
- **THEN** the `SegmentedTabs` bar activates that section cleanly without mutating run files

#### Scenario: A session cwd

- **WHEN** a body renders for a session
- **THEN** it fetches `/bizsim/projection` for that cwd only

#### Scenario: A write attempt

- **WHEN** a cockpit tab is open
- **THEN** no control writes a run file

### Requirement: The cockpit tab is discoverable and names the next HITL

The client SHALL register one `BizSim` (`bizsim-cockpit`) right-sidebar Start-page entry with its 16px `BizSimMark` icon—keeping total BizSim right tabs at 1 so DSH preserves Start-page card descriptions—and derive pending HITL from `DECISION_PHASES` and `DECISION_OPTIONS`.

#### Scenario: The Start page

- **WHEN** the client bundle applies and the Start page renders
- **THEN** it lists one `BizSim` Start-page entry carrying `BizSimMark` and no extra right-sidebar tab that overflows host descriptions

#### Scenario: Picking the capsule

- **WHEN** a user picks `BizSim` on the Start page
- **THEN** the read-only `bizsim-cockpit` tab opens

#### Scenario: The chip

- **WHEN** the active locale is `zh` and `bizsim-cockpit` is open
- **THEN** its chip shows the 16px mark and the localized label (`BizSim`), never a leaked key

#### Scenario: The process chip

- **WHEN** the active locale is `zh` and the `process` segment is active
- **THEN** the `process` segment label shows `过程`, not an English literal

#### Scenario: Reviewed HITL

- **WHEN** a reviewed run has no `review_route`
- **THEN** the projection's pending HITL is `review_route`

#### Scenario: The pending HITL matches the decision ledger phases

- **WHEN** a run is at `basis` with no `basis_authorize`, or at `reviewed` with a
  `candidates` review route and no `candidate_selection`
- **THEN** the pending HITL is `basis_authorize` at `basis` and
  `candidate_selection` at `reviewed`, matching `DECISION_PHASES` and
  `DECISION_OPTIONS` from the ledger, not `framed`/`candidates`

### Requirement: The cockpit has a cases home

The client SHALL register left-sidebar `sidebar.panellist` (`bizsim-cases`) and full-width `main` (`bizsim-cases`) Master-Detail panel with status filters, `DshInput` search, workspace-grouped cards, read-only right-pane Brief preview, Open/View actions, and New simulation via `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })` (fallback `createNewCase`), never scanning a runs root.

#### Scenario: Left-sidebar Master-Detail hub

- **WHEN** the client bundle applies and `CasesMainPage` renders inside `main`
- **THEN** it renders status filters, `DshInput` search, workspace-grouped cases, a right-pane read-only Brief preview on selection, and a New simulation CTA

#### Scenario: New simulation invokes Lead preset when uiWorkspace exists

- **WHEN** `uiWorkspace.startSession` is available and the user activates New simulation
- **THEN** it calls `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })`, falling back to `createNewCase` when unavailable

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
