## MODIFIED Requirements

### Requirement: The client offers one new-simulation entry

The client SHALL offer one `新建推演` action from Start and Cases. The preflight SHALL present Decision Review as the primary task, accepted readable UTF-8 text/Markdown inputs up to 1 MiB, local case storage/deletion information, and sensitivity boundaries. A declared `secret` input SHALL be rejected before case creation; `restricted` SHALL disclose local-only processing and disabled web. A mixed request SHALL require the user to confirm narrowing before submission. The entry SHALL preserve the submitted question and `decision_review` run type in one Host request to the existing route. Deeper run types, if retained, SHALL be behind an explicit advanced control, not a competing first-screen task choice. Failure SHALL identify whether no case was created or a case exists but is unlinked.

#### Scenario: A manager starts a new question

- **WHEN** the manager submits the form with a question, BP text, and `decision_review`
- **THEN** the host creates the case and the client opens a Lead session whose workspace is that case

#### Scenario: The host refuses

- **WHEN** the host returns an error for a missing root, slug conflict, or oversized BP
- **THEN** the form shows the host error and no session is opened

#### Scenario: Supported Decision Review input

- **WHEN** the user submits one business question and a readable supported BP
- **THEN** the preflight shows the Decision Review boundary and sends the question and `decision_review` to the existing Host route

#### Scenario: Secret declared before submission

- **WHEN** the user declares the input sensitivity as `secret`
- **THEN** the Client blocks submission and the Host case-create route is not called

#### Scenario: Restricted declared before submission

- **WHEN** the user declares `restricted` sensitivity and confirms local processing
- **THEN** the preflight states that web access is disabled and allows the same case-create route

#### Scenario: Mixed request

- **WHEN** the request includes a supported Decision Review plus unsupported forecast or professional advice
- **THEN** the Client asks the user to confirm narrowing and submits nothing until confirmation

#### Scenario: An unreadable or oversized file

- **WHEN** the selected file is unreadable or exceeds the supported size bound
- **THEN** the Client explains the limit and provides the approved text-extraction/paste recovery without creating a case

### Requirement: A newly created case opens its own empty state

The Client SHALL create/open the Lead session on the new case workspace and SHALL expose whether the case is not-ready, linked, or awaiting session-link recovery. Once DSH emits a `session/created` header with the session id and case cwd, the Host SHALL verify the readable session log/cwd and link it using the existing `bsim session <case> --id <session>` contract before treating the entry as linked. An absent or mismatched cwd SHALL remain unlinked and SHALL provide an action to retry verification on the same case/session; it SHALL NOT create a duplicate case or claim a successful trace.

#### Scenario: A new case

- **WHEN** a session is opened on a freshly created case
- **THEN** the Brief shows `not_ready` and no previous case call or data

#### Scenario: An existing case

- **WHEN** the manager opens an existing case
- **THEN** the Brief shows that case's existing records

#### Scenario: Linked Lead session

- **WHEN** the new case's Lead session has a readable DSH log whose header cwd is that case
- **THEN** the run is linked through the bsim session contract, the trace gate can prove the cwd match, and the new case remains `not_ready` until H0 begins

#### Scenario: Session header is not yet readable

- **WHEN** the Lead session is created but no readable session header/log is available yet
- **THEN** the case remains explicitly unlinked/pending recovery and the Client does not claim trace linkage

#### Scenario: Session belongs to another case

- **WHEN** the session header cwd does not match the new case directory
- **THEN** linking fails closed, the session is not attached to that case, and recovery keeps the original case intact

#### Scenario: Retry linkage

- **WHEN** the same Lead session later has a readable header with the matching case cwd
- **THEN** the Client/Host can complete the existing case's link without creating a second case or session