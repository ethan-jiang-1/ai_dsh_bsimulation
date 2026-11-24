## ADDED Requirements

### Requirement: A path target is a string without NUL

`assertContainedPath` SHALL refuse a target that is not a string or that contains a NUL byte, naming `G17`, before any fs call.

#### Scenario: A numeric target

- **WHEN** a caller passes `42` as a target
- **THEN** containment fails with `G17` rather than coercing the number
