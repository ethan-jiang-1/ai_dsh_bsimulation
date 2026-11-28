# run-gates Specification

## Purpose
Own the gate contract: which gates a phase advance enforces, how a failed check is recorded, and what evidence a publish requires. Moving these out of `run-protocol` leaves that capability with phases, state, and the single writer.

## Requirements

### Requirement: PEV gate requires a passing verdict

`bsim check --gate pev` SHALL fail unless every applicable lane's newest numeric iteration records `validation_verdict: pass`. On a candidate route it SHALL require that pass for every member of the confirmed comparison set, bound to the member's current PLAN digest and comparison round. A failure SHALL name candidate, round, and iteration, and SHALL block advancement, H2, and FINAL. An unsatisfied critical guard SHALL block adoption.

#### Scenario: One candidate lacks a passing current-round result

- **WHEN** a two-candidate set has a current-round pass for one candidate and no verdict for the other
- **THEN** `bsim check --gate pev` fails naming the missing candidate and `bsim advance` does not proceed

#### Scenario: A non-active candidate fails

- **WHEN** one member of the confirmed set records a current PLAN revision PEV-C failure while another member passes
- **THEN** the gate fails for the failed member even if a different candidate was validated earlier

#### Scenario: A stale PLAN digest is presented

- **WHEN** a PEV-C history row names a PLAN digest or revision different from the current candidate PLAN
- **THEN** the gate fails naming the candidate and both identities

#### Scenario: A later failure after an earlier pass

- **WHEN** a candidate has an earlier PEV-C pass and a newer numeric iteration for the same current PLAN revision fails
- **THEN** the newest iteration fails the gate

#### Scenario: H2 attempted while a critical guard is unsatisfied

- **WHEN** H2 requests adoption or controlled progression while a critical guard is unverified or unsatisfied
- **THEN** the gate fails and `state.json` remains unchanged

#### Scenario: Failed PEV validation

- **WHEN** the newest candidate PEV-C iteration records `validation_verdict: fail`
- **THEN** `bsim check --gate pev` fails and advancement does not proceed

#### Scenario: A later failing iteration

- **WHEN** `iter-2` records `pass` and `iter-10` records `fail`
- **THEN** the gate fails on `iter-10`

#### Scenario: Candidate lane missing

- **WHEN** an H1-confirmed candidate has a PEV-A lane but no PEV-C history
- **THEN** the PEV gate fails naming that missing candidate lane

#### Scenario: A retry-exhausted route

- **WHEN** a candidate has the initial failure and two failed retry iterations
- **THEN** the run remains blocked, H2 and FINAL fail closed, and the complete failure history is retained

#### Scenario: Non-candidate run

- **WHEN** `bsim check --gate pev` runs on a `quick_review` or another run type without candidate PEV-C applicability
- **THEN** it reports the candidate lane as not applicable and retains the run's existing PEV-A contract

### Requirement: Advance enforces the phase acceptance gates

`bsim advance` SHALL evaluate every gate assigned to the target phase and SHALL
refuse the transition when any gate fails, leaving `state.json` unchanged. A run
that satisfies every assigned gate SHALL complete the transition.
`stress_test` and `decision_review` SHALL require the panel and PEV-A gates
before `reviewed` and again before `closed`; `quick_review` SHALL NOT. Every run
SHALL require structure, assessment, and scenario before `reviewed`, and
structure and final before `closed`.

#### Scenario: Stress test without panel or PEV

- **WHEN** a `stress_test` at `simulated` with a valid scenario model requests
  `reviewed` with no panel verdicts and no PEV iteration
- **THEN** `bsim advance` fails naming `panel` and `pev`, and `state.json` keeps
  phase `simulated`

#### Scenario: Quick review without panel

- **WHEN** a `quick_review` at `simulated` with a valid scenario model requests
  `reviewed` with no panel or PEV artifacts
- **THEN** the advance succeeds and the phase is `reviewed`

#### Scenario: Compliant run reaches closed

- **WHEN** a run at `validated` holds `deliverables/FINAL.md` with every required
  section, a recorded `candidate_disposition` decision, and the panel and PEV
  lanes its run type requires
- **THEN** advancing to `closed` succeeds and the phase is `closed`

#### Scenario: Closing without FINAL

- **WHEN** a run at `reviewed` requests `closed` without `deliverables/FINAL.md`
- **THEN** the advance fails and the phase is unchanged

#### Scenario: PEV-A regressed before close

- **WHEN** a `stress_test` at `reviewed` has a newest PEV-A verdict that is not
  `pass`
