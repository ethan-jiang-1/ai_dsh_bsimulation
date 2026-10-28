## ADDED Requirements

### Requirement: The decision pack renders one page from case files

`bsim pack <runDir>` SHALL render one Markdown page with the decision question, the recommendation and confidence, up to three reasons, the top risk, the open gaps, the ask, and the review line, followed by an appendix of evidence, scenarios, panel, and validation. The page footer SHALL carry `FINAL`, the run id, the data cut-off, and the brief digest. The command SHALL write only `--out` (or stdout) and SHALL NOT write the case.

#### Scenario: A ready case

- **WHEN** a v9+ case has a complete brief
- **THEN** the pack carries the seven first-page blocks and the four appendix blocks
- **AND** the footer names `FINAL`, the run id, `as_of`, and the digest

#### Scenario: No `--out`

- **WHEN** the command runs without `--out`
- **THEN** the page goes to stdout and the case is byte-identical afterwards

### Requirement: The decision pack degrades explicitly instead of inventing

A `legacy` case, a `not_ready` case, or a page field the brief does not carry SHALL render an explicit marker (`旧版：仅 FINAL` / `未就绪：缺 <fields>` / `未提供`) and SHALL NOT write a fabricated number, recommendation, or owner.

#### Scenario: A legacy case

- **WHEN** `run_schema_version < 9`
- **THEN** the pack says the case is legacy and links `FINAL` instead of rendering a call

#### Scenario: A missing gap owner

- **WHEN** a gap has no owner or due date
- **THEN** the row says `未提供` and the pack still renders
