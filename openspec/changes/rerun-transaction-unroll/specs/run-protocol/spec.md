## ADDED Requirements

### Requirement: A rerun commits as one transaction

`bsim rerun` SHALL rotate the iteration directories and commit `state.json` plus the derived compass as one transaction. When the state commit fails after a rotation, the rotation SHALL be undone: the iteration directories SHALL be back in place, `history/iter-<old>` SHALL NOT exist unless it existed before, and neither `iteration` nor `revision` SHALL advance. The same case SHALL be rerunnable once the original cause is fixed.

#### Scenario: A failed state commit

- **WHEN** the state commit fails after the directories were rotated
- **THEN** the command exits non-zero and the iteration directories, `state.json`, and the history directory are as they were before the attempt

#### Scenario: Retrying after the cause is fixed

- **WHEN** the same case is rerun after the original cause is fixed
- **THEN** the rerun succeeds and advances exactly one iteration
