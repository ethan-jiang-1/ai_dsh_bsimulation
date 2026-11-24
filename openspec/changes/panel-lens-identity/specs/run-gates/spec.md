## ADDED Requirements

### Requirement: A panel seat is a distinct lens with a declared verdict

The panel gate SHALL count a seat by its `lens` field, require at least three distinct lenses, and reject a verdict value outside `support|strong_support|conditional|oppose|strong_oppose`.

#### Scenario: Three files, one lens

- **WHEN** three verdict files carry `lens: "cfo"`
- **THEN** the panel gate fails naming `panel needs >=3 distinct lenses; found cfo, cfo, cfo`

#### Scenario: An unknown verdict

- **WHEN** a verdict file carries `verdict: "mostly_yes"`
- **THEN** the panel gate fails naming the file and the value

#### Scenario: A legal panel

- **WHEN** three files carry distinct lenses and one of the five values
- **THEN** the panel gate keeps its previous verdict
