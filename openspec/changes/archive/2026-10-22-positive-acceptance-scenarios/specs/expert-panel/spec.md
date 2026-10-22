## MODIFIED Requirements

### Requirement: Verdicts are independent and structured

Each panelist SHALL write exactly one `panel/verdicts/<lens>.json` with verdict,
confidence, top strengths, top risks, must-answer questions, kill criteria, and
Basis references. A panelist SHALL NOT read another verdict.

#### Scenario: Fewer than three verdicts

- **WHEN** a panel gate runs with fewer than three verdicts
- **THEN** the gate fails and the Lead discloses the missing lens

#### Scenario: Three structured verdicts pass

- **WHEN** `panel/RUBRIC.md`, `panel/brief.md`, and `panel/PANEL.md` exist and
  three verdict files carry every required key
- **THEN** `bsim check --gate panel` passes
