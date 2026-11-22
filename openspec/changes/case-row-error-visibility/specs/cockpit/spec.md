# Spec Delta — cockpit

## ADDED Requirements

### Requirement: An unreadable case row is named on its card

A case row whose bundle cannot be read SHALL render that failure as the card's
visible state: a localized unreadable line, the raw diagnostic available as a
detail rather than the only signal, and no enabled Open that would fail. The host
row shape SHALL NOT change, and a readable row SHALL keep its phase, readiness,
and Open behavior.

#### Scenario: A malformed row

- **WHEN** a case row carries an `error` from the host
- **THEN** its card renders the unreadable state and its Open is disabled

#### Scenario: A readable row

- **WHEN** the row has no error
- **THEN** the card shows phase, readiness, and a working Open as before

#### Scenario: A legacy or not-ready row without an error

- **WHEN** the row is legacy or not ready and carries no error
- **THEN** the card renders exactly as before

#### Scenario: The raw diagnostic is not the only signal

- **WHEN** the card renders an unreadable row
- **THEN** the visible line is localized copy and the raw parser text is a
  secondary detail, not the card's text
