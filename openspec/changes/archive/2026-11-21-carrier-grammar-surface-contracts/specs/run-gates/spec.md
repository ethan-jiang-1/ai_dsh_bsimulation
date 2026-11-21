## MODIFIED Requirements

### Requirement: A gate reads document structure, not fenced text

A gate SHALL accept a required section, table, or key line only when the grammar accepts
it. A required section SHALL carry content — prose or data rows; headings, scaffolds,
fences, and HTML comments alone SHALL NOT satisfy it. A `##` section SHALL match at its
level and end at the next heading of level ≤ its own. A register SHALL NOT carry one id
twice. Fenced examples, comments, and quoted copies SHALL NOT satisfy any structural read,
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

#### Scenario: A commented heading or table

- **WHEN** a required heading or its only table appears inside an HTML comment
- **THEN** the gate fails as if the content were absent

#### Scenario: A deeper heading

- **WHEN** a required `##` section is written as `###`
- **THEN** the gate fails naming the missing section

#### Scenario: A level-1 heading ends a section

- **WHEN** a `##` section is empty and an `#` appendix with prose follows
- **THEN** the section is empty and the gate fails

#### Scenario: An escaped trailing pipe

- **WHEN** a table cell ends in `\|`
- **THEN** the cell keeps the pipe and the row is not truncated

#### Scenario: A fence inside an HTML comment

- **WHEN** an HTML comment block (`<!-- ... -->`) contains a fenced-code marker on
  one of its lines
- **THEN** the marker is comment content, not a fence: the document has no `G4`
  unclosed fence and the comment closes normally at its `-->`

#### Scenario: An inline-code comment marker

- **WHEN** an inline backtick code span such as `` `<!--` `` appears in ordinary
  prose
- **THEN** the span does not open an HTML comment, and no `G21` unclosed comment
  is reported
