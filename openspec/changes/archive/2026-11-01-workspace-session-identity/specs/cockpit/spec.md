# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: The cockpit has a cases home

The cockpit SHALL list project workspaces — user project directories whose `runs/` holds a marker or at least one run — and the runs inside each, read through the host projection only. It SHALL treat a run directory as a run, never as a project workspace; a registry row whose path is a run SHALL be ignored or labeled legacy. It SHALL NOT scan a runs root in the browser, and it SHALL offer the first-run picker when no project workspace is known.

#### Scenario: Cases list

- **WHEN** a registered project workspace holds two runs, and the registry also
  holds a row whose path is a run
- **THEN** the home lists the project and both runs with their phase and question,
  and does not treat the run row as a project

#### Scenario: Open a case

- **WHEN** the manager opens a run
- **THEN** the client creates a session on that project workspace, calls
  `POST /bizsim/session/enter`, and the projection reads that run

#### Scenario: No root scan

- **WHEN** no project workspace is known
- **THEN** the home shows the picker and reads no directory

### Requirement: The client offers one new-simulation entry

The client SHALL offer one new-simulation entry that first confirms the target project workspace, then asks for the decision question, the BP, and the run type, keeping D88 and the secret/restricted preflight. On submit it SHALL create one run under `<workspace>/runs/`, create the Lead session on the project workspace, bind it to the run, and only then open it; it SHALL NOT register the run as a DSH workspace. A blocked submit SHALL name the missing input.

#### Scenario: A manager starts a new question

- **WHEN** a workspace is selected and the manager submits a question with a BP
- **THEN** one run is created under `<workspace>/runs/`, the session is created
  on the project workspace, and the run is bound before the session opens; the
  run path is not registered as a workspace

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

### Requirement: A newly created case opens its own empty state

The Client SHALL create/open the Lead session on the project workspace and bind it to the new run, exposing not-ready/linked/awaiting-recovery. The Host SHALL verify the session's workspace contains the run and that its effective directory or binding is the run, then link through `bsim session <run> --id <session>`. A header cwd that is the run SHALL fail with a migration message; no duplicate case or claimed trace.

#### Scenario: A new case

- **WHEN** a session is opened on a freshly created run
- **THEN** the Brief shows `not_ready` and no previous case call or data

#### Scenario: An existing case

- **WHEN** the manager opens an existing run
- **THEN** the Brief shows that run's existing records

#### Scenario: Linked Lead session

- **WHEN** the run's Lead session has a readable DSH log whose header cwd is the
  project workspace and whose effective directory is the run
- **THEN** the run is linked through the bsim session contract, the trace gate
  can prove the binding, and the run remains `not_ready` until H0 begins

#### Scenario: Session header is not yet readable

- **WHEN** the Lead session is created but no readable session header/log is available yet
- **THEN** the run remains explicitly unlinked/pending recovery and the Client
  does not claim trace linkage

#### Scenario: Session belongs to another case

- **WHEN** the session's binding or effective directory is another run, or its
  header cwd is the run directory
- **THEN** linking fails closed, the session is not attached to that run, and
  recovery keeps the original run intact; a cwd-is-run session gets a migration
  message

#### Scenario: Retry linkage

- **WHEN** the same Lead session later has a readable header and binding for the
  run
- **THEN** the Client/Host can complete the existing run's link without creating
  a second case or session
