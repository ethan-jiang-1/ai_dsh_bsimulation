# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: The cockpit has a cases home

The cockpit SHALL list BizSim workspaces — directories whose `runs/` holds a
marker or at least one run — and the runs inside the selected workspace, read
through the host projection only. It SHALL NOT scan a runs root in the browser,
and it SHALL offer the first-run picker when no workspace is registered.

#### Scenario: Cases list

- **WHEN** a registered workspace holds two runs
- **THEN** the home lists both with their phase and question

#### Scenario: Open a case

- **WHEN** the manager opens a run
- **THEN** the client creates a session on that workspace, calls
  `POST /bizsim/session/enter`, and the projection reads that run

#### Scenario: No root scan

- **WHEN** no workspace is known
- **THEN** the home shows the picker and reads no directory

### Requirement: The client offers one new-simulation entry

The client SHALL offer one new-simulation entry that first confirms the target
workspace, then asks for the decision question, the BP, and the run type, and
SHALL keep the D88 statement of what is evaluated, needed, delivered, and decided
plus the secret/restricted preflight on the same surface. A blocked submit SHALL
name the missing input.

#### Scenario: A manager starts a new question

- **WHEN** a workspace is selected and the manager submits a question with a BP
- **THEN** one run is created under that workspace and the session opens on it

#### Scenario: The host refuses

- **WHEN** the host rejects the create request
- **THEN** the form keeps the input and shows the host's message

#### Scenario: Supported Decision Review input

- **WHEN** the manager provides a question, a BP, and at least one action
- **THEN** the entry accepts it without an extra mode choice

#### Scenario: Secret declared before submission

- **WHEN** the manager marks a source secret
- **THEN** the entry warns before submission and the run refuses that source

#### Scenario: Restricted declared before submission

- **WHEN** the manager marks a source restricted
- **THEN** the entry states the web denial before submission

#### Scenario: An unreadable or oversized file

- **WHEN** the selected file is unreadable or exceeds the supported size bound
- **THEN** the Client explains the limit and provides the approved
  text-extraction/paste recovery without creating a case

#### Scenario: Mixed request

- **WHEN** the manager asks for several unrelated decisions at once
- **THEN** the entry names the unsupported sub-request and asks to narrow it

### Requirement: The cases home groups cases by what the manager must do

The home SHALL group runs by which human action is due (a pending HITL, an
active run, a closed run) and SHALL state the workspace each run belongs to. It
SHALL NOT mark any run as latest.

#### Scenario: A case waiting on H2

- **WHEN** a run has a pending human decision
- **THEN** it appears in the needs-you group with that decision named

#### Scenario: No cases

- **WHEN** the workspace holds no run
- **THEN** the home states the first action and offers the new-simulation entry
