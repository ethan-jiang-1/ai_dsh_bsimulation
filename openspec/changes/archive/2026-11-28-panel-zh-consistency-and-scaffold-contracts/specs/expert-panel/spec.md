## MODIFIED Requirements

### Requirement: The chair preserves dissent

`panel/PANEL.md` SHALL report consensus, dissent, conditions, and unanswered questions without averaging or hiding disagreement. When verdicts are not unanimous, consensus SHALL indicate split opinion (English or Chinese) and dissent SHALL name substantive disagreement; each labelled section SHALL carry a non-placeholder line.

#### Scenario: Strong opposition

- **WHEN** any verdict is `strong_oppose`
- **THEN** the H1 card offers collect-more-evidence, rerun-with-changed-assumption, or proceed-with-conditions

#### Scenario: A labelled chair report

- **WHEN** the chair writes a `PANEL.md` with the four labelled sections and
  content in each
- **THEN** `bsim check --gate panel` passes

#### Scenario: A missing section

- **WHEN** one of the four labelled sections is absent, empty, or a placeholder
- **THEN** `bsim check --gate panel` fails naming the section

#### Scenario: The skill states the contract

- **WHEN** the `simulate` skill is read
- **THEN** it names the four sections the chair must write

#### Scenario: A consensus that contradicts the verdicts

- **WHEN** the verdicts agree on `conditional` and the chair writes `approve`, or the
  verdicts differ and the chair writes a single verdict with `none` dissent
- **THEN** `bsim check --gate panel` fails naming the chair line

#### Scenario: Chinese split consensus and dissent agreement

- **WHEN** verdicts differ on a `language: zh` run and `PANEL.md` writes Chinese split consensus with substantive dissent
- **THEN** `bsim check --gate panel` passes
- **AND** writing Chinese false unanimity (`全票一致通过`) or empty dissent (`无`/`无分歧`) still fails
