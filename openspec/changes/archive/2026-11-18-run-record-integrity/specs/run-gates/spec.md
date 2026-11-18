## MODIFIED Requirements

### Requirement: A gate reads document structure, not fenced text

A gate that requires a Markdown section, a table, or a key line SHALL accept it only when
the grammar accepts it: a real block outside fenced code, a table with header, delimiter,
and equal-width rows, or a case-insensitive `key: value` line (`G14`). A required section
SHALL carry content — prose lines or table data rows; headings, table scaffolds, and
fences alone SHALL NOT satisfy it. A row register SHALL NOT carry one id twice: a duplicate
`D-*` id is a structure error, and a lookup SHALL never silently keep one of the rows.
Fenced examples and quoted copies SHALL NOT satisfy any structural read in any gate,
including `panel`.

#### Scenario: A fenced heading does not satisfy the gate

- **WHEN** the required heading appears only inside a fenced code block
- **THEN** the gate fails naming the missing section

#### Scenario: A fenced table does not satisfy the gate

- **WHEN** a document's only table for the required section sits inside a fenced
  code block
- **THEN** the gate fails as if the section had no table

#### Scenario: A fenced phase line does not satisfy structure

- **WHEN** `CURRENT.md` records a stale phase and the expected phase appears only
  inside a fenced block
- **THEN** the structure gate fails

#### Scenario: A fenced panel brief or report does not satisfy panel

- **WHEN** `panel/brief.md` or `panel/PANEL.md` places its labeled fields or
  report sections only inside a fenced code block
- **THEN** `bsim check --gate panel` fails and does not accept the fenced content

#### Scenario: A real heading still passes

- **WHEN** the required heading is a real `##` section and the rest of the
  document is valid
- **THEN** the gate passes

#### Scenario: An empty required section does not satisfy the gate

- **WHEN** a required section's body is empty, or holds only a fenced block or a
  heading
- **THEN** the gate fails naming the section as empty

#### Scenario: A table scaffold is not content

- **WHEN** a required table keeps its header and delimiter but has no data row
- **THEN** the gate fails naming the section as having no data rows

#### Scenario: A duplicate register id

- **WHEN** `assessment/DECISIONS.md` carries the same `D-*` id twice
- **THEN** the assessment gate fails naming the duplicated id
