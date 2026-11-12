# Spec Delta — cockpit

## MODIFIED Requirements

### Requirement: The run settings page is a right-sidebar page

The client SHALL register a right-sidebar page with three groups: pace
(`auto`, `fast`, `medium`, `slow`, `custom`), evidence (`auto`, `bp_only`,
`public_research`, `internal_data`, `named_human`, `custom`), and delivery
(`auto`, `brief`, `one_pager`, `board_memo`, `custom`), each defaulting to
`auto`. A `custom` value SHALL require non-empty text: the page shows an inline
error and does not save it, and the route refuses it. The page SHALL NOT offer a
language control; a composer entry SHALL open it in the right sidebar.

#### Scenario: The page opens from the composer

- **WHEN** the human activates the composer settings entry
- **THEN** the right sidebar shows the run-settings page

#### Scenario: Defaults are auto

- **WHEN** no settings file exists
- **THEN** all three groups read `auto`

#### Scenario: A custom value is kept

- **WHEN** the human types a custom pace and saves
- **THEN** the file stores the custom text and the group shows it

#### Scenario: No language control

- **WHEN** the page renders
- **THEN** it offers no language selector

#### Scenario: An empty custom is not saved

- **WHEN** the human selects `custom` for pace, evidence, or delivery and writes
  no requirement
- **THEN** the group shows an inline error, the page sends no save for that
  value, and a direct `POST /bizsim/run-settings` that carries it is refused
  with a readable error and leaves the file unchanged

#### Scenario: Named human is selectable

- **WHEN** the human chooses the evidence option `named_human` and saves
- **THEN** the file stores `evidence: named_human` and the group shows it

## ADDED Requirements

### Requirement: Run settings resolve to one posture vocabulary

Every settings value SHALL resolve through one table: pace `fast` →
`quick_review`, `medium` → `stress_test`, `slow` → `decision_review`; the
evidence and delivery enums copy to the posture; `auto` SHALL be derived by H0.
A `custom` value SHALL resolve to the closest legal enum with its text copied
into that row's `note`; an empty custom is not a requirement. The H0 card SHALL
state the resolved posture, and a value that cannot resolve SHALL be raised
there rather than by the `frame` gate.

#### Scenario: Every option resolves

- **WHEN** the mapping is checked against the three settings enums
- **THEN** every value names a legal run type or posture value, or an explicit
  H0 derivation, and no value is unmapped

#### Scenario: A custom requirement keeps its text

- **WHEN** the human saves `evidence: custom` with "three customer calls"
- **THEN** H0 resolves the closest legal evidence value, records
  `source: declared`, copies the text into `note`, and the `frame` gate passes

#### Scenario: Named human reaches the posture

- **WHEN** the human saves `evidence: named_human`
- **THEN** H0 writes `evidence: named_human` in the posture table

#### Scenario: The frame gate stays the backstop

- **WHEN** a frame copies `custom` into the evidence value column
- **THEN** the `frame` gate still fails naming the value