- **THEN** advancing to `closed` fails naming `pev` and the phase stays
  `reviewed`

#### Scenario: Blank scenario model

- **WHEN** a run at `simulated` requests `reviewed` with a blank or incomplete
  `scenarios/SCENARIOS.md`
- **THEN** the advance fails naming `scenario` and the phase stays `simulated`

### Requirement: bsim check evaluates one named gate

`bsim check` SHALL require an explicit `--gate`; without one it SHALL exit
non-zero and name the accepted gates. `--gate all` SHALL evaluate every gate, and
`full` SHALL be accepted as an alias with the same meaning. A gate set SHALL
print `PASS` only when every gate in it passed.

#### Scenario: Missing gate flag

- **WHEN** `bsim check <run>` runs without `--gate`
- **THEN** it exits non-zero, names the accepted gates, and reports no PASS

#### Scenario: All gates on a blank run

- **WHEN** `bsim check <run> --gate all` runs on a freshly initialized bundle
- **THEN** it reports FAIL and names the failing gates

### Requirement: A failed standalone check is audited

A failing standalone `bsim check <run> --gate <gate>` SHALL append exactly one
FAIL row to `logs/checks.md` naming the requested gate and its errors. A
passing check SHALL append nothing. `bsim check` SHALL NOT modify `state.json`
or `CURRENT.md` under any outcome.

#### Scenario: Failing check appends a row

- **WHEN** `bsim check <run> --gate panel` fails with named errors
- **THEN** `logs/checks.md` gains one `check:panel` FAIL row carrying those
  errors, and `state.json` and `CURRENT.md` are byte-identical

#### Scenario: Passing check stays silent

- **WHEN** `bsim check <run> --gate structure` passes on the same bundle
- **THEN** `logs/checks.md` is unchanged

### Requirement: The trace gate requires a completed turn with provable provenance

`bsim check --gate trace` SHALL require a `lead` session whose log has a `session` header `cwd` = project workspace and a `working-directory/change` `cwd` = run, plus the Lead tool face, visible non-reasoning assistant output, and `turn/end`. It SHALL fail with a diagnostic on missing/foreign paths, cwd-is-run, reasoning-only messages, failed/aborted turns, or unreadable logs.

#### Scenario: Failed last turn

- **WHEN** the log's last terminal event is `turn/failed` or `turn/aborted`
- **THEN** the trace gate fails and names the outcome

#### Scenario: Reasoning-only assistant messages

- **WHEN** all `assistant/message` events carry only `type: 'reasoning'` or `thinking` blocks without visible text
- **THEN** `summarizeSessionLog` excludes reasoning from `assistantText`/`lastAssistant` and `check:trace` fails

#### Scenario: Missing or foreign cwd

- **WHEN** the session header has no `cwd`, its `cwd` is not the project workspace, its working directory is not the run, or its `cwd` is the run itself (legacy cwd-is-run)
- **THEN** the trace gate fails, names the missing/foreign value, and does not accept the session as provenance

#### Scenario: Unreadable log

- **WHEN** the linked log cannot be read
- **THEN** the gate fails with the read error instead of passing

### Requirement: Publishing requires a present record

`bsim publish` SHALL set `accepted_working_view` only when FINAL exists and present evidence resolves to it. The evidence contract (log, receipt, reconciliation, `receipt-only`) is owned by `run-protocol` `Publish accepts a portable present receipt`; this gate SHALL pass only on that contract's accept result. Missing evidence or a failing reconciliation SHALL fail without changing status.

#### Scenario: Present recorded for FINAL

- **WHEN** a closed run has FINAL and its session log contains a
  `deliverables/presented` event naming that file
- **THEN** `bsim publish` sets `accepted_working_view` and appends a PASS row

#### Scenario: No present record

- **WHEN** the closed run has neither a matching receipt nor a log record
- **THEN** publish fails naming both locations, status is unchanged, and a FAIL
  row is appended

#### Scenario: Present names another file

- **WHEN** the only present event names a different path
- **THEN** publish fails; type alone does not satisfy the contract

#### Scenario: Unset DSH_HOME

- **WHEN** `DSH_HOME` is unset and a matching receipt exists
- **THEN** publish accepts the receipt instead of failing on the missing home

#### Scenario: Receipt without a readable log

- **WHEN** no session log is readable and `logs/present.jsonl` has a receipt for
  the linked session and FINAL
- **THEN** `bsim publish` sets `accepted_working_view`

#### Scenario: Receipt disagrees with the log

