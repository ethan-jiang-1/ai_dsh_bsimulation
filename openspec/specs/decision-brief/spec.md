# decision-brief Specification

## Purpose

Define the sole terminal deliverable and its provenance.

## Requirements

### Requirement: FINAL is the sole terminal deliverable

A `closed` run SHALL contain exactly one `deliverables/FINAL.md`. For v9+, FINAL SHALL carry `## Decision brief` in place of `## One-minute summary`; v8 and earlier SHALL keep the twelve current sections. FINAL SHALL NOT exist before the H2 `candidate_disposition` row is recorded, and SHALL be allowed at `reviewed`, `validated`, and `closed`.

#### Scenario: FINAL exists before closure

- **WHEN** FINAL exists and no `candidate_disposition` row is recorded, or the phase is earlier than `reviewed`
- **THEN** the structure gate fails

#### Scenario: FINAL exists after H2

- **WHEN** a run at `reviewed`, `validated`, or `closed` records a `candidate_disposition` decision and contains `deliverables/FINAL.md`
- **THEN** the structure gate passes

#### Scenario: A complete FINAL passes the final gate

- **WHEN** FINAL has every required section, no `TBD` or `TODO`, and the ledger holds a `candidate_disposition` row
- **THEN** `bsim check --gate final` passes and the run may advance to `closed`

#### Scenario: A v9 FINAL

- **WHEN** a v9 run has FINAL at reviewed with `## Decision brief` and H2 recorded
- **THEN** the final gate passes

#### Scenario: A v8 FINAL

- **WHEN** a v8 run has FINAL with the twelve sections including `One-minute summary`
- **THEN** the final gate passes and does not require `## Decision brief`

### Requirement: FINAL cites evidence and a human decision

Every material claim SHALL cite a `B-*`, `D-*`, or a named file. FINAL SHALL record a real
`DEC-*` in `## Human decision record`, disclose open gaps, and carry a non-empty
`## Evidence map`. The final gate SHALL require a `candidate_disposition` row, an
evidence-map reference, a `DEC-*` that exists in the ledger, and a non-empty `## Open gaps`.
The human record SHALL cite the H2 decision itself. Line-level citation quality stays
human review.

#### Scenario: A claim has no source

- **WHEN** FINAL's `## Evidence map` section has no reference row
- **THEN** the final gate fails naming the evidence map

#### Scenario: No H2 decision

- **WHEN** FINAL exists and `decisions/DECISIONS.md` has no
  `candidate_disposition` row
- **THEN** the final gate fails naming the missing disposition

#### Scenario: A populated map with an uncited claim

- **WHEN** the evidence map lists sources but a material claim lacks an inline
  reference
- **THEN** the H1 or H2 reviewer rejects the brief; the gate does not

#### Scenario: Human row cites no real decision

- **WHEN** `## Human decision record` has no `DEC-*` or names an id absent from
  the decision ledger
- **THEN** the final gate fails naming the human record

#### Scenario: Human row cites another decision

- **WHEN** `## Human decision record` names an existing `DEC-*` that is not the H2
  `candidate_disposition` row
- **THEN** the final gate fails naming the H2 decision

#### Scenario: Open gaps is empty

- **WHEN** the top-line outcome is removed and the same line appears under `## Open gaps`
- **THEN** the final gate fails naming the missing outcome

### Requirement: FINAL outcome matches the disposition

For a v5+ run, FINAL SHALL carry `- outcome_kind: adopted | revised | alternative | rejected` derived from the latest `candidate_disposition` (`adopt|revise|alternative|reject`). The line SHALL be in the document's top identity block, before the first `##` section; a section-body line SHALL NOT satisfy it. A missing or mismatched outcome SHALL fail the final gate; a `reject` SHALL NOT produce `adopted`.

#### Scenario: A reject outcome

- **WHEN** the latest disposition is `reject` and FINAL says `outcome_kind: adopted`
- **THEN** the final gate fails

#### Scenario: A matching outcome

- **WHEN** the latest disposition is `adopt` and FINAL says `adopted` in the top block
- **THEN** the outcome check passes

#### Scenario: A section-body outcome

- **WHEN** the top-line outcome is removed and the same line appears under `## Open gaps`
- **THEN** the final gate fails naming the missing outcome

### Requirement: FINAL carries a source map and settled judgments

