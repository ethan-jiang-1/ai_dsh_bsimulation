## ADDED Requirements

### Requirement: The Lead reads and searches only the workspace, the attachment store, and human-given paths

The Lead persona SHALL confine `bash` searches and file reads to the project workspace, the host attachment store, and paths a human explicitly provides. The `start` skill SHALL include a missing-material branch: when an attachment is a manifest whose referenced body files are not in the workspace or attachments, it lists what is missing and asks the human for the file or an explicit path (requesting free-text input) instead of scanning the filesystem.

#### Scenario: Missing BP material asks instead of scanning

- **WHEN** an attachment is a source manifest whose referenced body files exist neither in the workspace nor in the attachment store
- **THEN** the start skill lists the missing items and asks the human for the file or an explicit path, and no host-home search runs

#### Scenario: The persona states the containment boundary

- **WHEN** the Lead persona's startup routing line is inspected
- **THEN** it confines searches and reads to the workspace, the attachment store, and human-given paths, and says to ask for missing material instead of scanning