- **WHEN** a readable log exists and the receipt's `seq` does not match a
  `deliverables/presented` event for the linked session
- **THEN** publish fails closed and names the receipt path and the log path

### Requirement: The current validated phase requires the candidate plan gate

For a `decision_review`, the `validated` phase SHALL require `plan` in addition
to `structure` and `pev`; a `quick_review`/`stress_test` SHALL report `plan` as
not-applicable. PEV-C `VALIDATE.md` SHALL name `PLAN.md` in its source set. A
confirmed comparison set SHALL be validated per member, not through a single
active candidate.

#### Scenario: A candidate without a plan

- **WHEN** a decision_review at `candidates` requests `validated` with a passing PEV-C lane but a plan that fails the `plan` gate
- **THEN** the advance fails naming `plan` and state is unchanged

#### Scenario: A validator source set

- **WHEN** PEV-C `VALIDATE.md` omits `PLAN.md`
- **THEN** the PEV gate fails

#### Scenario: A confirmed multi-member set

- **WHEN** a decision_review has a confirmed C1/C2 comparison set, a current-round passing PEV-C lane for each member, and a valid plan for each member
- **THEN** `bsim advance --to validated` passes and H2 names one confirmed member

#### Scenario: A set member without a plan

- **WHEN** one confirmed set member has no `PLAN.md`
- **THEN** the plan gate fails naming that member

#### Scenario: A non-candidate run

- **WHEN** `bsim check --gate plan` runs on a quick_review
- **THEN** it reports not-applicable, not FAIL

### Requirement: The pack gate fails a mismatched agent pack

`bsim check --gate pack` SHALL pass when the current pack identity matches the run's recorded `agent_pack` or the run carries a matching `pack_accept`, and SHALL fail closed when the case schema is outside the supported range. It SHALL fail with both identities on an unaccepted mismatch, report `unpinned` for a v9 run without the field, and be included in `--gate all`/`--gate full`. The gate SHALL NOT write state.

#### Scenario: Matching identity

- **WHEN** the run's `agent_pack` equals the current pack name, version, and
  digest
- **THEN** `bsim check --gate pack` reports PASS and appends no failure row

#### Scenario: Mismatched identity

- **WHEN** the current pack digest differs from the run's recorded digest and no
  `pack_accept` matches
- **THEN** the gate fails naming both digests and `bsim advance` does not proceed

#### Scenario: Accepted identity

- **WHEN** a same-schema case carries `pack_accept` for the current identity
- **THEN** the gate passes and the result names the acceptance

#### Scenario: Legacy identity

- **WHEN** a v9 run has no `agent_pack`
- **THEN** the gate reports `unpinned` with a warning and does not claim a pass

#### Scenario: Maximal audit includes the pack gate

- **WHEN** `bsim check --gate all` runs
- **THEN** the result part list includes `pack`

### Requirement: A current-schema case requires the decision brief

A case at the current schema SHALL require `assessment/DECISION.json` at the same
phase set as ASSESSMENT (`simulated` and later), and the final gate SHALL require
`## Decision brief`. New runs SHALL use the current `run_schema_version` (v11). A
brief that exists but cannot be parsed, or does not parse to an object, SHALL
fail as unreadable, not as missing.

#### Scenario: A current-schema simulated case

- **WHEN** a v11 `decision_review` reaches `simulated` and `assessment/DECISION.json` is absent
- **THEN** the structure gate fails and names the brief

#### Scenario: A current-schema reviewed advance

- **WHEN** a v11 run advances to `reviewed` without the brief
- **THEN** the advance fails on `structure` and no phase change is recorded

#### Scenario: A supported older schema

- **WHEN** a v10 run reaches `simulated` without the brief
- **THEN** the same brief requirement applies, because v10 is inside the supported range

#### Scenario: An unreadable brief is not missing

- **WHEN** a v10 case's `assessment/DECISION.json` parses to `null` (or another
  non-object) and `bsim check --gate brief` runs
- **THEN** the gate fails naming the brief as unreadable and does not report it
  as missing

### Requirement: The trace gate reports child session evidence

`bsim check --gate trace` SHALL report each child of the linked Lead with its
`agentPreset`, depth, and label, and SHALL enforce the full-run role set:
`analyst` + `critic` for `quick_review`, plus `panelist` and `validator` for
`stress_test` and `decision_review`. It SHALL reject a `lead`/unknown preset
child and an unreadable child.

#### Scenario: A panelist child is reported

