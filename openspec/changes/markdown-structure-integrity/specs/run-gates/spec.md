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

### Requirement: The artifact grammar is one contract

The product SHALL read and write case documents through one channel governed by rule ids
`G1`–`G21` in `docs/design/85-artifact-grammar.md`, and no gate SHALL infer Markdown
structure from raw text. Every public structural query SHALL fail closed with
`GrammarError` naming the violated rule (`G4`, `G8`, `G11`–`G13`, `G15`, `G16`, `G21`).
Path containment and document writes SHALL surface `G17`–`G20` on containment, symlink,
atomic-write, or rollback failure.

#### Scenario: A duplicate sibling heading fails with its rule id

- **WHEN** a document carries two sibling headings with the same normalised text
- **THEN** any section or row-register read that touches it fails naming `G8`

#### Scenario: A malformed table fails with its rule id

- **WHEN** a body row has fewer cells than the table header in a sectioned or
  top-level table
- **THEN** the gate or register read fails naming `G11`

#### Scenario: A differently-cased key is still read

- **WHEN** a header key is written as `Outcome_Kind` instead of `outcome_kind`
- **THEN** the header read returns the value under the normalised key (`G15`)

#### Scenario: A duplicate header key fails with its rule id

- **WHEN** a document header carries two case-folded occurrences of the same key
- **THEN** the header read fails naming `G15`

#### Scenario: A misplaced header key inside a section fails with its rule id

- **WHEN** a required document header key is omitted before the first section and
  placed inside a `##` section body instead
- **THEN** the header read fails naming `G16`

#### Scenario: A document outside the case root fails

- **WHEN** a receipt names a FINAL under another workspace's same-named case
- **THEN** the read fails naming `G17`

#### Scenario: A symlink outside the case root fails with its rule id

- **WHEN** a target path inside a case traverses a symlink resolving outside the
  canonical case root
- **THEN** the read or write fails naming `G18`

#### Scenario: A failed multi-document write rolls back with its rule id

- **WHEN** one file commit fails partway through a multi-document case write
- **THEN** prior files are restored, temporary files are removed, and the error
  names `G20`

#### Scenario: An unclosed comment

- **WHEN** a document opens `<!--` and never closes it
- **THEN** any structural read of it fails naming `G21`

#### Scenario: A comment-only document is empty

- **WHEN** a document's only heading or table sits inside an HTML comment
- **THEN** the structural read sees no such block
