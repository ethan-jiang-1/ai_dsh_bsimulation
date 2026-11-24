## ADDED Requirements

### Requirement: init refuses a question that would break RUN.md structure

`bsim init` SHALL validate the rendered `RUN.md` before publishing a case, and SHALL refuse a `--question` whose text changes the document's structure (a fence, an unclosed HTML comment, or a table row). A refusal SHALL name `question`, exit non-zero, and leave no `case-*` directory. A question that renders a legal RUN.md SHALL be accepted unchanged and remain readable after H0 confirmation.

#### Scenario: A structural question

- **WHEN** `--question` is a bare code fence, an unclosed comment marker, or a pipe-only row
- **THEN** `bsim init` exits non-zero naming `question` and no case directory exists

#### Scenario: A legal question

- **WHEN** `--question` is ordinary prose
- **THEN** the run is created and `readQuestion` returns the exact text after H0
