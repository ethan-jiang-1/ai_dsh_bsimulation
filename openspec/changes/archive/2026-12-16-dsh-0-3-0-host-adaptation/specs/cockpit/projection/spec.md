# cockpit/projection Delta Specification

## MODIFIED Requirements

### Requirement: Write routes require the host's authenticated caller

Every `/bizsim/*` route that creates or modifies product or host state SHALL apply the host's own caller admission decision (its trust fence and cookie/Peer authentication) before reading input or taking effect, and SHALL answer with that decision's status. Read routes SHALL remain readable without caller credentials under the documented single-user localhost deployment.

#### Scenario: An unauthenticated write is rejected and writes nothing

- **WHEN** a request without a valid cookie reaches `POST /bizsim/cases/new`, `POST /bizsim/run-settings`, `POST /bizsim/workspace/default`, `POST /bizsim/session/enter`, or `POST /bizsim/intake/import`
- **THEN** the route answers 401 and creates no case, no settings file, no workspace registration, no session binding, and no workspace inbox

#### Scenario: An authenticated caller keeps today's behaviour

- **WHEN** the same write routes receive a caller the host accepts
- **THEN** they return their documented 200/201 responses and perform their effect exactly as before

#### Scenario: Read routes stay readable without caller credentials

- **WHEN** a read request without a caller credential reaches `/bizsim/projection`, `/bizsim/final`, `/bizsim/cases`, `/bizsim/workspace`, or `GET /bizsim/run-settings`
- **THEN** the route answers with its documented read response instead of demanding authentication
