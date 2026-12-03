# Spec Delta

## MODIFIED Requirements

### Requirement: Write routes require the host's authenticated caller

Every `/bizsim/*` route that creates or modifies product or host state SHALL apply the host's own caller decision (its request rejection: trust fence and cookie/Peer authentication) before reading input or taking effect, and SHALL answer with that decision's status. Read routes keep the documented local-dev behaviour.

#### Scenario: An unauthenticated write is rejected and writes nothing

- **WHEN** a request without a valid cookie reaches `POST /bizsim/cases/new`, `POST /bizsim/run-settings`, `POST /bizsim/workspace/default`, `POST /bizsim/session/enter`, or `POST /bizsim/intake/import`
- **THEN** the route answers 401 and creates no case, no settings file, no workspace registration, no session binding, and no workspace inbox

#### Scenario: An authenticated caller keeps today's behaviour

- **WHEN** the same write routes receive a caller the host accepts
- **THEN** they return their documented 200/201 responses and perform their effect exactly as before

## ADDED Requirements

### Requirement: Host intake import route stages external sources into a workspace inbox

`POST /bizsim/intake/import` SHALL require POST and the host's authenticated caller, validate the target workspace (refusing DSH internal default workspaces and protected roots), delegate to the shared intake ingest kernel to copy and convert an external local file or directory into `<workspace>/runs/_inbox-<id>/`, and return workspace-relative paths (`inboxRel`, `manifestRel`, `bpRel`) plus conversion and warning summaries without leaking host absolute paths.

#### Scenario: Authenticated import stages an external directory and returns workspace-relative summary

- **WHEN** an authenticated `POST /bizsim/intake/import` submits a valid BizSim workspace and an external directory containing business documents
- **THEN** the route answers `201` with workspace-relative `inboxRel`, `manifestRel`, `bpRel`, file conversion counts, and warning details while leaving the source directory untouched

#### Scenario: Invalid method, bad payload, DSH default workspace, or unsafe source fails closed

- **WHEN** `POST /bizsim/intake/import` receives a non-POST method, malformed JSON, DSH `default-workspace`, standalone `.xlsx`, or a protected/missing source path
- **THEN** the route answers `405` or `400` with a machine-readable `code` and creates no inbox directory
