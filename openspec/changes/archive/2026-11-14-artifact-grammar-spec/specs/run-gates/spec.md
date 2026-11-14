# Spec Delta — run-gates

## MODIFIED Requirements

### Requirement: A gate reads document structure, not fenced text

A gate that requires a Markdown section, a table, or a key line SHALL accept it
only when the artifact grammar accepts it: the construct is a real block outside
fenced code; a table has a header row, a delimiter row, and body rows of equal
width; and a key line matches `- key: value` with a case-insensitive key. A
fenced example, a prose mention, or a quoted copy SHALL NOT satisfy any
structural read in any gate. The grammar and its rule ids live in
`docs/design/85-artifact-grammar.md`.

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

#### Scenario: A real heading still passes

- **WHEN** the required heading is a real `##` section and the rest of the
  document is valid
- **THEN** the gate passes

## ADDED Requirements

### Requirement: The artifact grammar is one contract

The product SHALL read case documents through one grammar, identified by rule
ids `G1`–`G20` in `docs/design/85-artifact-grammar.md`. A gate SHALL NOT infer
structure from raw text. A document that violates a grammar rule SHALL fail the
gate that reads it, naming the rule id, rather than being silently skipped. The
grammar SHALL cover encoding and line endings, blocks and fences, sections and
duplicate headings, tables, key lines, path identity, and document writes.

#### Scenario: A duplicate sibling heading fails with its rule id

- **WHEN** a document carries two sibling headings with the same normalised text
- **THEN** the gate that reads that section fails naming `G8`

#### Scenario: A malformed table fails with its rule id

- **WHEN** a body row has fewer cells than the table header
- **THEN** the gate that reads the table fails naming `G11`

#### Scenario: A differently-cased key is still read

- **WHEN** a header key is written as `Outcome_Kind` instead of `outcome_kind`
- **THEN** the header read returns the value under the normalised key (`G15`)

#### Scenario: A document outside the case root fails

- **WHEN** a receipt names a FINAL under another workspace's same-named case
- **THEN** the read fails naming `G17`