- **WHEN** the linked Lead has a readable child with `agentPreset: panelist`
- **THEN** the trace gate result includes the child, its preset, and its depth

#### Scenario: A Lead-preset child is a warning

- **WHEN** a full-run Lead has a readable child with `agentPreset: lead`
- **THEN** the trace gate fails naming the role-clone child

#### Scenario: A missing required role fails

- **WHEN** a `stress_test` or `decision_review` has no `validator` child
- **THEN** the trace gate fails naming the missing role

#### Scenario: An unreadable child is unavailable

- **WHEN** a child directory exists but its log cannot be read
- **THEN** the trace gate reports the child as unavailable and fails the role-set
  check

### Requirement: PEV pass requires hook coverage

A PEV PASS SHALL require a non-empty PLAN `## Hooks` table with unique
`hook_id` rows and a VALIDATE `## Hook results` row with a pass result and
non-empty evidence for every hook. It SHALL fail on an extra or missing hook
result, a fail result under a `pass` verdict, or a CRITICAL finding under a
`pass` verdict.

#### Scenario: An empty hook table fails

- **WHEN** a PLAN has no hook rows and VALIDATE says pass
- **THEN** the PEV gate fails naming the missing hook coverage

#### Scenario: A missing hook result fails

- **WHEN** a PLAN names H-001 and H-002 while VALIDATE has only H-001
- **THEN** the PEV gate fails naming the missing H-002

#### Scenario: A failing hook cannot pass

- **WHEN** VALIDATE records a fail hook result, a CRITICAL finding, or no evidence for a hook while the verdict is pass
- **THEN** the PEV gate fails naming the inconsistent evidence

### Requirement: PEV pass requires disposition, identity, and attempt cap

A PEV PASS SHALL require a disposition and reason for every VALIDATE finding, a
`validated_by`, and at most three numeric iterations. A readable child-session
home SHALL require a `validator` child for the run; an unavailable home SHALL
be reported as unavailable, not a pass. A non-pass SHALL name a
repair/escalate/block next step.

#### Scenario: A fourth attempt fails

- **WHEN** a lane has iter-1, iter-2, iter-3, and iter-4
- **THEN** the PEV gate fails naming the attempt cap

#### Scenario: A validator child is required when readable

- **WHEN** a DSH home is readable and the linked run has no `validator` child session
- **THEN** the PEV gate fails naming the missing validator child

#### Scenario: An unavailable home is not a pass

- **WHEN** DSH_HOME is unset or the child logs cannot be read
- **THEN** the PEV gate reports validator evidence unavailable, not a pass

#### Scenario: A finding without a disposition fails

- **WHEN** VALIDATE records F-001 and the DISPOSITION table has no F-001 row
- **THEN** the PEV gate fails naming the undisposed finding

### Requirement: The trace gate requires the run goal at close

`bsim check --gate trace` SHALL read the linked Lead's `goal/change` events. For
a run at `closed`, `closed_unpublished`, or `accepted_working_view`, it SHALL
require one goal with a non-empty objective and phase `complete`; for `blocked`
or `superseded`, it SHALL require `complete` or `blocked`. A missing goal or a
missing terminal phase SHALL fail.

#### Scenario: A closed run without a goal fails

- **WHEN** a closed run's Lead log has no `goal/change` create
- **THEN** the trace gate fails naming the missing goal

#### Scenario: A closed run with an active goal fails

- **WHEN** a closed run's goal is still active
- **THEN** the trace gate fails naming the non-terminal goal

#### Scenario: A complete goal passes

- **WHEN** a closed run's goal has a non-empty objective and phase complete
- **THEN** the trace gate passes the goal check

#### Scenario: A blocked run may carry a blocked goal

- **WHEN** a run is blocked or superseded and its goal is complete or blocked
- **THEN** the trace gate passes the goal check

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

### Requirement: The artifact grammar is one contract

The product SHALL read and write case documents through one channel governed by rule ids
`G1`–`G21` in `docs/architecture/artifact-grammar.md`, and no gate SHALL infer Markdown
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

### Requirement: Every case document read is contained

The product SHALL read case documents through one reader that resolves the target
through realpath and asserts it stays below the canonical case root. A target
outside the case SHALL fail with `G17`; a symlink resolving outside SHALL fail
with `G18` and SHALL NOT be followed. A symlink staying inside the case MAY be
read. A missing document SHALL read as missing, not as a containment error.

#### Scenario: A gate read follows a symlink outside the case

- **WHEN** a gate reads a case document whose leaf or parent directory is a
  symlink resolving outside the case root
