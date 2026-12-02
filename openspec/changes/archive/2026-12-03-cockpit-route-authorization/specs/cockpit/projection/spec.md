## ADDED Requirements

### Requirement: Write routes require the host's authenticated caller

Every `/bizsim/*` route that creates or modifies product or host state SHALL apply the host's own caller decision (its request rejection: trust fence and cookie/Peer authentication) before reading input or taking effect, and SHALL answer with that decision's status. Read routes keep the documented local-dev behaviour.

#### Scenario: An unauthenticated write is rejected and writes nothing

- **WHEN** a request without a valid cookie reaches `POST /bizsim/cases/new`, `POST /bizsim/run-settings`, `POST /bizsim/workspace/default`, or `POST /bizsim/session/enter`
- **THEN** the route answers 401 and creates no case, no settings file, no workspace registration, and no session binding

#### Scenario: An authenticated caller keeps today's behaviour

- **WHEN** the same write routes receive a caller the host accepts
- **THEN** they return their documented 200/201 responses and perform their effect exactly as before
