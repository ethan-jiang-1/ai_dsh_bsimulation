## MODIFIED Requirements

### Requirement: A session without a case reads as empty, not as an error

When a session has no case bound, the cockpit read routes SHALL answer 404 with a
distinguishable `code`: `no-run`, `not-a-run`, or `run-set-as-workspace` when the
session workspace is a case directory. The client SHALL render an empty state
with a next step instead of an error; for `run-set-as-workspace` the body also
carries the parent project as `workspace`, and the panel names both directories. A
genuine failure SHALL show a human sentence with no HTTP status.

#### Scenario: The first screen before any case

- **WHEN** the Decision, Brief, or Process tab renders in a session with no bound run
- **THEN** it shows the no-case empty state and its next step, in the normal state
  colour, with no `HTTP <code>` text

#### Scenario: A session opened on the case directory

- **WHEN** the session's workspace path is a run set rather than a project
- **THEN** the route answers `run-set-as-workspace` with the parent directory, and
  the panel says the workspace is the case directory and names the project to open

#### Scenario: A broken case is still an error

- **WHEN** the route answers with any other failure
- **THEN** the panel shows the retry sentence without a status code, and the code
  is available for diagnosis

#### Scenario: The codes are distinguishable on the wire

- **WHEN** `/bizsim/projection` answers 404 for a session with no run, for a path
  that is not a run bundle, and for a path that is a case directory
- **THEN** the three bodies carry different `code` values

#### Scenario: A bound case is unaffected

- **WHEN** the session has a bound run
- **THEN** the same tabs render the projection as before