- **THEN** the gate fails naming `G18` and reads no outside content

#### Scenario: A brief symlink outside the case

- **WHEN** `assessment/DECISION.json` is a symlink to a file outside the case and
  `bsim check --gate brief` runs
- **THEN** the gate fails naming `G18`

#### Scenario: A basis symlink outside the case

- **WHEN** `basis/BASIS.md` is a symlink to a file outside the case and
  `bsim check --gate basis` runs
- **THEN** the gate fails naming `G18`

#### Scenario: A case-internal symlink still reads

- **WHEN** a case document is a symlink whose target stays inside the case root
- **THEN** the read succeeds and the gate behaves as for the regular file

#### Scenario: A relative path outside the case

- **WHEN** a case document names a path whose `..` segments leave the case root
- **THEN** the read fails naming `G17`

#### Scenario: A missing document is not a containment error

- **WHEN** the document does not exist
- **THEN** the reader reports it missing and no containment rule is named

#### Scenario: A pack appendix symlink outside the case

- **WHEN** `basis/basis.json` (or a sources/panel/PEV appendix) is a symlink
  resolving outside the case and `bsim pack` renders it
- **THEN** the pack fails naming `G18` and counts no outside item

#### Scenario: A receipt file symlink outside the case

- **WHEN** `logs/present.jsonl` is a symlink resolving outside the case and
  `bsim publish` reads receipts
- **THEN** the read fails naming `G18` and returns no outside row

#### Scenario: A state symlink outside the case

- **WHEN** `state.json` is a symlink resolving outside the case and the host
  resolves the case owner
- **THEN** it fails naming `G18` and uses no outside `session_id`

#### Scenario: A manual symlink outside the case

- **WHEN** `AGENTS.md` or a reference manual is a symlink resolving outside the
  case and the drift check runs
- **THEN** the file is reported unreadable, not missing

### Requirement: The drift warning covers every shipped reference file

The run-manual drift check SHALL compare every reference file the pack ships under
`scaffold/templates/run/reference/`, deriving the set from the pack rather than a
hand-written list. A stale or missing shipped file SHALL be named; a run that
predates the reference directory SHALL still be skipped.

#### Scenario: A stale shipped reference file

- **WHEN** any file the pack ships under `reference/` is edited in a run
- **THEN** the drift warning names that file

#### Scenario: A new shipped reference file

- **WHEN** the pack adds a file to `reference/`
- **THEN** the check compares it without a code change

### Requirement: Repository domain linter enforces case I/O and invariant boundaries via AST

`checks/gates/document-only.mjs` SHALL parse product and test modules via TypeScript's AST rather than whole-file or raw-read allowlists. It SHALL default-deny raw `node:fs` in the case domain while excluding DSH-home and pack-metadata domains, enforce the six domain invariant rules, and reject unreasoned or unused `// bizsim-lint-allow` exemptions.

#### Scenario: Case-domain module bypasses contained I/O

- **WHEN** a case-domain module outside the I/O kernels imports or invokes raw `node:fs` without a valid line-level `bizsim-lint-allow` reason
- **THEN** `checkDocumentOnly` fails naming `no-raw-case-fs` and the file and line

#### Scenario: Unreasoned or stale exemption comment

- **WHEN** a module carries `// bizsim-lint-allow no-raw-case-fs` without a colon and reason, or carries a reasoned exemption on a line with no matching violation
- **THEN** `checkDocumentOnly` fails rejecting the unreasoned or stale exemption

#### Scenario: DSH-home command uses host filesystem

- **WHEN** a DSH-home/deployment module such as `setup.mjs` or `env.mjs` reads `$DSH_HOME` with `node:fs`
- **THEN** `no-raw-case-fs` does not reject it while `no-exists-before-write-toctou` and `no-ambient-default-in-destructive-cli` still apply

#### Scenario: Duplicate exported predicate or hardcoded dev port in tests

- **WHEN** two product modules export the same `is*` or `has*` predicate, or a non-contract test binds port `3132` or `3080` without an exemption
- **THEN** `checkDocumentOnly` fails naming `no-duplicate-exported-predicate` or `no-hardcoded-dev-port-in-tests`

### Requirement: AST domain linter enforces no-silent-error-collapse and no-unchecked-json-deref

