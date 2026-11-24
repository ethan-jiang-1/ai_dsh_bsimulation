## ADDED Requirements

### Requirement: A cockpit document degrades an unreadable artifact

The projection and process documents SHALL report a case artifact that cannot be read (a directory, an unreadable file) as an error row naming the path, and SHALL NOT let the read failure escape the builder. A healthy case's payload SHALL be unchanged.

#### Scenario: The decisions ledger is a directory

- **WHEN** `decisions/DECISIONS.md` is a directory
- **THEN** `buildProjection` and `buildProcessDetail` return a payload whose `errors` name the ledger, and neither throws
