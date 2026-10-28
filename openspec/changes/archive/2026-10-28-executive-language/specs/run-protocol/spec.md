## ADDED Requirements

### Requirement: User-facing run output is Chinese with English identifiers

The Lead, Analyst, Critic, Panelist, and Validator SHALL write user-facing prose in Simplified Chinese and SHALL keep identifiers, enums, file names, and code in English. A brief, a verdict rationale, a crux reason, or a gap impact SHALL NOT be emitted as an English paragraph.

#### Scenario: A manager reads a panel verdict

- **WHEN** a panelist writes `panel/verdicts/<lens>.json`
- **THEN** its `rationale` and `dissent_note` prose is Chinese
- **AND** its `verdict` enum stays English

#### Scenario: An English paragraph survives

- **WHEN** the read-through finds a user-facing English paragraph
- **THEN** the preset rule or the communication reference is corrected before the change lands

### Requirement: Each completed phase ends with a five-line executive brief

After a phase that produces a user-visible result, the Lead SHALL post one brief with five labelled lines: progress, conclusion, basis, what the human must decide, and reliability. The brief SHALL NOT name tools, commands, file paths, gates, or schema fields.

#### Scenario: Simulation completes

- **WHEN** the simulation phase completes
- **THEN** the Lead posts one five-line brief
- **AND** names the next checkpoint or says no human input is needed

#### Scenario: A malformed brief

- **WHEN** a brief omits or reorders a line
- **THEN** the cockpit keeps the original text and marks the brief incomplete
- **AND** the run does not block

### Requirement: Each human checkpoint is one decision card

H0, H1, and H2 SHALL each be one `ask_user_question` call with one question, finite declared options, a recommended option first when one exists, and one consequence sentence per option. The run SHALL NOT ask a checkpoint question mid-phase or split one checkpoint across cards.

#### Scenario: H2 adoption

- **WHEN** the run reaches the H2 disposition
- **THEN** the Lead sends one card whose options map to `adopt|revise|alternative|reject`

#### Scenario: A mid-phase question would help

- **WHEN** an answer would be useful between checkpoints
- **THEN** the Lead records an assumption, a gap, or a block instead of asking
