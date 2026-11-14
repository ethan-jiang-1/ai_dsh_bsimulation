# Spec Delta — run-gates

## ADDED Requirements

### Requirement: A gate reads document structure, not fenced text

A gate that requires a Markdown section or a document line SHALL accept it only
when it is a real heading/line outside fenced code blocks. A fenced example, a
prose mention, or a quoted copy SHALL NOT satisfy the gate. This applies at
least to the structure gate's `CURRENT.md` phase line, the assessment gate's
`## Core conclusion` and `## Human decisions needed`, and the basis gate's
`## Readiness Summary`.

#### Scenario: A fenced heading does not satisfy the gate

- **WHEN** the required heading appears only inside a fenced code block
- **THEN** the gate fails naming the missing section

#### Scenario: A real heading still passes

- **WHEN** the required heading is a real `##` section and the rest of the
  document is valid
- **THEN** the gate passes

#### Scenario: A fenced phase line does not satisfy structure

- **WHEN** `CURRENT.md` records a stale phase and the expected phase appears only
  inside a fenced block
- **THEN** the structure gate fails