`checks/gates/document-only.mjs` SHALL enforce TS-AST rules `no-silent-error-collapse` (rejecting `catch` blocks in product files that return sentinel `null`/`false`/`undefined`/`[]`/`{}` without inspecting `error.code`, `GrammarError`, or reporting the error unless justified on-line via `// bizsim-lint-allow no-silent-error-collapse: <reason>`) and `no-unchecked-json-deref` (rejecting direct property/index dereference on an unchecked `JSON.parse(...)` call).

#### Scenario: document-only flags unguarded catch return null and raw JSON.parse dereference

- **WHEN** a product module contains an unguarded `catch { return null; }` or `JSON.parse(raw).items` without a reasoned `bizsim-lint-allow` exemption
- **THEN** `checkDocumentOnly` fails naming `[no-silent-error-collapse]` or `[no-unchecked-json-deref]`

### Requirement: Static shape gate enforces strictNullChecks over core boundary modules

`checks/gates/static-shapes.mjs` SHALL export `STRICT_FILES` covering the 10 core boundary modules and SHALL run a second `tsc --strictNullChecks --noImplicitAny false` pass over `strictFiles` in `checkStaticShapes`, failing closed on any nullable dereference, parameter nullability mismatch, or missing strict file.

#### Scenario: checkStaticShapes rejects strictNullChecks violations in strictFiles

- **WHEN** `checkStaticShapes` checks a module in `strictFiles` that dereferences a nullable value without narrowing or passes an incompatible nullable argument
- **THEN** `checkStaticShapes` returns `{ ok: false, errors }` containing the TypeScript strict-null diagnostic

### Requirement: Adoption guard verification inspects brief.call.recommendation and fails closed on corrupt DECISION.json

H2 `candidate_disposition --option adopt` SHALL inspect `brief.call.recommendation` when evaluating critical guards in `assessment/DECISION.json` (`conditional_go` with unsatisfied `severity: critical` conditions), and SHALL reject adoption without mutating `state.json` or `decisions/DECISIONS.md` whenever `assessment/DECISION.json` is corrupt, escaped, unreadable, or non-object JSON (`null`, array, or scalar). An absent `assessment/DECISION.json` SHALL remain permitted for legacy compatibility.

#### Scenario: Valid conditional_go brief with unsatisfied critical guard blocks adoption

- **WHEN** `assessment/DECISION.json` is a schema-valid `decision-brief/1` with `call.recommendation: "conditional_go"` and an unsatisfied `severity: "critical"` condition
- **THEN** `bsim decide <runDir> --type candidate_disposition --option adopt --owner human` exits non-zero naming the unsatisfied guard and leaves `state.json` and `decisions/DECISIONS.md` unchanged

#### Scenario: Corrupt or non-object DECISION.json fails closed on adoption

- **WHEN** `assessment/DECISION.json` contains malformed JSON, `null`, `[]`, or an escaping symlink
- **THEN** `bsim decide <runDir> --type candidate_disposition --option adopt --owner human` exits non-zero and leaves `state.json` and `decisions/DECISIONS.md` unchanged

### Requirement: Artifact grammar parser enforces exact inline code delimiters, whitespace-only closing fences, comment reopen re-stripping, and G11 delimiter row width

`packages/bizsim-pack/src/lib/document.mjs` SHALL match `N`-backtick inline code spans only against exact-length `N`-backtick closing runs, SHALL close a fenced block only on a line with optional horizontal whitespace after the fence marker, SHALL continue comment scanning after a multiline comment closes mid-line, SHALL inspect comment-stripped `visible` lines when detecting table boundaries, and SHALL enforce `G11` width equality on the delimiter row as well as data rows.

#### Scenario: Comment reopen, trailing-text fence line, and nested backticks stay invisible

