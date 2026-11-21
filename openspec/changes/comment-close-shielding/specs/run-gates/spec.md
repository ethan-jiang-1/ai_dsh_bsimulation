# Spec Delta — run-gates

## MODIFIED Requirements

### Requirement: Inline code hides a table-cell pipe and comment opening

Inline backtick code spans SHALL hide `|` from table-cell splitting and `<!--`
from comment detection. A pipe inside a span SHALL be cell content, not a column
separator; an opening comment marker inside a span SHALL not open a comment. A
backslash-escaped pipe outside a span SHALL remain a literal cell character.
Fence precedence SHALL stay unchanged.

#### Scenario: A pipe inside inline code in a table cell

- **WHEN** a table cell contains an inline code span such as `` `basis|sources` ``
- **THEN** the span is one cell, the row has the header's width, and no G11 is reported

#### Scenario: An escaped pipe outside inline code

- **WHEN** a table cell ends in `\|`
- **THEN** the pipe stays in the cell and the row is not truncated

#### Scenario: An inline-code comment opening

- **WHEN** a cell or prose line contains `` `<!--` ``
- **THEN** it does not open an HTML comment, and no G21 is reported

## ADDED Requirements

### Requirement: Inline code hides a comment close

An inline backtick code span inside an open HTML comment SHALL hide `-->` from
comment closing. A `-->` outside a span SHALL close the comment; an unclosed
span SHALL stay literal text. Fence precedence SHALL stay unchanged.

#### Scenario: A comment close inside inline code

- **WHEN** an open HTML comment contains an inline code span with `-->`
- **THEN** the comment stays open and a heading/table hidden by it stays absent

#### Scenario: A normal comment close

- **WHEN** an open HTML comment contains `-->` outside an inline code span
- **THEN** the comment closes and the following text is visible
