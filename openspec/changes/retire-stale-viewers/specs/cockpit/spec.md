# Spec Delta — cockpit

## ADDED Requirements

### Requirement: A read-only open retires prior blank viewers

When the Cases page opens a case read-only, the client SHALL offer the workspace's blank member sessions and the host SHALL retire every offered session that is still blank and carries a read-only binding to a run under that workspace, unless it is that run's owner. Retirement SHALL leave a session with a turn or a user-authored message, `state.session_id`, the case, and the workspace accounting unchanged. A retirement failure SHALL NOT prevent the view from being bound.

#### Scenario: A prior blank viewer is retired

- **WHEN** a case is opened read-only and the workspace contains a blank member whose effective working directory is a run under the workspace and whose recorded owner is another session
- **THEN** the host archives that member, and the next new session cannot reuse it

#### Scenario: Another case's viewer

- **WHEN** the Cases page opens case A and the workspace contains a blank viewer bound to case B
- **THEN** the viewer is retired too, because DSH's reuse ignores the effective directory

#### Scenario: The owner's blank session is not retired

- **WHEN** the candidate's bound run records that session as its owner, or the candidate has a `turn/start` or a user-authored message
- **THEN** a read-only open leaves that session untouched and it remains readable

#### Scenario: Retirement is best-effort

- **WHEN** archiving a candidate fails, the candidate list or a candidate log cannot be read, or the retirement budget runs out
- **THEN** the view is still bound and the case is still readable