- **WHEN** a document reopens `<!--` on the closing line of a multiline HTML comment, contains a line starting with ` ```info ` inside a fence, or nests `M > N` backticks inside an `N`-backtick inline code span inside a comment
- **THEN** `parseDocument` keeps all commented and fenced content invisible without leaking headings or tables

#### Scenario: Commented pipe line preserves following table and mismatched delimiter width fails G11

- **WHEN** a real Markdown table follows a commented-out line beginning with `|` or has a delimiter row whose cell count differs from its header row
- **THEN** `sectionTable` returns the real table after the comment and rejects the mismatched delimiter row with `GrammarError` (`G11`)

### Requirement: Publish failure audit covers receipt containment and read errors

`publishRun` SHALL evaluate `findReceiptContainmentError` before reading receipts via `findPresentReceipt`, and SHALL route receipt containment or read failures through `fail` so `logs/checks.md` records a `publish | FAIL` row.

#### Scenario: present.jsonl is EISDIR or an escaping symlink during publishRun

- **WHEN** `publishRun` runs on a closed unpublished run whose `logs/present.jsonl` is a directory or symlink escaping the case root
- **THEN** `publishRun` throws a refusal naming the receipt error and appends a `publish | FAIL` row to `logs/checks.md`

### Requirement: Basis gate fails closed on corrupt, missing, or escaped state.json

`checkBasis` SHALL read `state.json` via `readRunState` and append any `state:` error to `errors` rather than collapsing corrupt, missing, or symlink-escaped `state.json` to legacy schema version `0`.

#### Scenario: Corrupt or symlink-escaped state.json fails checkBasis even when BASIS artifacts are valid

- **WHEN** `basis/BASIS.md` and `basis/basis.json` exist and `state.json` contains malformed JSON or is an escaping symlink (`G18`)
- **THEN** `runGate(runDir, 'basis')` returns `ok: false` with a `state:` error in `errors`

### Requirement: Manual drift distinguishes unreadable manual files from missing files

`manualDrift` and `describeManualDrift` SHALL report existing manual files that fail to read with `EACCES`, `EISDIR`, or containment escapes under `unreadable` rather than `missing`, and SHALL NOT skip `reference/*` drift inspection when `reference/PHASES.md` is unreadable.

#### Scenario: EACCES and EISDIR manuals are classified as unreadable

- **WHEN** `AGENTS.md` has mode `0000` (`EACCES`) or `reference/PHASES.md` is replaced by a directory (`EISDIR`)
- **THEN** `manualDrift` includes them in `unreadable` and omits them from `missing`
- **AND** genuinely absent (`ENOENT`) manual files continue to be reported in `missing`

### Requirement: AST error-collapse and JSON-dereference rules cover tail fallbacks, empty containers, and multi-statement JSON.parse

`checks/gates/document-only.mjs` SHALL flag `new Map()` / `new Set()` sentinel returns, unguarded catch-block fallback assignments, trailing sentinel returns after partial error-class branches in `no-silent-error-collapse`, and multi-statement unguarded `const x = JSON.parse(...); x.prop` dereferences in `no-unchecked-json-deref`.

#### Scenario: Tightened AST rules reject subtle catch collapses and unchecked JSON locals

- **WHEN** `violationsIn` inspects `catch (e) { if (e instanceof GrammarError) return { unreadable: t }; return null; }`, `catch { return new Map(); }`, `catch { version = 1; }`, or `const d = JSON.parse(raw); return d.items;`
- **THEN** `violationsIn` reports the corresponding `no-silent-error-collapse` or `no-unchecked-json-deref` violation
- **AND** clean `readJsonObject` / `parseJsonObject` readers and guarded `catch` blocks that rethrow unknown errors pass without violations

### Requirement: Strict null-check floor includes client surfaces and Bug-227..247 domain modules

`checks/gates/static-shapes.mjs#STRICT_FILES` SHALL include the domain and Cockpit client modules repaired across `BUG-227..BUG-247`, and `checks/mutants/run.mjs` SHALL enforce active mutation kills on those invariants.

#### Scenario: Expanded STRICT_FILES and new mutants pass repository verification

- **WHEN** `node checks/verify/typecheck.mjs`, `pnpm test:mutants`, and `node --test tests/checks/gates/document-only.test.mjs tests/checks/gates/static-shapes.test.mjs` execute
- **THEN** all type checks, AST gate tests, and mutants pass cleanly

### Requirement: A PEV iteration always names its next step

Every `pev/<lane>/iter-<n>/DISPOSITION.md` SHALL carry a non-empty `## Next` section, whether or not it contains a disposition table and whether or not the validation surfaced findings. A non-pass `validation_verdict` SHALL name `repair`, `escalate`, `block`, or `human_review` in `## Next`.

#### Scenario: A failed lane without a disposition table

- **WHEN** `VALIDATE.md` records `validation_verdict: fail`, its `Findings` table is empty, and `DISPOSITION.md` has no disposition table and no `## Next`
- **THEN** the PEV gate fails naming the missing `## Next`

#### Scenario: A compliant iteration

- **WHEN** the iteration carries a disposition table and a `## Next` naming `repair`
- **THEN** the PEV gate keeps its previous verdict

### Requirement: A required artifact exists only as a regular file

The structure gate SHALL treat a required artifact path as present only when it is a regular file inside the case. A directory, another entry type, or a missing path SHALL each fail naming the path; a wrong type SHALL NOT be reported as "exists" and SHALL NOT let a later read crash the gate.

#### Scenario: A required path is a directory

- **WHEN** a required artifact such as `RUN.md`, `RUN_RECORD.md`, `frame/GOAL.md`, or `CURRENT.md` is a directory
- **THEN** the structure gate fails naming `<path> is a directory, not a regular file`

#### Scenario: A healthy case

- **WHEN** every required artifact is a regular file
- **THEN** the structure gate keeps its previous verdict

### Requirement: A panel seat is a distinct lens with a declared verdict

The panel gate SHALL count a seat by its `lens` field, require at least three distinct lenses, and reject a verdict value outside `support|strong_support|conditional|oppose|strong_oppose`.

#### Scenario: Three files, one lens

- **WHEN** three verdict files carry `lens: "cfo"`
- **THEN** the panel gate fails naming `panel needs >=3 distinct lenses; found cfo, cfo, cfo`

#### Scenario: An unknown verdict

- **WHEN** a verdict file carries `verdict: "mostly_yes"`
- **THEN** the panel gate fails naming the file and the value

#### Scenario: A legal panel

- **WHEN** three files carry distinct lenses and one of the five values
- **THEN** the panel gate keeps its previous verdict

### Requirement: A lane iteration number names exactly one directory

A PEV lane SHALL NOT contain two `iter-*` directories whose numeric part is equal. A duplicate SHALL fail the PEV gate naming both directories.

#### Scenario: iter-01 beside iter-1

- **WHEN** a lane holds `iter-1` and `iter-01`
- **THEN** the PEV gate fails naming both as the same iteration

### Requirement: CURRENT.md is derived, singular, and complete

CURRENT.md SHALL carry each derived field line at most once, and its `## Question` section and `posture` line SHALL equal what the case currently derives. A repeat, a forged question, or a forged posture SHALL fail the structure gate.

- The required-path check SHALL treat `panel/verdicts` and `candidates/<id>/pev/c` as directories by contract, and every other required path as a regular file.

#### Scenario: A repeated field

- **WHEN** CURRENT.md carries two `- phase:` lines
- **THEN** the structure gate fails naming the repeated field

#### Scenario: A forged posture

- **WHEN** the `posture` line differs from `postureSummary(run)`
- **THEN** the structure gate fails

#### Scenario: A forged question

- **WHEN** the `## Question` section differs from the case's question
- **THEN** the structure gate fails

### Requirement: The compass Gate line is derived from the gate owner

The compass's `- Gate:` line SHALL name exactly the gates `phaseGates(run_type, target)` returns for the run's next target; the navigation layer SHALL NOT keep a second gate list.

#### Scenario: A long run at simulated

- **WHEN** a `stress_test` run is at `simulated`
- **THEN** the compass Gate line names `brief` among the gates, as `phaseGates` does

### Requirement: PEV validator evidence accepts bare-UUID validator child session ids

`checkPev` SHALL accept a bare RFC-4122 UUID in `VALIDATE.md`'s `validated_by` header when that id matches a `validator` child session of the linked Lead session, and SHALL still reject a bare-UUID belonging to a non-validator child or missing from the child sessions.

#### Scenario: Bare-UUID validator child passes while analyst bare-UUID fails

- **WHEN** a run's `VALIDATE.md` sets `validated_by` to a bare-UUID `validator` child session id
- **THEN** `runGate(runDir, 'pev')` passes
- **AND** when `validated_by` is set to a bare-UUID `analyst` child session id, `runGate(runDir, 'pev')` fails naming `validated_by`

### Requirement: PEV-A templates omit header backticks and PEV gate detects Lead tampering with VALIDATE.md

`scaffold/templates/run/pev/a/PLAN.template.md` SHALL keep header placeholders unquoted (no backticks) so placeholder substitution passes `checkPev` directly. When a Lead session log is readable, `checkPev` SHALL fail if a Lead `tool/call` directly wrote or mutated `${rel}/VALIDATE.md`, while allowing read-only Lead inspection and legitimate `validator` child writes.

#### Scenario: Clean template round-trip and Lead VALIDATE.md tampering detection

- **WHEN** `PLAN.template.md` placeholders are substituted and verified with a clean `validator` child session and a read-only Lead `read_file` on `VALIDATE.md`
- **THEN** `runGate(runDir, 'pev')` returns `{ ok: true }`
- **AND** when the linked Lead session log contains an `edit_file` or mutating `bash` tool call targeting `${rel}/VALIDATE.md`, `runGate(runDir, 'pev')` fails naming Lead tampering
