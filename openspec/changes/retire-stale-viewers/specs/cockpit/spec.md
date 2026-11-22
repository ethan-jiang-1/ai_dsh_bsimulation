# Spec Delta — cockpit

## ADDED Requirements

### Requirement: A read-only open retires prior blank viewers

When a case is opened read-only, the client SHALL offer the workspace's blank member sessions and the host SHALL retire every offered session that is still blank, bound to that case, and owned by another session. Retirement SHALL leave the run owner, a session with a turn or a user-authored message, `state.session_id`, the case, and the workspace accounting unchanged. A retirement failure SHALL NOT prevent the view from being bound.

#### Scenario: A prior blank viewer is retired

- **WHEN** a case is opened read-only and the workspace still contains a blank member whose effective working directory is that case and whose recorded owner is another session
- **THEN** the host archives that member, and the next new session cannot reuse it

#### Scenario: The owner's blank session is not retired

- **WHEN** the run's recorded owner is a blank workspace member, or a member has a `turn/start` or a user-authored message
- **THEN** a read-only open leaves that session untouched and it remains readable

#### Scenario: Retirement is best-effort

- **WHEN** archiving a candidate fails or the candidate list cannot be resolved
- **THEN** the view is still bound and the case is still readable
