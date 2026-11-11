# Spec Delta — decision-brief

## MODIFIED Requirements

### Requirement: The decision pack renders one page from case files

`bsim pack <runDir>` SHALL render one Markdown page in the case language (`zh`
by default) with the decision question, the recommendation and confidence, up
to three reasons, the top risk,
the open gaps, the ask, and the review line, followed by an appendix of
evidence, scenarios, panel, and validation. The page footer SHALL carry
`FINAL`, the run id, the data cut-off, and the brief digest. The command SHALL
write only `--out` (or stdout) and SHALL NOT write the case.

#### Scenario: A ready case

- **WHEN** a v9+ case with `language: zh` has a complete brief
- **THEN** the pack carries the seven first-page blocks and the four appendix
  blocks in Chinese
- **AND** the footer names `FINAL`, the run id, `as_of`, and the digest

#### Scenario: A ready English case

- **WHEN** a v9+ case with `language: en` has a complete brief
- **THEN** the pack's blocks and labels are English
- **AND** the identifiers (`FINAL`, ids, paths, hashes) stay English

#### Scenario: No `--out`

- **WHEN** the command runs without `--out`
- **THEN** the page goes to stdout and the case is byte-identical afterwards

### Requirement: The decision pack degrades explicitly instead of inventing

A `legacy` case, a `not_ready` case, or a page field the brief does not carry
SHALL render an explicit marker in the case language (`旧版（schema < 9）` /
`未就绪` with `- 缺：<field>` / `未提供` for `zh`; `Legacy (schema < 9)` /
`Not ready` with `- Missing: <field>` / `Not provided` for `en`) and SHALL NOT
write a fabricated number, recommendation, or owner.

#### Scenario: A legacy case

- **WHEN** `run_schema_version < 9`
- **THEN** the pack says the case is legacy in the case language and links
  `FINAL` instead of rendering a call

#### Scenario: A missing gap owner

- **WHEN** a gap has no owner or due date
- **THEN** the row says the case language's "not provided" marker and the pack
  still renders

#### Scenario: An English not-ready case

- **WHEN** a v9+ `language: en` case has no valid brief
- **THEN** the page says `Not ready` and `- Missing: assessment/DECISION.json`
