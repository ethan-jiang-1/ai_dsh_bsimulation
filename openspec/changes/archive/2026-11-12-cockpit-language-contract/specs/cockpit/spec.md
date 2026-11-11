# Spec Delta — cockpit

## RENAMED Requirements

- FROM: `### Requirement: Chinese copy keeps identifiers in English`
- TO: `### Requirement: Every cockpit string is bilingual and key-complete`

## MODIFIED Requirements

### Requirement: Every cockpit string is bilingual and key-complete

Every user-facing client string SHALL be a `bizsim` dictionary key present in
both `zh` and `en`; the bundle SHALL NOT ship literal user copy. The `zh` copy
SHALL translate prose, actions, states, and help, and SHALL keep `BizSim`, `DSH`,
`FINAL`, `DECISION.json`, `D-*`, `B-*`, `SRC-*`, `DEC-*`, `PEV`, `run`, and
`schema` in English. The product name SHALL NOT be translated. Timestamps SHALL
render as locale-aware relative copy with the full value on the `title`.

#### Scenario: A Chinese brief

- **WHEN** the active locale is `zh`
- **THEN** the hero prose is Chinese and `FINAL`, `D-ID`, and `DEC` remain English

#### Scenario: Relative time

- **WHEN** the locale is `zh` and the brief carries an ISO timestamp
- **THEN** the visible copy is relative Chinese and the raw ISO is on the element title

#### Scenario: Dictionary parity

- **WHEN** the `bizsim` dictionaries register
- **THEN** `zh` and `en` have identical key sets and both keep the English identifiers

#### Scenario: A new string lands in both

- **WHEN** a change adds a user-facing client string
- **THEN** the same key exists in `zh` and `en` in that change, and the client
  source has no literal copy for it

#### Scenario: A missing key fails

- **WHEN** a static `tr(t, 'key')` or `t('key')` reference has no entry in one of
  the dictionaries
- **THEN** the client contract test fails

#### Scenario: A Chinese literal outside the dictionary

- **WHEN** a client part outside `10-dictionaries-zh.js` carries a CJK literal
- **THEN** the client contract test fails

### Requirement: The new-simulation entry states the task before asking for input

The `新建推演` form SHALL state, before any field, what BizSim evaluates (one
decision inside an existing business plan), what it needs (a decision question
plus readable plan text or file), what it delivers (a decision brief and a
one-page FINAL with provenance), and who decides (a named human; the system only
recommends). It SHALL also state the non-goals: no forecast, no professional
sign-off, no automatic adoption. It SHALL also offer the case language.

#### Scenario: First screen states the task

- **WHEN** the form opens with no input
- **THEN** the visible copy names the evaluated decision, the required inputs, the deliverable, the human decider, and the non-goals

#### Scenario: The task statement adds no input

- **WHEN** the task statement is rendered
- **THEN** the form keeps its existing fields and adds only the language choice

#### Scenario: The copy is localized

- **WHEN** the locale is `zh` or `en`
- **THEN** the task statement comes from that locale's dictionary and both dictionaries carry the same keys

#### Scenario: The language defaults to the active locale

- **WHEN** the form opens in a `zh` or `en` UI
- **THEN** the language selector shows that locale, with `zh` when no locale is resolved

#### Scenario: An English case from a Chinese UI

- **WHEN** the user selects `English` and submits a valid form
- **THEN** the create request carries `language: en` and the case records it
