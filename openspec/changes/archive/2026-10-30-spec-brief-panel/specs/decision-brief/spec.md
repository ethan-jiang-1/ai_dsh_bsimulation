## MODIFIED Requirements

### Requirement: FINAL carries a source map and settled judgments

For a v5+ run, `## Evidence map` SHALL be a `claim | basis | judgment | decision | evidence` table with at least one row and a non-empty claim. Every `D-*` in the source map and in `## Key judgments` SHALL be known and accepted/revised; every `DEC-*` SHALL exist.

#### Scenario: An unknown judgment

- **WHEN** FINAL cites `D-999` in key judgments
- **THEN** the final gate fails

#### Scenario: A rejected judgment

- **WHEN** FINAL cites a `rejected` D-ID in the source map
- **THEN** the final gate fails

#### Scenario: FINAL at reviewed

- **WHEN** the run is at `reviewed`, H2 is recorded, and FINAL has the sections and source map
- **THEN** the final gate passes

### Requirement: The decision pack degrades explicitly instead of inventing

A `legacy` case, a `not_ready` case, or a page field the brief does not carry SHALL render an explicit marker (`旧版（schema < 9）` / `未就绪` with `- 缺：<field>` / `未提供`) and SHALL NOT write a fabricated number, recommendation, or owner.

#### Scenario: A legacy case

- **WHEN** `run_schema_version < 9`
- **THEN** the pack says the case is legacy and links `FINAL` instead of rendering a call

#### Scenario: A missing gap owner

- **WHEN** a gap has no owner or due date
- **THEN** the row says `未提供` and the pack still renders