For a v5+ run, `## Evidence map` SHALL be a `claim | basis | judgment | decision | evidence`
table with at least one row and a non-empty claim. Every `D-*` in the source map and in
`## Key judgments` SHALL be known and accepted/revised; every `DEC-*` SHALL exist, every
`B-*` SHALL resolve in `basis/basis.json`, every `SRC-*` in `basis/sources.json`, and every
named evidence file SHALL exist.

#### Scenario: An unknown judgment

- **WHEN** FINAL cites `D-999` in key judgments
- **THEN** the final gate fails

#### Scenario: A rejected judgment

- **WHEN** FINAL cites a `rejected` D-ID in the source map
- **THEN** the final gate fails

#### Scenario: FINAL at reviewed

- **WHEN** the run is at `reviewed`, H2 is recorded, and FINAL has the sections and source map
- **THEN** the final gate passes

#### Scenario: An unresolved basis or evidence reference

- **WHEN** a source-map row cites a `B-*` absent from `basis/basis.json`, or names an
  evidence file that does not exist in the case
- **THEN** the final gate fails naming the row and the reference

### Requirement: A v9 case has one authored decision brief

A v9 run SHALL author `assessment/DECISION.json` as the only brief source; gates and the projection SHALL read the JSON, not Markdown tables. `bsim brief <run> --write` SHALL render a marked `## Decision brief` region into ASSESSMENT and, when present, FINAL, refusing an invalid brief or a missing marker. `run_schema_version < 9` SHALL be brief-legacy and `--write` SHALL refuse it without migration.

#### Scenario: A v9 brief renders

- **WHEN** a v9 run has a valid `assessment/DECISION.json` and ASSESSMENT carries the region marker
- **THEN** `bsim brief <run> --write` replaces only the region and the rest of ASSESSMENT is byte-identical

#### Scenario: A legacy run is refused

- **WHEN** a run has `run_schema_version: 8` (or no version) and `bsim brief --write` is run
- **THEN** the command refuses, names the schema, and writes no file

#### Scenario: A missing marker is refused

- **WHEN** the target document has no marked `## Decision brief` region
- **THEN** the command refuses and writes no file

### Requirement: The brief carries the required depth by run type

The brief SHALL carry `call`, `criteria`, `crux`, `change`, `against`, `gaps`, `instrument`, `ask`, and `provenance`. The run type SHALL set the required depth: a `quick_review` may use `not_declared` where allowed; a `stress_test` SHALL have a falsifier or a named verification step; a `decision_review` SHALL have refs or owner+route for every crux, per-lens dissent or red-team kill criteria, and a review date.

#### Scenario: A quick review with declared gaps

- **WHEN** a `quick_review` has the required call, one crux, one change row, and an owned gap
- **THEN** the brief gate passes

#### Scenario: A decision review without process evidence

- **WHEN** a `decision_review` omits the review date, or a crux has neither refs nor owner+route
- **THEN** the brief gate fails and names the field

### Requirement: Readiness is derived, never authored

The brief SHALL derive `completeness`, `evidence`, `judgments`, and one state from the JSON and the run: `not_ready`, `ready_with_gaps`, `ready`, or `legacy`. `legacy` SHALL mean `run_schema_version < 9` or absent; a v9 run without the brief SHALL be `not_ready` with `missing: ["brief"]`. The brief gate and the cockpit projection SHALL call one function for this state.

#### Scenario: A v9 run before synthesize

- **WHEN** a v9 run has no `assessment/DECISION.json`
- **THEN** readiness is `not_ready` with `missing: ["brief"]`, never `legacy`

#### Scenario: A legacy run

- **WHEN** a run has `run_schema_version: 8`
- **THEN** readiness is `legacy` and the surface shows no readiness word

### Requirement: The brief gate rejects placeholders

The `brief` gate SHALL fail on `TBD`, `TODO`, `...`, `<...>`, a body that is only `Cited <ID>.`, a body repeated from another row, a cell equal to its column name, a `not_verified` crux with no owner or route, and a `not_computed` row with no reason. It SHALL name the field and SHALL NOT grade prose quality.

#### Scenario: A hollow FINAL

- **WHEN** every required FINAL body is `Cited B-001.`
- **THEN** the brief gate fails and names the first field

#### Scenario: A placeholder cell

- **WHEN** a `change` row has a cell equal to its column name
- **THEN** the gate fails and names the row and column

