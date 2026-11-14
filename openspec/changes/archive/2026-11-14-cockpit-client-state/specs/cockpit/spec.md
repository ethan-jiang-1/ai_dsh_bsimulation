# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: The cockpit has a cases home

The cockpit SHALL list project workspaces — user project directories whose `runs/` holds a marker or at least one run — and the runs inside each, read through the host projection only. It SHALL treat a run directory as a run, never as a project workspace; a registry row whose path is a run SHALL be ignored or labeled legacy. It SHALL NOT scan a runs root in the browser, and it SHALL offer the first-run picker when no project workspace is known. Each rendered run SHALL be identified by its run path; two runs in one workspace SHALL have distinct list identities, and an open in progress SHALL mark only the opened run. The current row SHALL be derived from the session's bound run (or its working directory), not the project workspace.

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

### Requirement: The process tab narrates phases and folds gate detail

The process projection SHALL expose one stage state per phase (`完成 / 进行中 / 返工 / 阻塞 / 待走 / 不适用`), a one-sentence summary, and an unresolved exception when one exists. The main process list SHALL NOT render gate names, `PASS`, or `FAIL`; the original gate attempts SHALL remain available under a collapsed technical detail. When the run is not ready but the process detail is readable, the tab SHALL keep the readiness state as a banner and render the fetched phase rail, gates, and checks rather than replacing the document with a single empty-state box.

#### Scenario: A reworked phase

- **WHEN** `check:panel` failed and a later attempt passed
- **THEN** the phase state is `返工` with the final result, and the failures appear only under the technical detail

#### Scenario: An unresolved exception

- **WHEN** the latest PEV verdict is `fail` and no later pass or human decision exists
- **THEN** the phase state is `阻塞`, the exception names what needs a human, and a next action is offered

#### Scenario: A quick review

- **WHEN** the run is `quick_review`
- **THEN** panel and PEV phases are `不适用` and do not read as failures

#### Scenario: A not-ready run

- **WHEN** the run's readiness is `not_ready` but the process detail is readable
- **THEN** the tab shows the readiness banner and the phase rail, gates, and checks
  it fetched

### Requirement: A session without a case reads as empty, not as an error

When a session has no case bound, the cockpit read routes SHALL answer 404 with a
distinguishable `code`: `no-run`, `not-a-run`, or `run-set-as-workspace` when the
session workspace is a case directory. The client SHALL render an empty state
with a next step instead of an error; for `run-set-as-workspace` the body also
carries the parent project as `workspace`, and the panel names both directories. A
genuine failure SHALL show a human sentence with no HTTP status. The client SHALL
retain the refusal's `workspace` value in its failure state so the panel can name
both paths.

#### Scenario: The first screen before any case

- **WHEN** the Decision, Brief, or Process tab renders in a session with no bound run
- **THEN** it shows the no-case empty state and its next step, in the normal state
  colour, with no `HTTP <code>` text

#### Scenario: A session opened on the case directory

- **WHEN** the session's workspace path is a run set rather than a project
- **THEN** the route answers `run-set-as-workspace` with the parent directory, and
  the panel says the workspace is the case directory and names the project to open

#### Scenario: The run-set refusal names both paths

- **WHEN** the client receives `run-set-as-workspace` with `workspace: <parent>`
- **THEN** the panel text names the case directory and `<parent>`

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
- **THEN** the panel reads that run

## ADDED Requirements

### Requirement: The cockpit stops polling when no subscriber remains

When the last projection subscriber unsubscribes, the client SHALL clear the poll
timer. A projection response that arrives after that SHALL update only the cache
and SHALL NOT re-arm the timer. A new subscription SHALL resume polling.

#### Scenario: A late response after unsubscribe

- **WHEN** a projection request is in flight and the last subscriber unsubscribes
  before the response arrives
- **THEN** the response updates the cache, no timer is armed, and no fetch follows

#### Scenario: A new subscriber resumes

- **WHEN** a subscriber attaches after the poll stopped
- **THEN** the client loads the projection again and resumes the interval
