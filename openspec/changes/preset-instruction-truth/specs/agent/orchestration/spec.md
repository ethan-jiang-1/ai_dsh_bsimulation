# Spec Delta

## MODIFIED Requirements

### Requirement: Shipped carriers stay aligned with phase and gate contracts

Every non-terminal phase transition in the machine `TRANSITIONS` table SHALL be
reachable through an `advance --to <phase>` instruction in the shipped Lead
skills, every shipped gate template SHALL match the exact required headings its
gate enforces, and every command, option, tool, roster entry, and method name a
preset/skill/scaffold prints SHALL exist in the shipped CLI, gate, tool face, or
skill catalog.

#### Scenario: Every phase is reachable from a shipped Lead skill and templates match gate headings

- **WHEN** shipped Lead skills and scaffold templates are compared against `TRANSITIONS` and gate required-section constants
- **THEN** every transition target (including `basis`) appears in a shipped skill and every required template heading matches its gate constant verbatim

#### Scenario: A printed option, tool, roster entry, or method name is real

- **WHEN** the Lead persona offers an H1 option, a skill names a method or a
  research-plan field, a lane README names a tool, a roster row names its
  children, or a phase table names a decision phase
- **THEN** the option is in `DECISION_OPTIONS`, the method resolves to a shipped
  skill, the tool is mounted on the preset, the roster includes every child the
  gates require, and the phase is legal for that decision type