### Requirement: The region digest covers the rendered inputs

The rendered region SHALL carry a digest over the brief JSON (with `brief_digest` omitted) and the latest `candidate_disposition` row; the gate SHALL recompute it. A decision recorded after the last render SHALL make the digest stale and fail the check.

#### Scenario: A stale render after H2

- **WHEN** the latest disposition changes but the region is not re-rendered
- **THEN** the brief or final gate fails naming the digest

### Requirement: The rendered brief names every row field

The renderer SHALL render `against.dissent` from `claim` and
`what_would_resolve` (or `resolved_by`), `against.red_team` from
`failure_mode` and `kill_criterion`, and `change` from `current` and `source`
(or `reason`). It SHALL accept `dissent` as the claim and `criterion` as
red-team text for older briefs, and render `(not stated)` rather than a template
`undefined`. `bsim brief --write` SHALL refuse a region whose rendered field
value is `undefined` or `[object Object]` and write no file.

#### Scenario: A legacy row shape renders

- **WHEN** a valid brief carries `dissent` instead of `claim`, `criterion`
  instead of `failure_mode`/`kill_criterion`, and no `change[].current`
- **THEN** `--write` renders the authored text and explicit "(not stated)"
  gaps, and the region contains no `undefined`

#### Scenario: An unrenderable row is refused

- **WHEN** the rendered region would contain `undefined` or `[object Object]`
- **THEN** `bsim brief --write` refuses with a field-level error and writes no
  file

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

### Requirement: The brief writer commits all documents or none

`bsim brief --write` SHALL preflight its targets — `assessment/ASSESSMENT.md`,
`deliverables/FINAL.md` when present, and `assessment/DECISION.json` — as
existing regular files with no symlinked component inside the case and with
write access. It SHALL write them through staged temporary files and commit the
documents together with the new `brief_digest`. A failed preflight or commit
SHALL leave ASSESSMENT, FINAL, and DECISION.json byte-identical.

#### Scenario: A read-only FINAL

- **WHEN** `deliverables/FINAL.md` is read-only and the brief would change the
  assessment region
- **THEN** `--write` exits non-zero and ASSESSMENT and DECISION.json are
  unchanged

#### Scenario: A symlinked target

- **WHEN** ASSESSMENT, FINAL, DECISION.json, or a parent directory inside the
  case is a symlink
- **THEN** `--write` refuses before writing and names the path

#### Scenario: A normal write

- **WHEN** all targets are regular, writable files
- **THEN** the region and the digest are updated and no temporary file remains

### Requirement: The pack output is never the case

`bsim pack <runDir> --out <file>` SHALL refuse a target that is inside the case it
renders — spelled inside it, or reaching it through a symbolic link — before
writing anything, and SHALL name the target. The case SHALL stay byte-identical and
an ordinary target outside the case SHALL still be written.

#### Scenario: A target inside the case

- **WHEN** `bsim pack <case> --out <case>/state.json` runs
- **THEN** the command refuses naming the target, `state.json` keeps its bytes, and
  no file is created

#### Scenario: A link that resolves into the case

- **WHEN** `--out` names a path outside the case that is a symbolic link resolving
  inside it
- **THEN** the command refuses and writes nothing through the link

#### Scenario: A target outside the case

- **WHEN** `--out` names an ordinary path outside the case
- **THEN** the rendered page is written there and the command reports the path

### Requirement: An empty recommendation is a legal brief state

A brief whose `ask.recommended` is absent, `null`, or an empty/whitespace-only string
SHALL be a valid brief: readiness SHALL NOT report `ask.recommended` as missing, and
the Brief SHALL say that no option is recommended. A non-empty `ask.recommended` SHALL
still name an option label or a valid option index, and the document SHALL still carry
at least two options.

#### Scenario: An empty recommendation

- **WHEN** `assessment/DECISION.json` carries `ask.recommended: ""` and is otherwise valid
- **THEN** readiness is not `missing:ask.recommended`, and the Brief renders the
  no-recommendation copy

#### Scenario: An omitted recommendation

- **WHEN** the ask omits `recommended` entirely
- **THEN** the brief is valid and renders the same no-recommendation state

#### Scenario: A value that names no option

- **WHEN** `ask.recommended` is a non-empty string that is not an option label
- **THEN** the brief is not ready and the error names `ask.recommended`

#### Scenario: A valid recommendation

