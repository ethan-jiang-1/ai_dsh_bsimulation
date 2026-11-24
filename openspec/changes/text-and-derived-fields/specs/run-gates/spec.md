## ADDED Requirements

### Requirement: CURRENT.md is derived, singular, and complete

CURRENT.md SHALL carry each derived field line at most once, and its `## Question` section and `posture` line SHALL equal what the case currently derives. A repeat, a forged question, or a forged posture SHALL fail the structure gate.

- The required-path check SHALL treat `panel/verdicts` and `candidates/<id>/pev/c` as directories by contract, and every other required path as a regular file.

#### Scenario: A repeated field

- **WHEN** CURRENT.md carries two `- phase:` lines
- **THEN** the structure gate fails naming the repeated field

#### Scenario: A forged posture

- **WHEN** the `posture` line differs from `postureSummary(run)`
- **THEN** the structure gate fails

#### Scenario: A forged question

- **WHEN** the `## Question` section differs from the case's question
- **THEN** the structure gate fails
