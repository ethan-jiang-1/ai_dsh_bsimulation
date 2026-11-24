## ADDED Requirements

### Requirement: A process step's state is derived from its artifact kind

The projection's `process.steps` SHALL report `ran` only when the step's artifact is a regular file (or, for a directory-backed step, a directory), `missing` when absent, and `unreadable` when it exists with the wrong kind.

#### Scenario: A directory where a file belongs

- **WHEN** `basis/BASIS.md` is a directory
- **THEN** the basis step reports `unreadable`