- **WHEN** `ask.recommended` equals an option label or an option index
- **THEN** the Brief tags that option as recommended, as before

### Requirement: Every authored against row is an object

Every `against.dissent[]` and `against.red_team[]` row in `assessment/DECISION.json` SHALL be a JSON object. Validation SHALL name the indexed row (`against.dissent[<index>]`, `against.red_team[<index>]`) and SHALL NOT accept a null or scalar row, because every renderer reads those rows by field.

#### Scenario: A null dissent row

- **WHEN** `assessment/DECISION.json` carries `against.dissent: [null]`
- **THEN** validation fails naming `against.dissent[0]`, readiness is `not_ready`, and the brief gate returns `ok: false`

#### Scenario: A scalar red-team row

- **WHEN** `against.red_team` is `["x"]`
- **THEN** validation fails naming `against.red_team[0]` and `bsim brief --write` writes no file

#### Scenario: A well-formed against block

- **WHEN** every dissent and red-team row is an object
- **THEN** validation keeps its previous verdict and the rendered brief is byte-identical

### Requirement: A rendered brief cell is grammar-safe

Every table cell the brief renderer writes SHALL escape the cell separator (`|` as `\|`) and fold CR/LF to a space, so the region the writer produces is re-readable by the same parser. A cell value SHALL NOT be able to change the row's column count.

#### Scenario: A pipe in a change cell

- **WHEN** a `change[]` cell carries `A | B`
- **THEN** `bsim brief --write` writes the escaped cell and the brief gate reads the region back without a `G11` width error

#### Scenario: A newline in a cell

- **WHEN** a change cell carries a line break
- **THEN** the rendered row keeps its column count and the cell text is one line

### Requirement: The brief region marker is structure, never a mention

The rendered region SHALL be delimited by a marker that is a standalone line of structure: not inside a fenced block, not inside an open HTML comment, and not a mention inside an inline-code span. `readRegion` SHALL return `null` when only such a mention exists. The `brief` and `final` gates SHALL convert a grammar failure while reading the region into an error row and SHALL NOT throw `GrammarError` out of the gate.

#### Scenario: An inline-code mention of the marker

- **WHEN** ASSESSMENT prose contains the marker inside a backtick span before the real region
- **THEN** `readRegion` selects the real region and `bsim brief --write` leaves the mention byte-identical

#### Scenario: A commented marker

- **WHEN** the marker appears on its own line inside an open HTML comment
- **THEN** `readRegion` returns `null` for that span

#### Scenario: A malformed document

- **WHEN** the target document carries an unclosed fence
- **THEN** the `brief` gate returns `{ ok: false, errors }` naming `G4` instead of throwing

### Requirement: A brief scalar is a single line

Every string value in `assessment/DECISION.json` SHALL be free of CR/LF; validation SHALL fail naming the field path when one carries a line break.

#### Scenario: A folded confidence reason

- **WHEN** `call.confidence_reason` carries a newline
- **THEN** validation fails naming `call.confidence_reason` and `bsim brief --write` refuses

### Requirement: Brief rendering normalizes gap routes, omits empty verified-crux noise, and syncs confirmed decisions

The decision brief renderer SHALL strip duplicate leading `${route_kind}:` prefixes in `gaps[].route`, omit `; no owner/no route` on empty `verified` crux items, render `decisions recorded` once under Provenance after syncing confirmed `DEC-*` ids from `decisions/DECISIONS.md`, and fail `checkBrief` when confirmed decisions are missing.

#### Scenario: Rendering gap prefixes, verified crux lines, and post-decision provenance sync

- **WHEN** `DECISION.json` contains a gap with `route_kind: 'evidence'` and `route: 'evidence:interviews'`, a `verified` crux item without `owner` or `route`, and `decisions/DECISIONS.md` records confirmed `DEC-001` and `DEC-002` beyond `provenance.decisions_recorded`
- **THEN** `bsim brief <run> --write` renders `route evidence:interviews` (not `evidence:evidence:`), omits `; no owner/no route` from the verified crux line while retaining owner/route on `not_verified` items, renders `decisions recorded` only under `### Provenance` with the synced `DEC-*` ids, and updates `brief_digest` consistently
- **AND** if `DECISIONS.md` gains another confirmed `DEC-*` row absent from `provenance.decisions_recorded`, `checkBrief` fails naming the missing decision id until `bsim brief --write` re-syncs it
