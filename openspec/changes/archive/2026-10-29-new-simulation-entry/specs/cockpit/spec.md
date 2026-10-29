## ADDED Requirements

### Requirement: The client offers one new-simulation entry

The client SHALL offer a `新建推演` action on the Start page and the Cases page. The action SHALL collect the decision question, BP text or file content, and run type, then ask the host to create the case and open a Lead session on it. A failed creation SHALL show the host error and SHALL NOT open a session.

#### Scenario: A manager starts a new question

- **WHEN** the manager submits the form with a question, BP text, and `decision_review`
- **THEN** the host creates the case and the client opens a Lead session whose workspace is that case

#### Scenario: The host refuses

- **WHEN** the host returns an error (root missing, slug conflict, oversize BP)
- **THEN** the form shows the error and no session is created

### Requirement: A newly created case opens its own empty state

When the client creates a case and opens a Lead session on it, the Brief and Process surfaces SHALL render that case's `not_ready` state and SHALL NOT show a previous case's call or data.

#### Scenario: A new case

- **WHEN** a session is opened on a freshly created case
- **THEN** the Brief shows `not_ready` and no previous call

#### Scenario: An existing case

- **WHEN** the manager opens an existing case
- **THEN** the Brief shows that case's records, because continuing a case is expected
