## ADDED Requirements

### Requirement: An accepted question reads back verbatim

`bsim init` SHALL refuse a question whose shape the Markdown grammar would reinterpret (leading ATX heading, comment, fence, or four-space indent), and SHALL accept a question only when `## Decision question` reads it back verbatim after H0.

#### Scenario: A heading-looking question

- **WHEN** `--question '# Foo bar'`
- **THEN** init refuses and leaves no case directory

#### Scenario: A benign question

- **WHEN** the question contains CJK, `>`, inline code, or a `#hashtag`
- **THEN** init accepts and the confirmed case reads it back verbatim
