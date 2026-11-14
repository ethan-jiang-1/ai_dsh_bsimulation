## MODIFIED Requirements

### Requirement: A gate reads document structure, not fenced text

A gate that requires a Markdown section, a table, or a key line SHALL accept it
only when the artifact grammar accepts it: the construct is a real block outside
fenced code; a table has a header row, a delimiter row, and body rows of equal
width; and a key line matches `- key: value` (or `* key: value`) or a top-level
header `key: value` before the first section with a case-insensitive key (`G14`).
A fenced example, a prose mention, or a quoted copy SHALL NOT satisfy any
structural read in any gate, including `panel`. The grammar and its rule ids live
in `docs/design/85-artifact-grammar.md`.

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

### Requirement: The artifact grammar is one contract

The product SHALL read and write case documents through one channel governed by
rule ids `G1`–`G20` in `docs/design/85-artifact-grammar.md`. A gate or case
helper SHALL NOT infer Markdown structure from raw text. Every public structural
query — including section reads, sectionless and sectioned table reads, row
registers (`registerRows`/`tableRows`), and header key reads
(`topHeaderValue`/`headerValue`) — SHALL fail closed with `GrammarError` naming
the violated rule (`G4`, `G8`, `G11`, `G12`, `G13`, `G15`, `G16`) rather than
returning partial rows or reading header keys past the first section. Path
containment and document writes SHALL enforce `G17`–`G20` and surface those rule
ids on containment, symlink, atomic-write, or transactional-rollback failure.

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
