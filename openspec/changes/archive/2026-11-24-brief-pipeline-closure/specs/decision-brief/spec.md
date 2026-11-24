## ADDED Requirements

### Requirement: Every authored against row is an object

Every `against.dissent[]` and `against.red_team[]` row in `assessment/DECISION.json` SHALL be a JSON object. Validation SHALL name the indexed row (`against.dissent[<index>]`, `against.red_team[<index>]`) and SHALL NOT accept a null or scalar row, because every renderer reads those rows by field.

#### Scenario: A null dissent row

- **WHEN** `assessment/DECISION.json` carries `against.dissent: [null]`
- **THEN** validation fails naming `against.dissent[0]`, readiness is `not_ready`, and the brief gate returns `ok: false`

#### Scenario: A scalar red-team row

- **WHEN** `against.red_team` is `["x"]`
- **THEN** validation fails naming `against.red_team[0]` and `bsim brief --write` writes no file

#### Scenario: A well-formed against block

- **WHEN** every dissent and red-team row is an object
- **THEN** validation keeps its previous verdict and the rendered brief is byte-identical

### Requirement: A rendered brief cell is grammar-safe

Every table cell the brief renderer writes SHALL escape the cell separator (`|` as `\|`) and fold CR/LF to a space, so the region the writer produces is re-readable by the same parser. A cell value SHALL NOT be able to change the row's column count.

#### Scenario: A pipe in a change cell

- **WHEN** a `change[]` cell carries `A | B`
- **THEN** `bsim brief --write` writes the escaped cell and the brief gate reads the region back without a `G11` width error

#### Scenario: A newline in a cell

- **WHEN** a change cell carries a line break
- **THEN** the rendered row keeps its column count and the cell text is one line

### Requirement: The brief region marker is structure, never a mention

The rendered region SHALL be delimited by a marker that is a standalone line of structure: not inside a fenced block, not inside an open HTML comment, and not a mention inside an inline-code span. `readRegion` SHALL return `null` when only such a mention exists. The `brief` and `final` gates SHALL convert a grammar failure while reading the region into an error row and SHALL NOT throw `GrammarError` out of the gate.

#### Scenario: An inline-code mention of the marker

- **WHEN** ASSESSMENT prose contains the marker inside a backtick span before the real region
- **THEN** `readRegion` selects the real region and `bsim brief --write` leaves the mention byte-identical

#### Scenario: A commented marker

- **WHEN** the marker appears on its own line inside an open HTML comment
- **THEN** `readRegion` returns `null` for that span

#### Scenario: A malformed document

- **WHEN** the target document carries an unclosed fence
- **THEN** the `brief` gate returns `{ ok: false, errors }` naming `G4` instead of throwing
