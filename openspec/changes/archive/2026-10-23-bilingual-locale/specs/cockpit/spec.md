# cockpit Delta

## ADDED Requirements

### Requirement: Chinese copy keeps identifiers in English

When the active locale is Chinese, cockpit copy SHALL translate prose, actions, states, and help, and SHALL keep `BizSim`, `DSH`, `FINAL`, `DECISION.json`, `D-*`, `B-*`, `SRC-*`, `DEC-*`, `PEV`, `run`, and `schema` in English. The product name SHALL NOT be translated. The `zh` and `en` dictionaries SHALL carry the same key set.

#### Scenario: A Chinese brief

- **WHEN** the active locale is `zh`
- **THEN** the hero prose is Chinese and `FINAL`, `D-ID`, and `DEC` remain English

#### Scenario: Dictionary parity

- **WHEN** the `bizsim` dictionaries register
- **THEN** `zh` and `en` have identical key sets and both keep the English identifiers
