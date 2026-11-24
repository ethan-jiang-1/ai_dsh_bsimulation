## ADDED Requirements

### Requirement: The decision page never renders a case scalar as structure

`bsim pack` SHALL fold line breaks and strip a leading block marker from every case scalar it renders, and SHALL report `degraded: true` naming `assessment/DECISION.json` when the authored brief carries a multi-line scalar.

#### Scenario: A folded confidence reason

- **WHEN** the brief's `call.confidence_reason` carries a newline and a heading
- **THEN** the page is degraded, names the brief, and contains no injected heading

#### Scenario: A legal brief

- **WHEN** every scalar is a single line
- **THEN** the page bytes are unchanged
