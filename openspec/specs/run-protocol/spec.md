# run-protocol Specification

## Purpose

Define the phase protocol, the single state writer, and the BP/Basis freeze.

## Requirements

### Requirement: Phases advance only through bsim

A run SHALL advance only along the declared phase graph, and only through
`bsim advance`. Illegal transitions SHALL fail without changing state. An advance that
decided its target from a state snapshot SHALL refuse when the run moved before the write
(another writer committed a phase), leaving the newer state untouched.

#### Scenario: Skip a phase

- **WHEN** a run at `intake` requests `simulated`
- **THEN** the command fails and `state.json` is unchanged

#### Scenario: A run that moved while the advance waited

- **WHEN** an advance read `framed`, parked on the case lock, and another writer committed
  `simulated` before the lock was released
- **THEN** the advance fails naming the moved run and writes no phase

### Requirement: state.json has exactly one writer

`runs/<slug>/state.json` SHALL be written only by `bsim`. Writers SHALL
serialize on a per-case lock; a writer that cannot acquire it within the bounded
wait SHALL fail without changing state, and `revision` SHALL advance by exactly
one per accepted write. Agents SHALL NOT edit it directly, and `CURRENT.md`
SHALL be derived from it.

#### Scenario: Agent edits state

- **WHEN** an agent changes `state.json` without `bsim`
- **THEN** the next `bsim check` or `bsim advance` reports a mismatch and does not proceed

#### Scenario: A held lock fails the second writer closed

- **WHEN** one process holds the case lock past the wait window and a second
  `bsim advance` starts
- **THEN** the second command fails naming the lock and `state.json` is unchanged

#### Scenario: A waiting writer proceeds after release

- **WHEN** the holder releases within the wait window
- **THEN** the waiting writer completes and `revision` advances by exactly one

### Requirement: BP and Basis are frozen

The BP digest SHALL be frozen at `framed`. The Basis digest SHALL be frozen
before `simulated`. Later material changes require a new run or a governed rerun.

#### Scenario: BP copy changes

- **WHEN** `input/BP.md` no longer matches `bp_sha256`
- **THEN** the structure gate fails

### Requirement: Headless HITL answers are run-scoped and fail closed

The headless answerer SHALL answer `ask_user_question` only during H0
(`intake`/`framed`) from a run-scoped `human/ANSWERS.json` with `schema: 1` and
`operatorSupplied: true`. Missing, malformed, or incomplete answers SHALL remain
unanswered; H1/H2 SHALL stay human-owned.

#### Scenario: Prepared operator answers

- **WHEN** a root agent asks and `human/ANSWERS.json` names every question id
- **THEN** the answerer returns the selected answers and the run records them as
  operator-supplied

#### Scenario: Missing answer

- **WHEN** the answer file is absent or incomplete
- **THEN** the answerer delegates to the next answerer and fabricates no answer

#### Scenario: H1 question

- **WHEN** the run is at `reviewed` and an answer file exists
- **THEN** the answerer delegates; H1 is not machine-answered

### Requirement: Decisions carry provenance

`bsim decide` SHALL record who supplied the decision: `user` for a human
checkpoint and `operator` for a prepared operator answer. It SHALL NOT label an
operator-supplied decision as a human decision, SHALL default to `human`, and
SHALL reject an unknown owner without writing a row.

#### Scenario: Operator-supplied decision

- **WHEN** `bsim decide --owner operator` runs
- **THEN** the row records owner `operator` and the run is not presented as
  human-reviewed

#### Scenario: Unknown owner

- **WHEN** `bsim decide --owner robot` runs
- **THEN** it exits non-zero and appends no row

### Requirement: H2 disposition is recorded at the review route

`bsim decide --type candidate_disposition` SHALL be accepted only at `reviewed` or `validated`, recorded in the row's `node` column; any other phase SHALL fail without a row, and a `closed` run SHALL reject every new decision. The final and structure gates SHALL accept only a disposition row recorded at those phases. A no-candidate `decision_review` with `review_route finalize` SHALL accept all four dispositions, asked separately from the H1 route answer.

#### Scenario: Disposition at intake

- **WHEN** a run at `intake` requests `bsim decide --type candidate_disposition`
- **THEN** the command exits non-zero, appends no row, and a FINAL that would otherwise pass still fails the final gate

#### Scenario: Disposition at the review route

- **WHEN** a run at `reviewed` or `validated` records a `candidate_disposition`
- **THEN** the row's node is that phase and the final gate accepts it

#### Scenario: No-candidate finalize disposition

- **WHEN** a `decision_review` has `review_route finalize`, no active candidate, and the human selects any one of `adopt`, `revise`, `alternative`, or `reject` on the separate H2 card
- **THEN** `bsim decide` records the selected no-candidate disposition at the approved H2 phase

#### Scenario: Decision after publish

- **WHEN** a `closed`, published run requests any `bsim decide`
- **THEN** the command fails and `status` stays `accepted_working_view`

### Requirement: Runs are listed without selecting a latest

`bsim list` SHALL print every run bundle under the given root with `run_id`, `run_type`, `phase`, `status`, `run_schema_version`, `updated_at`, and the current question or `(H0 pending)`. `--json` SHALL print the same rows. It SHALL NOT choose a latest run and SHALL NOT write state.

#### Scenario: Two runs

- **WHEN** `bsim list` sees two bundles
- **THEN** both rows appear and neither is marked latest

#### Scenario: A probe workspace

- **WHEN** a directory has no `state.json`
- **THEN** `bsim list` skips it and does not fail

#### Scenario: A renamed directory

- **WHEN** the directory basename differs from `state.run_id`
- **THEN** `bsim status` warns and `bsim list` still reports `state.run_id`

### Requirement: The run index is derived data

`bsim index` SHALL regenerate `<runsRoot>/INDEX.md` from the run records and current state. It SHALL NOT write `state.json` or `CURRENT.md`, and the index SHALL name itself non-authoritative.

#### Scenario: The index is regenerated

- **WHEN** `bsim index <runsRoot>` runs over two bundles
- **THEN** `INDEX.md` lists both and both `state.json` files are unchanged

#### Scenario: The index is not state

- **WHEN** a reader opens `INDEX.md`
- **THEN** it says the current state is `state.json` and the index is derived

### Requirement: H0 writes a confirmed frame

A v3+ run SHALL write a complete `frame/GOAL.md` and SHALL seed the sole `RUN.md## Decision question` field with the submitted question or a pending placeholder. Only a latest `frame_run confirm` at `intake` SHALL confirm the exact RUN question; optional candidate-draft authorization SHALL ride the same H0 answer provenance, default false. `advance --to framed` SHALL require the latest row to be `confirm`, a non-placeholder question, and a complete frame.

#### Scenario: A confirmed frame

- **WHEN** a case is initialized with a proposed question and H0 confirms that exact question
- **THEN** `RUN.md` retains the question and `advance --to framed` passes the frame gate

#### Scenario: No frame decision

- **WHEN** a case has a complete frame and non-empty question but no `frame_run confirm`
- **THEN** the question remains H0 pending and advancement fails without changing state

#### Scenario: A placeholder frame

- **WHEN** a required frame field is empty or still a `<...>` placeholder
- **THEN** the `frame` gate fails naming the section or row

#### Scenario: Revised question

- **WHEN** H0 records `revise` for the current question
- **THEN** the revised RUN question remains pending until a later explicit `confirm`

#### Scenario: Candidate authorization is optional and auditable

- **WHEN** H0 confirms a frame with candidate-draft authorization explicitly selected
- **THEN** the same H0 answer provenance records that authorization; an omitted or negative value records no authorization

### Requirement: The Basis is authorized before simulation

A v3+ run SHALL record `basis_authorize` at `basis` with option `approve` and a note `basis_digest=<64-hex>` equal to the current `basisDigest`. The root Lead SHALL issue one independent native `ask_user_question` after showing the current Basis digest and material summary. Missing, skipped, or timed-out answers SHALL append no authorization row. `advance --to simulated` SHALL refuse a missing row, a non-approve option, or a stale digest.

#### Scenario: A matching authorization

- **WHEN** the user answers the Basis authorization Ask with approve and the row carries the current digest
- **THEN** `advance --to simulated` passes the `authorize` gate

#### Scenario: A stale digest

- **WHEN** the Basis or source ledger changes after the authorization
- **THEN** `advance --to simulated` fails naming the expected and actual digest

#### Scenario: No authorization

- **WHEN** the run is at `basis` with no `basis_authorize` row
- **THEN** `advance --to simulated` fails and state is unchanged

#### Scenario: A pending authorization answer

- **WHEN** the Basis Ask answer is absent, skipped, or times out
- **THEN** no `basis_authorize` row is appended and advancement remains blocked

### Requirement: The review route is a human decision

A v3+ run SHALL record `review_route` at `reviewed` with an option in `finalize`, `candidates`, `stop`. A close SHALL require a non-`stop` route; `candidates` SHALL be allowed only for `decision_review`. `stop` SHALL leave the run at `reviewed`. A missing route SHALL fail `closed` and `candidates`.

#### Scenario: Finalize then close

- **WHEN** `review_route finalize` is recorded at reviewed and the run closes
- **THEN** the `review` gate passes

#### Scenario: Stop

- **WHEN** the latest route is `stop`
- **THEN** `advance` refuses and the run stays at `reviewed`

#### Scenario: Candidates on a quick review

- **WHEN** a `quick_review` requests `candidates`
- **THEN** the advance fails; only `decision_review` may enter candidates

### Requirement: Decision options are finite and phase-bound

`frame_run`, `basis_authorize`, and `review_route` SHALL accept only their declared options and only at their declared phase. An unknown option or a wrong phase SHALL fail without writing a row. `--digest` SHALL be valid only for `basis_authorize` with `approve`.

#### Scenario: An unknown option

- **WHEN** `frame_run --option maybe` runs
- **THEN** it exits non-zero and appends no row

#### Scenario: A wrong phase

- **WHEN** `basis_authorize` runs at `intake`
- **THEN** it fails and appends no row

#### Scenario: A digest on the wrong type

- **WHEN** `review_route finalize --digest <hex>` runs
- **THEN** it fails and appends no row

### Requirement: Evidence names the iteration and digest it used

For a v4+ run, `assessment/ASSESSMENT.md` and the active candidate `PLAN.md` SHALL carry `source_iteration` and `source_basis_digest` equal to the current state. A mismatch SHALL fail the assessment or PEV gate and name both values.

#### Scenario: A stale assessment

- **WHEN** ASSESSMENT names an older iteration or digest
- **THEN** the assessment gate fails

#### Scenario: A current assessment

- **WHEN** the assessment headers equal `state.iteration` and `state.basis_digest`
- **THEN** the assessment gate passes

### Requirement: PEV follows the active candidate

For a v4+ run, PEV-C SHALL be read per confirmed set member, with append-only history
keyed by candidate, PLAN digest, round, iteration, and verdict. H2 SHALL wait for a
current-round pass on every member. A PLAN revision SHALL invalidate that member's pass and
require an H1 set answer confirming unchanged membership. A single selection SHALL NOT
replace a confirmed set. Each candidate gets one attempt plus two retries; after both fail
the run stays blocked with no disposition, H2, or FINAL.

#### Scenario: One candidate remains unvalidated

- **WHEN** one member of a two-candidate set has passed current-round PEV-C and the other has no current-round verdict
- **THEN** the candidate set is not validated and H2 is rejected

#### Scenario: A failed PLAN is revised

- **WHEN** a candidate's current PLAN fails PEV-C and its owner records a new revision
- **THEN** the run becomes blocked pending a new H1 answer that reconfirms the exact set before another comparison round can start

#### Scenario: A revised PLAN is not re-compared

- **WHEN** the comparison snapshot names an older PLAN revision than a set member's current PLAN
- **THEN** no PEV-C for that round can satisfy H2

#### Scenario: Full set passes

- **WHEN** every confirmed candidate's current PLAN revision has a passing PEV-C in the latest comparison round
- **THEN** the candidate set may advance to H2

#### Scenario: An unselected failing lane

- **WHEN** a candidate directory outside the H1-confirmed comparison set has a failing PEV-C lane
- **THEN** it is not applicable to this set and SHALL NOT supersede or satisfy any confirmed member's PEV-C requirement

#### Scenario: No active candidate

- **WHEN** a run at `candidates` requests a PEV-C check without selecting a member of the confirmed comparison set for the next attempt
- **THEN** the PEV gate fails naming the missing target attempt

#### Scenario: A changed candidate plan after PEV-C

#### Scenario: A changed candidate plan after PEV-C

- **WHEN** a candidate PLAN digest differs from the digest named by its latest PEV-C pass
- **THEN** that pass is stale and cannot satisfy H2

#### Scenario: First retry remains available

- **WHEN** a candidate's initial PEV-C fails
- **THEN** one owner revision and unchanged-set H1 reconfirmation may start retry one

#### Scenario: Second retry remains available

- **WHEN** a candidate's first retry fails
- **THEN** one more owner revision and unchanged-set H1 reconfirmation may start retry two

#### Scenario: Retry cap exhausted

- **WHEN** a candidate's initial PEV-C attempt and both allowed retries have failed
- **THEN** status remains `blocked`, the current phase and complete failure history are retained, and no candidate disposition/H2/FINAL can be recorded in this run

#### Scenario: Failure is not removed from the set

- **WHEN** an H1 retry answer attempts to drop or replace the failed candidate
- **THEN** the answer is rejected and the full set remains in the run history

### Requirement: PEV binds the digest it verified

For a v4+ run, PEV-A `PLAN.md`/`VALIDATE.md` SHALL name the current `source_iteration` and `source_basis_digest`; PEV-C SHALL name the current `source_iteration` and the `plan_digest` of the active candidate PLAN. A mismatch SHALL fail the PEV gate.

#### Scenario: A stale PEV-A digest

- **WHEN** the newest PEV-A VALIDATE names an old Basis digest
- **THEN** the PEV gate fails

#### Scenario: A changed candidate plan

- **WHEN** the active PLAN changes after its PEV-C verdict
- **THEN** the `plan_digest` mismatch fails the PEV gate

### Requirement: Candidate decisions are finite and name a real candidate

`candidate_selection` at `reviewed` SHALL record the complete H1-confirmed set as one to three distinct existing candidate ids in one row; baseline and no-action SHALL stay outside that set and its cap. Missing, duplicate, unknown, added, removed, or replaced members SHALL be rejected, as SHALL a second set answer not opened by an owner PLAN revision. A candidate-route disposition SHALL be accepted only at `validated` for a set member; a `finalize` route SHALL record `none` at `reviewed`.

#### Scenario: A complete H1 set

- **WHEN** the user confirms route `candidates` and a set of two existing candidate ids
- **THEN** one H1 answer records the complete set and its answer provenance

#### Scenario: Candidate cap

- **WHEN** the H1 answer contains four user candidates
- **THEN** it fails without truncating or recording a partial set

#### Scenario: Duplicate or unknown member

- **WHEN** the H1 answer repeats a candidate id or names a missing candidate directory
- **THEN** it fails without writing a comparison-set row

#### Scenario: A retry changes membership

- **WHEN** a failed candidate PLAN has been revised and the retry H1 answer omits, replaces, or adds a member
- **THEN** the answer is rejected and the recorded comparison set remains unchanged

#### Scenario: An unknown option

- **WHEN** `candidate_selection --option maybe` runs
- **THEN** it fails and appends no row

#### Scenario: A missing candidate

- **WHEN** a candidate-selection answer names an id with no candidate directory
- **THEN** it fails and appends no row

#### Scenario: A non-active disposition

- **WHEN** an H2 disposition names a candidate outside the H1-confirmed set
- **THEN** it fails and appends no row

#### Scenario: A candidate disposition before validation

- **WHEN** a candidate route attempts `candidate_disposition` at `reviewed`
- **THEN** the command fails without appending a row

#### Scenario: A no-candidate disposition after H1 finalize

- **WHEN** a `decision_review` has `review_route finalize`, no active candidate, and records `candidate_disposition adopt` at `reviewed`
- **THEN** the row records candidate `none` and is valid for the no-candidate H2 path

#### Scenario: A quick review disposition

- **WHEN** a `quick_review` records `candidate_disposition adopt` with no candidate
- **THEN** the row records `none` and the final gate accepts it

### Requirement: A block is a human-routed control state

`bsim block` SHALL append a `human_decision`/`pending` feedback row and a journal entry without changing `status`. A human `block_disposition` (`block|resume|supersede`) SHALL set `blocked`, clear it, or set a terminal `superseded`. While blocked, `advance` and every other decision type SHALL fail; only `block_disposition` SHALL be accepted. A superseded run SHALL refuse advance, decisions, and publish.

#### Scenario: A block request

- **WHEN** an agent runs `bsim block --reason ...`
- **THEN** a human-decision feedback row exists and the status is unchanged

#### Scenario: A blocked run advances

- **WHEN** a run is `blocked` and `advance` runs
- **THEN** it fails and names the clearing decision

#### Scenario: Supersede

- **WHEN** a human records `block_disposition supersede`
- **THEN** the run is terminal and accepts no further commands

### Requirement: Feedback carries a finite route

`FEEDBACK.md` rows SHALL carry a `route` in `polish|rerun|new_run|new_project|human_decision`. An unknown route SHALL fail without a row. A block request SHALL use `human_decision`.

#### Scenario: An unknown route

- **WHEN** `bsim feedback --route banana` runs
- **THEN** it fails and appends no row

#### Scenario: A rerun route

- **WHEN** a feedback row names `rerun`
- **THEN** the route is recorded for the human/Lead to act on

### Requirement: Research results are recorded with provenance

`bsim research record` SHALL add a result with URL, `retrieved_at`, 64-hex SHA-256, license/freshness/quality, and a `SRC-*` source with `kind:url`, `readiness:reference_only`. A missing field or an unapproved URL SHALL fail. `bsim research accept` SHALL set `evidence_ready` only with a `DEC-*` reviewer.

#### Scenario: A result without a hash

- **WHEN** `bsim research record` omits `--sha256`
- **THEN** it fails and writes no result

#### Scenario: Accept without a reviewer

- **WHEN** `bsim research accept` omits the reviewer
- **THEN** it fails and the source stays reference-only

### Requirement: The case compass is derived

`CURRENT.md` SHALL be written only by `bsim` and SHALL carry the case question, phase,
plain-language status, next action, one entry skill or none, and the FINAL path. Rewriting
it from the same state and files SHALL be byte-identical. Every field it derives from state
SHALL agree with `state.json`; the structure gate SHALL fail on one that does not.
Machine-only fields (`revision`, `basis_digest`, `session_id`, `updated_at`) SHALL remain
in `state.json`, not the compass.

#### Scenario: A fresh case

- **WHEN** a case is initialized and H0 has not run
- **THEN** the compass shows `(H0 pending)`, the `intake` entry skill, and FINAL as not yet
- **AND** a second rewrite is byte-identical

#### Scenario: A simulated case

- **WHEN** the case reaches `simulated`
- **THEN** the compass names `simulate` and its next action names the `synthesize` hand-off

#### Scenario: A published case

- **WHEN** `bsim publish` sets `accepted_working_view`
- **THEN** the compass shows the accepted status and no entry skill

#### Scenario: A stale derived field

- **WHEN** a hand-edited compass changes its status, language, iteration, schema,
  run_type, or active decision away from state
- **THEN** the structure gate fails naming the field

### Requirement: The entry skill resolves from the case state

`bsim` SHALL resolve at most one entry skill from phase, status, `review_route`, `active_candidate`, and `candidate_disposition`. `simulated` SHALL select `simulate`; `reviewed` SHALL select `synthesize` without a route, `deliver` on `finalize`, `candidate` on `candidates` without an active candidate, and `deliver` after PEV-C/H2; `validated` SHALL select `deliver`; `closed` SHALL select `deliver` until `accepted_working_view`; `blocked` and `superseded` SHALL select none.

#### Scenario: A finalize route

- **WHEN** a `reviewed` case has `review_route finalize`
- **THEN** the entry skill is `deliver`

#### Scenario: A candidates route without a candidate

- **WHEN** a `reviewed` case has `review_route candidates` and no `active_candidate`
- **THEN** the entry skill is `candidate`

#### Scenario: A return from validation

- **WHEN** a case returns to `reviewed` with an active candidate and a recorded PEV-C/H2
- **THEN** the entry skill is `deliver`, not `candidate`

#### Scenario: A blocked case

- **WHEN** the case status is `blocked` or `superseded`
- **THEN** the entry skill is none and the next action names the block disposition or handoff

### Requirement: The H0 question is the cover question

`bsim init` SHALL seed `RUN.md` with the submitted question or a pending placeholder. Only a `frame_run confirm` at `intake` SHALL record the exact decision question. `CURRENT.md` and `bsim list` SHALL read `RUN.md` `## Decision question` and SHALL show `(H0 pending)` only while the field is empty, a placeholder, or unconfirmed.

#### Scenario: Before H0

- **WHEN** a fresh case is listed
- **THEN** its question is `(H0 pending)`

#### Scenario: A submitted question before H0

- **WHEN** `bsim init` receives a proposed question but no `frame_run confirm` exists
- **THEN** `CURRENT.md` and `bsim list` still show `(H0 pending)`

#### Scenario: After H0

- **WHEN** H0 confirms the exact question in `RUN.md`
- **THEN** `CURRENT.md` and `bsim list` show that question

### Requirement: The case entry is bounded

The case `AGENTS.md` SHALL be a router of at most 60 lines and 500 words and SHALL point to `CURRENT.md` and `reference/`. The case `README.md` SHALL map every top-level path with role, read depth, authority, and created-at phase. The entry SHALL NOT require `NODES.md`, `state.json`, or a tree scan to state question, phase, next action, entry skill, and gate.

#### Scenario: The router budget

- **WHEN** the workspace gate reads `AGENTS.md`
- **THEN** it is at most 60 lines and 500 words and contains the invariant markers

#### Scenario: The case map

- **WHEN** a top-level path is added without a `README.md` row
- **THEN** the doc-contract test fails

### Requirement: The run-set view uses case language

`bsim list`'s human table and `INDEX.md` SHALL label each case directory as
`case` and SHALL show its question, phase, status, and last activity. `bsim
list --json` SHALL keep `run_id` as the technical identifier. Neither view SHALL
select or imply a latest case.

#### Scenario: Two cases

- **WHEN** a run set holds two cases
- **THEN** the human table and `INDEX.md` show both, with neither marked latest
- **AND** the JSON rows still carry `run_id`

#### Scenario: A renamed directory

- **WHEN** a case directory is renamed
- **THEN** the human row shows the directory as `case` and the recorded
  `run_id` as a note, and no state is rewritten

### Requirement: The run-set index is manual and derived

`bsim index` SHALL write only `INDEX.md` in the run set and SHALL NOT write a
case's `state.json`. An `init` or `advance` SHALL NOT refresh a run-set index. A
directory without `state.json`, a dot-directory, or a `_*` directory SHALL NOT
be a case.

#### Scenario: Indexing a workspace

- **WHEN** `bsim index --workspace <dir>` runs
- **THEN** it writes one derived `INDEX.md` under `<workspace>/runs/` and leaves
  every case state unchanged

#### Scenario: A non-case directory

- **WHEN** the run set contains a directory without `state.json`
- **THEN** `bsim list` skips it and the run set has no state file

### Requirement: bsim calc reads only numeric basis values

`bsim calc` SHALL skip non-numeric `basis.json` values (rules, statements, gaps) and SHALL fail only when a derived metric's named input is missing or non-numeric. It SHALL NOT require every `B-*` value to be a number.

#### Scenario: A rule row

- **WHEN** the Basis has a non-numeric rule or statement row
- **THEN** the command still computes the derived metrics from the numeric rows

#### Scenario: A missing derived input

- **WHEN** a derived metric's named input is missing or non-numeric
- **THEN** the command fails with a named input error, not a silent zero

### Requirement: A run's identity record is write-once

`bsim init` SHALL write `RUN_RECORD.md` once with `run_id`, `run_schema_version`,
`created_with`, `created_at`, `run_type`, and `bp_sha256`. `bsim` SHALL NOT rewrite it.
The structure gate SHALL fail when the record disagrees with `state.json`. A state without
a version SHALL count as legacy only when the run's record does not declare one; a record
that declares a version SHALL fail the gate instead of skipping the contract.

#### Scenario: A new run has a matching record

- **WHEN** `bsim init` creates a run
- **THEN** `RUN_RECORD.md` has the six identity fields and the structure gate passes

#### Scenario: The record disagrees with state

- **WHEN** `RUN_RECORD.md` names a different `run_id` or `bp_sha256`
- **THEN** the structure gate fails and names the field

#### Scenario: A downgraded state

- **WHEN** a v11 run's `state.json` loses `run_schema_version` while its record still
  declares v11
- **THEN** the record and structure gates fail; the run is not read as legacy

### Requirement: A current run's rerun is a material iteration

For a v4+ run at `simulated|reviewed|validated`, `bsim rerun` SHALL move `assessment/`,
`candidates/`, `pev/`, `panel/`, `work/`, `scenarios/`, and `deliverables/` to
`history/iter-<old>/`, restore the templates, increment `iteration`, return to `basis`,
and clear `basis_digest`, `active_candidate`, `active_decision`, and the comparison round.
It SHALL keep `input/`, `basis/`, and the record, and SHALL NOT write a second state store.

#### Scenario: A rerun after simulation

- **WHEN** a v4+ run at `simulated` reruns
- **THEN** the phase is `basis`, the iteration is incremented, and the old evidence is under `history/iter-<old>/`

#### Scenario: A fresh comparison round

- **WHEN** a run with a confirmed comparison set and `comparison_round: 1` reruns
- **THEN** the new iteration starts at round 0 and the old set does not arm the candidate route

### Requirement: Current research is one approved, frozen batch

A v2+ run SHALL execute public research only from `research/plan.json` with `status: approved`, exact URLs, and a `research_approve approve` row at `intake`, `framed`, or `basis`. The host guard SHALL deny `web_fetch` for an unapproved URL, any `web_search`, a restricted/secret run, or a phase at/after `reviewed`; a missing/malformed plan SHALL fail closed.

#### Scenario: An unapproved URL

- **WHEN** the Lead calls `web_fetch` on a URL absent from the approved plan
- **THEN** the host guard denies it

#### Scenario: A post-H1 fetch

- **WHEN** the run is at `reviewed` and `web_fetch` runs
- **THEN** the guard denies the frozen batch

#### Scenario: No plan

- **WHEN** a v2+ run has no `research/plan.json`
- **THEN** `web_fetch` is denied, not silently allowed

#### Scenario: Approval during Basis before basis_authorize

- **WHEN** a run advances to `basis` to assign `B-*` ids, submits `research/plan.json` referencing those ids, and calls `bsim research approve` before `basis_authorize`
- **THEN** approval succeeds and `research record` executes cleanly, while `research approve` after advancing to `simulated` is still rejected

### Requirement: A run records and enforces its agent pack

A v10 run SHALL record `agent_pack {name, version, digest}` in `state.json` and
`RUN_RECORD.md`. `bsim status` SHALL report a mismatch; `bsim check --gate pack`
and every state-writing command SHALL fail closed on a mismatch. A v9 run
without the field SHALL be reported as unpinned, not passed as compatible.

#### Scenario: The same pack

- **WHEN** a v10 case runs with the pack name, version, and digest it recorded
- **THEN** `bsim status` and `bsim check --gate pack` pass

#### Scenario: A different pack

- **WHEN** the current pack has a different version or digest
- **THEN** `bsim status` names both identities, `bsim check --gate pack` fails,
  and `bsim advance` refuses without changing state

#### Scenario: A legacy run

- **WHEN** a v9 case has no `agent_pack`
- **THEN** the pack gate reports `unpinned` and a write command warns but does
  not claim the pack was verified

### Requirement: A case entry and discovery are relocatable

`bin/bsim` SHALL resolve `BSIM_PACK`, then the pack the case records in
`state.json.created_with`, installed under `$DSH_HOME`, then `bsim` on `PATH`. It SHALL
have no checkout branch or absolute creating-machine path, and SHALL refuse a record no
installed pack matches. Entry and discovery SHALL resolve a workspace as `deployment`
specifies; `bsim adopt` SHALL copy a legacy case into `<workspace>/runs/`. Paths written
into the case SHALL be relative.

#### Scenario: A moved case

- **WHEN** a case is copied to another directory and `BSIM_PACK` points at a
  compatible pack
- **THEN** `bin/bsim status` runs without editing the wrapper

#### Scenario: The recorded pack

- **WHEN** `DSH_HOME` holds two profile packs of different versions and the case records
  one of them
- **THEN** `bin/bsim --which` names the installed pack whose version matches the record,
  and `bin/bsim status` runs under that pack

#### Scenario: A recorded version is not installed

- **WHEN** the case records a pack version that no installed profile holds
- **THEN** `bin/bsim` exits non-zero and names the recorded version and the versions found

#### Scenario: A missing pack

- **WHEN** no `BSIM_PACK`, installed profile pack, or `bsim` on `PATH` resolves
- **THEN** `bin/bsim` exits non-zero and names the install/`BSIM_PACK` action

#### Scenario: A configured data root is removed

- **WHEN** `BSIM_CASES` is set
- **THEN** `bsim list` fails with a removal message; use `--workspace`

#### Scenario: An adopted case

- **WHEN** `bsim adopt /old/cases/case-x --workspace W` runs
- **THEN** `W/runs/case-x` holds a copy, the source is unchanged, and
  `logs/migration.json` names the source

#### Scenario: No absolute path

- **WHEN** a case is initialized, adopted, and advanced
- **THEN** no file under the case contains the creating machine's absolute path

### Requirement: A closed run is unpublished until publish

`bsim advance --to closed` SHALL set `status: closed_unpublished`. Only
`bsim publish` SHALL set `accepted_working_view`, and it SHALL require the
run to be `closed_unpublished`. A second publish SHALL fail without changing
state. The compass and status label SHALL distinguish the two states.

#### Scenario: Advance to closed

- **WHEN** a run that passes the final and review gates advances to `closed`
- **THEN** `status` is `closed_unpublished` and the compass offers `deliver`

#### Scenario: Publish after present

- **WHEN** a closed-unpublished run's session log contains the FINAL present
  event
- **THEN** `bsim publish` sets `accepted_working_view` and appends a PASS row

#### Scenario: Publish twice

- **WHEN** an `accepted_working_view` run requests `bsim publish` again
- **THEN** the command fails, names the already-published status, and writes no
  new state

#### Scenario: A v9 closed run

- **WHEN** a v9 run is already `closed` with `accepted_working_view`
- **THEN** it remains readable and is not rewritten by this contract

### Requirement: Publish accepts a portable present receipt

`bsim publish` SHALL accept a matching `logs/present.jsonl` receipt only when
the session log is absent, unreadable, or unsupported. A readable log is the
evidence; a receipt SHALL reconcile by `seq`/`call_id`, and the presented FINAL
SHALL be this case's current FINAL or its recorded migration source. A
same-named case elsewhere SHALL NOT reconcile. A failed reconciliation SHALL
fail closed and name both; receipt-only acceptance SHALL be logged.
With neither source, publish SHALL fail.

#### Scenario: A moved case with a receipt

- **WHEN** a closed-unpublished case is moved with a recorded `migrated_from`
  and its receipt matches the log event at the old path, with no log readable
- **THEN** `bsim publish` sets `accepted_working_view` and the row names
  `receipt-only`

#### Scenario: A different case with the same basename

- **WHEN** the log's presented FINAL belongs to another case with the same
  basename and no migration record names it
- **THEN** publish fails closed and leaves the status unchanged

#### Scenario: A receipt for another session

- **WHEN** the receipt names a different session id
- **THEN** publish ignores it and falls back to the log; with no matching log it
  fails and names the receipt path

#### Scenario: A receipt for another file

- **WHEN** the receipt names `deliverables/OTHER.md`
- **THEN** publish does not accept it as FINAL evidence

#### Scenario: Log only

- **WHEN** no receipt exists and the original log contains a matching
  `deliverables/presented` event for this case
- **THEN** publish succeeds exactly as before

#### Scenario: Neither source

- **WHEN** no matching receipt exists and no readable log is available
- **THEN** publish fails and names the receipt path and the session log path

#### Scenario: A moved case whose log still exists

- **WHEN** the copied case's receipt matches an event `seq` in the readable log,
  whose recorded path is the pre-move absolute path, and the case records that
  path as its migration source
- **THEN** publish succeeds on the log and the check-log row names `session log`

#### Scenario: A receipt that does not reconcile

- **WHEN** a readable log has no `deliverables/presented` event at the receipt's
  `seq`, or the `call_id` differs where both carry one
- **THEN** publish fails closed, names the receipt path and the log path, and
  status is unchanged

#### Scenario: An unsupported generation

- **WHEN** the linked session directory holds only a `session.vN` generation this
  pack does not read, and a matching receipt exists
- **THEN** publish accepts the receipt and the row names `receipt-only` plus the
  generation

### Requirement: A case continues under a compatible pack by explicit acceptance

A state write SHALL continue under a different pack only after the current
identity is accepted for a `run_schema_version` within the supported range. A
same-schema digest difference SHALL fail and name `bsim accept-pack`; a schema
outside the range SHALL fail closed and name the range.

#### Scenario: Same schema, different pack

- **WHEN** a v10 case runs under a pack with a different behavior digest and no
  `pack_accept`
- **THEN** `bsim advance` fails and names `bsim accept-pack`

#### Scenario: The accept record

- **WHEN** `bsim accept-pack` succeeds
- **THEN** `state.pack_accept` carries the digest, behavior digest, assets
  digest, version, schema, and time, and `logs/checks.md` gains a row

#### Scenario: Accept then continue

- **WHEN** the same case runs `bsim accept-pack` and then `bsim advance`
- **THEN** `pack_accept` records the current identity and the write continues

#### Scenario: Unsupported schema

- **WHEN** a case's `run_schema_version` is below the supported minimum
- **THEN** every state-writing command fails and names the supported range

#### Scenario: A legacy case

- **WHEN** a case has no `run_schema_version` and no `agent_pack`
- **THEN** it remains `unpinned` and is not reported as a mismatch

### Requirement: A case migrates by copy-forward

`bsim migrate-case <old> <new>` SHALL copy a case to a new directory and write a
new identity: the target basename as `run_id`, a fresh `created_at`, a cleared
`session_id`, the current pack identity, no `pack_accept`, and a
`migrated_from` record naming the source run id, schema, digest, session, and
time. It SHALL NOT modify the source case. It SHALL refuse a non-empty target,
a target inside the source, and an unsupported source schema.

#### Scenario: A clean migration

- **WHEN** a supported v10 case migrates to an empty target
- **THEN** the new case has the new run id, no session, a `migrated_from` row,
  and the source `state.json` is byte-identical

#### Scenario: A non-empty target

- **WHEN** the target contains a file
- **THEN** the command fails before writing and the source is unchanged

#### Scenario: An unsupported source

- **WHEN** the source schema is outside the pack's supported range
- **THEN** the command fails and names the range

### Requirement: A case cannot be created inside a DSH-owned root

`bsim init`, `createCase`, and the run-settings write path SHALL refuse a
workspace inside the pack, the profiles tree, `$DSH_HOME/sessions`,
`$DSH_HOME/bizsim`, `workspace-documents`, or the home root itself; SHALL refuse
a filesystem root; and SHALL refuse a run bundle (a directory carrying
`state.json` at its root), naming the parent project directory. They SHALL
create a run bundle only under `<workspace>/runs/`. A workspace under the OS home
but outside those roots SHALL be allowed.

#### Scenario: A session-state path

- **WHEN** `bsim init --workspace $DSH_HOME/sessions/x --bp ... --type ...` runs
- **THEN** it fails before writing and names the session root

#### Scenario: A user workspace

- **WHEN** a run is initialized in a workspace under `<OS home>/project`
- **THEN** it succeeds at `<OS home>/project/runs/case-<slug>`

#### Scenario: An index inside a protected root

- **WHEN** `bsim index $DSH_HOME/bizsim` runs
- **THEN** it fails before writing `INDEX.md`

#### Scenario: A run bundle is not a workspace

- **WHEN** `bsim init --workspace <project>/runs/case-outer` or a settings POST
  names that case directory
- **THEN** it fails before writing and names `<project>` as the workspace

#### Scenario: The filesystem root is not a workspace

- **WHEN** a write command receives the filesystem root as its workspace
- **THEN** it fails before writing and asks for a project directory

### Requirement: Session-log access uses one supported-generation adapter

`bsim` SHALL read DSH session logs through one adapter that declares the
supported generations. A directory whose only log is another `session.vN`
SHALL fail with the supported list and the host range. A header read SHALL
decompress only until the `session` event. Summary, timeline, and present scans
SHALL process events incrementally, so memory is bounded by the largest event; a
line split across chunks or frames SHALL parse once. Session cwd comparisons
SHALL use canonical paths.

#### Scenario: A v4 log

- **WHEN** a case links a session whose log is v4
- **THEN** the link and trace resolve it as before

#### Scenario: An unsupported generation

- **WHEN** the session directory contains only `session.v5.jsonl`
- **THEN** the command fails and names the supported v3/v4 generations

#### Scenario: A multi-frame header

- **WHEN** the `session` event is in the second frame of a zstd log
- **THEN** the header is read without decompressing the remaining frames

#### Scenario: A symlinked case

- **WHEN** the case directory is a symlink to the session cwd
- **THEN** the cwd comparison matches by canonical path

#### Scenario: A line split across frames

- **WHEN** one JSON line spans two zstd frames
- **THEN** the adapter parses it once

#### Scenario: A scan stops at the first match

- **WHEN** a present event appears before the end of a long log
- **THEN** the scan stops there instead of reading the rest

### Requirement: The trace gate identifies a Lead run without prompt prose

The `trace` gate SHALL pass when the linked log has `agentPreset: lead`, the
Lead tool face (`ask_user_question`, `present`, `analyst`, `critic`, `panelist`,
`validator`), an assistant message, and a last `turn/end`. It SHALL NOT require
a specific system-prompt string.

#### Scenario: A Lead run without the prose marker

- **WHEN** the log has the Lead preset and role tool face but the system text
  does not contain a BizSim persona string
- **THEN** the trace gate passes

#### Scenario: A missing tool face

- **WHEN** the log omits `present`
- **THEN** the trace gate fails and names the missing tool

#### Scenario: A non-Lead preset

- **WHEN** the log records another preset
- **THEN** the trace gate fails

#### Scenario: A removed team tool is not required

- **WHEN** the log has the four role tools and no `spawn_teammate`
- **THEN** the trace gate does not fail for the absent team tool

### Requirement: Export writes a verifiable case package

`bsim export <case> [--out <file>] [--no-history] [--force] [--json]` SHALL
write one USTAR tar whose first entry is a schema-1 `manifest.json`. The
manifest SHALL name the case run id/schema/type, the pack identity and digests,
and every included file's relative path, bytes, and SHA-256. The export SHALL
exclude `.bsim.lock`, `*.tmp`, `*.tar`, `*.tgz`, `.git/`, `node_modules/`, and
(with `--no-history`) `history/`, and SHALL NOT include a DSH session log.

#### Scenario: A default export

- **WHEN** `bsim export <case>` runs on a case with FINAL, a receipt, and a history iteration
- **THEN** the tar contains `manifest.json` first, the receipt, and the history files, and every manifest hash matches

#### Scenario: A lean export

- **WHEN** `--no-history` is passed
- **THEN** the history entries are absent and the manifest files list matches the tar

#### Scenario: An unsafe output

- **WHEN** `--out` points inside the case or an existing file without `--force`
- **THEN** the command fails and leaves the case unchanged

#### Scenario: A symlink in the case

- **WHEN** the case contains a symlink
- **THEN** export refuses it instead of packaging an escaping path

### Requirement: Import verifies a package and creates a new case

`bsim import <archive.tar> <new-dir>` SHALL read the manifest, reject an
absolute or `..` path, verify every file's bytes and SHA-256, require
`state.json` and `RUN_RECORD.md`, and create the case in a staging directory
before the final rename. It SHALL refuse a missing or non-empty target and SHALL
NOT overwrite an existing case.

#### Scenario: A roundtrip

- **WHEN** a case is exported and imported into a new directory
- **THEN** `bsim status` reads the new case, the source is unchanged, and the manifest files are present

#### Scenario: A hash mismatch

- **WHEN** an archive file's bytes do not match the manifest
- **THEN** import fails, writes no case, and names the file

#### Scenario: A traversal path

- **WHEN** an archive entry is `../escape` or an absolute path
- **THEN** import rejects it before writing outside the target

#### Scenario: An existing target

- **WHEN** the target directory is non-empty
- **THEN** import fails and leaves the target untouched

### Requirement: Archive, restore, and purge are explicit lifecycle commands

The case lifecycle SHALL expose explicit archive, restore, and purge commands. Archive is
a reversible move under the case's run set; restore returns it to a non-existing target;
purge removes only an archived case whose run id matches and is confirmed. A move and its
audit row SHALL be one action: when the row cannot be appended, the move SHALL be rolled
back (or the failure SHALL name the moved path), so the result matches the tree. No command
SHALL read or delete a DSH session log.

#### Scenario: Archive and restore

- **WHEN** `bsim archive <case> --yes` and then `bsim restore <archived>` run
- **THEN** the case moves under `.archive` with a sidecar, `bsim list` hides it,
  and restore returns the sidecar's original basename

#### Scenario: The archive row

- **WHEN** archive or restore succeeds
- **THEN** the case's `logs/checks.md` gains an `archive` or `restore` row

#### Scenario: An unwritable audit log

- **WHEN** the audit row cannot be appended (for example `logs/checks.md` is a directory)
- **THEN** archive rolls the move back and removes its sidecar, restore rolls the move
  back and keeps its sidecar, and both report the failure

#### Scenario: A live lock

- **WHEN** `bsim archive` runs while `.bsim.lock` exists
- **THEN** it fails and the case stays in place

#### Scenario: Purge confirmation

- **WHEN** purge lacks `--yes` or names a different run id
- **THEN** it fails and the archived case remains
- **AND** a successful purge appends a row to `.archive/_audit.jsonl`

#### Scenario: No session log

- **WHEN** a case is archived or purged
- **THEN** no file under `$DSH_HOME/sessions` is read or removed

### Requirement: A frozen BP copy names its source

`bsim init` SHALL write `input/BP.source.json` next to the frozen copy with `schema: 1`,
`name`, `sha256`, and `captured_at`. `name` SHALL be the basename of the operator's BP
path, `sha256` SHALL equal `state.bp_sha256`, and the note SHALL NOT contain an absolute
path. A case without the note SHALL remain readable and SHALL NOT fail any gate; a present
note that disagrees with state or carries a directory SHALL fail the structure gate.

#### Scenario: A new case records the BP name

- **WHEN** `bsim init` creates a case from an absolute path ending in `acme-bp.md`
- **THEN** `input/BP.source.json` has `schema: 1`, `name: acme-bp.md`, `sha256` equal to
  `state.bp_sha256`, and an ISO `captured_at`

#### Scenario: The note never leaks a machine path

- **WHEN** the operator passes an absolute BP path
- **THEN** the note contains no directory separator and no home prefix

#### Scenario: A tampered note

- **WHEN** a present note's sha256, name, or schema disagrees with state or carries a
  directory component
- **THEN** the structure gate fails naming the note field

#### Scenario: A legacy case without the note

- **WHEN** an existing case has no `input/BP.source.json`
- **THEN** `bsim status` and `bsim check` behave as before

### Requirement: Persisted case evidence carries portable paths

Text that `bsim` writes into a case as evidence SHALL use the case directory as `.`
and the DSH home as `$DSH_HOME` (or `~` when the home is unresolved), never the
absolute path of the case, the DSH home, or the OS home. This covers
`logs/checks.md` rows from any producer, including `bsim check` and
`bsim publish`, and the derived `TRACE.md`. Errors printed to the operator
SHALL keep the real path.

#### Scenario: A failure row names the case, not the machine

- **WHEN** `bsim publish` appends a FAIL row naming the receipt under the case
- **THEN** the row shows `./logs/present.jsonl` and no absolute case path

#### Scenario: A check row names the home as a token

- **WHEN** `bsim check --gate trace` fails and names the searched sessions root
- **THEN** the row shows `$DSH_HOME/sessions`, not the absolute home

#### Scenario: A derived trace names the home, not the machine

- **WHEN** `bsim trace --write` resolves a session log under `$DSH_HOME`
- **THEN** `TRACE.md` names `$DSH_HOME/sessions/…` and contains no absolute home
  path

#### Scenario: An unset home falls back to the token

- **WHEN** `DSH_HOME` is unset while the trace is written
- **THEN** `TRACE.md` uses `~` or `DSH_HOME unset`, never the expanded home path

#### Scenario: The operator still sees the real path

- **WHEN** a command fails and names the receipt or log file
- **THEN** the thrown error keeps the absolute path while the persisted row uses
  the portable form

### Requirement: The effective agent preset is the last selection event

A session summary SHALL report the `agentPreset` of the last
`agent-preset/selected` event, falling back to the `session` header when no
selection was recorded. The trace gate and the derived trace SHALL use that
effective value.

#### Scenario: A page session switched seats

- **WHEN** a session is created with `standard` and later records
  `agent-preset/selected` `lead`
- **THEN** the summary and the trace gate see `lead`

#### Scenario: No selection event

- **WHEN** a session log has only the header preset
- **THEN** the summary reports the header value

#### Scenario: A selection to another preset

- **WHEN** the last selection is `analyst`
- **THEN** the trace gate fails and names `analyst`

### Requirement: User-facing run output follows the case language

The Lead, Analyst, Critic, Panelist, and Validator SHALL write user-facing prose
in the case's delivery language (`zh` or `en`; a case without `language` is
`zh`) and SHALL keep identifiers, enums, file names, and code in English. A
brief, a verdict rationale, a crux reason, or a gap impact SHALL NOT be emitted
in a language other than the case language.

#### Scenario: A manager reads a panel verdict

- **WHEN** a panelist writes `panel/verdicts/<lens>.json` for a `zh` case
- **THEN** its `rationale` and `dissent_note` prose is Chinese
- **AND** its `verdict` enum stays English

#### Scenario: A manager reads an English panel verdict

- **WHEN** a panelist writes `panel/verdicts/<lens>.json` for an `en` case
- **THEN** its `rationale` and `dissent_note` prose is English
- **AND** its `verdict` enum stays English

#### Scenario: An English paragraph survives

- **WHEN** the read-through finds a user-facing paragraph not in the case
  language
- **THEN** the preset rule or the communication reference is corrected before
  the change lands

### Requirement: Each completed phase ends with a five-line executive brief

After a phase that produces a user-visible result, the Lead SHALL post one brief with five labelled lines: progress, conclusion, basis, what the human must decide, and reliability. The brief SHALL NOT name tools, commands, file paths, gates, or schema fields.

#### Scenario: Simulation completes

- **WHEN** the simulation phase completes
- **THEN** the Lead posts one five-line brief
- **AND** names the next checkpoint or says no human input is needed

#### Scenario: A malformed brief

- **WHEN** a brief omits or reorders a line
- **THEN** the cockpit keeps the original text and marks the brief incomplete
- **AND** the run does not block

### Requirement: Each human checkpoint is one decision card

H0, H1, and H2 SHALL each be one `ask_user_question` call with one question, finite declared options, a recommended option first when one exists, and one consequence sentence per option. The run SHALL NOT ask a checkpoint question mid-phase or split one checkpoint across cards.

#### Scenario: H2 adoption

- **WHEN** the run reaches the H2 disposition
- **THEN** the Lead sends one card whose options map to `adopt|revise|alternative|reject`

#### Scenario: A mid-phase question would help

- **WHEN** an answer would be useful between checkpoints
- **THEN** the Lead records an assumption, a gap, or a block instead of asking

### Requirement: A closed run keeps a frozen trace summary

A run bundle SHALL freeze `logs/session-summary.json` at close and refresh it on publish while the DSH session log is reachable, and `bsim trace` SHALL fall back to that frozen record when the log is gone without presenting it as a live re-read.

#### Scenario: Closing a run with a reachable log

- **WHEN** a run advances to `closed` and its session log can be read
- **THEN** `logs/session-summary.json` holds the projection, its `frozen_at` time,
  and the source log identity
- **AND** the raw log is not copied into the run bundle

#### Scenario: Publishing a closed run refreshes the frozen trace summary

- **WHEN** a closed run executes `publish` (`accepted_working_view`) while its session log is reachable
- **THEN** `logs/session-summary.json` is refreshed with the updated `frozen_at` time, turn outcome, counts, and goal state

#### Scenario: A closed run whose home is gone

- **WHEN** the session log is no longer reachable and a frozen summary exists
- **THEN** `bsim trace` prints the frozen facts, the time they were frozen, and the
  log they came from
- **AND** it does not print `no session log linked; symptoms unavailable`

#### Scenario: A readable log wins

- **WHEN** the session log is readable
- **THEN** `bsim trace` reports the live log and does not consult the frozen record

#### Scenario: Nothing to freeze

- **WHEN** a run closes or publishes with no linked session, or with a log that cannot be read
- **THEN** advancing and publishing still succeed and leave no stale live assumption

### Requirement: The trace projection reports child sessions

`bsim trace` and `TRACE.md` SHALL enumerate sessions whose `parentSession` is
the linked Lead session, and report each child's `agentPreset`,
`delegationDepth`, and subagent label. A child with `agentPreset: lead` SHALL be
reported as a role-clone warning; a child log that cannot be read SHALL be
reported as unavailable, not as a pass. The projection SHALL NOT copy child
logs into the run bundle.

#### Scenario: A child with its own preset

- **WHEN** a child session records `parentSession` equal to the linked Lead and
  `agentPreset: panelist`
- **THEN** the trace projection names the child with its preset and depth

#### Scenario: A Lead-preset child

- **WHEN** a child session records `agentPreset: lead`
- **THEN** the trace projection reports a role-clone warning naming the child

#### Scenario: An unreadable child

- **WHEN** a child directory exists but its log cannot be read
- **THEN** the trace projection reports the child as unavailable instead of
  omitting it or reporting it as a pass

### Requirement: Full runs use fixed subagent roles

A full run (`quick_review`, `stress_test`, `decision_review`) SHALL start its
analyst, critic, panelist, and validator work through the fixed role subagent
tools, each bound to its Agent Preset at depth 1. A role child SHALL record its
own `agentPreset`; the Lead preset SHALL NOT expose a generic subagent tool that
can inherit the Lead composition.

#### Scenario: A fixed role child

- **WHEN** the Lead starts the `panelist` tool
- **THEN** the child records `agentPreset: panelist` and the panelist persona

#### Scenario: A generic fallback

- **WHEN** the Lead preset exposes a generic subagent tool instead of the fixed
  role tools
- **THEN** the preset test fails naming the generic tool

### Requirement: A run has one durable goal

At the first human turn of a governed run, before H0, the Lead SHALL create one
persisted goal whose objective names the run's published completion and the
HITL contract. The goal SHALL span the run's turns; a phase goal created after
H0/H1/H2 SHALL NOT be the design. A session resume or fork leaves the goal
disarmed until the human asks to continue.

#### Scenario: The first human turn creates the goal

- **WHEN** a run starts from a human request
- **THEN** the Lead creates one goal before the H0 question and the log records
  a `goal/change` create

#### Scenario: A phase goal is not the design

- **WHEN** H1 is answered and the run enters the candidate phase
- **THEN** the run continues under the existing goal; no new phase goal is
  created from a tool result

#### Scenario: A resumed session is disarmed

- **WHEN** the session is resumed or forked
- **THEN** the goal is not armed; a human "continue" re-arms it with
  `update_goal resume`

### Requirement: The run goal yields at every human checkpoint

A goal round SHALL NOT advance the phase, write `state.json`, or record a
human decision while an H0/H1/H2 Ask is pending. The goal SHALL complete only
after `bsim publish`/close, and SHALL be blocked only for a concrete hard stop;
a blocked goal is resumed by a human turn.

#### Scenario: A pending checkpoint does not authorize an advance

- **WHEN** a goal round runs while an H0/H1/H2 Ask is pending
- **THEN** the Lead does not advance the phase or write state, and the goal
  remains active or is blocked after the same condition persists

#### Scenario: Publish completes the goal

- **WHEN** `bsim publish` and the final gate succeed
- **THEN** the Lead marks the goal complete

#### Scenario: A hard stop blocks the goal

- **WHEN** a concrete hard stop prevents completion
- **THEN** the Lead marks the goal blocked with the concrete condition and the
  human can resume it

#### Scenario: A human decision is not operator-owned

- **WHEN** the goal round records an H0/H1/H2 decision
- **THEN** the decision uses the human owner, not an operator substitute

### Requirement: A case records its delivery language

`state.json` SHALL carry `language` (`zh` or `en`) for a case created at v10 or
later. An explicit `bsim init --language` SHALL win. Without it, `init` SHALL
use the interface locale recorded in the workspace settings `locale`, falling
back to `zh` only when none is recorded, and SHALL log that provenance
(`explicit` | `settings` | `default`) to `logs/checks.md`. A case without the field SHALL read as `zh`; `CURRENT.md`
SHALL show it. The field SHALL NOT change `run_schema_version`.

#### Scenario: Default init

- **WHEN** `bsim init` runs without `--language` and the workspace records no
  interface locale
- **THEN** `state.json` carries `language: "zh"`, `CURRENT.md` carries
  `- language: zh`, `logs/checks.md` records `language_source=default`, and the
  CLI warns that the language fell back

#### Scenario: English init

- **WHEN** `bsim init --language en` runs
- **THEN** `state.json` carries `language: "en"` and `CURRENT.md` carries
  `- language: en`

#### Scenario: Init follows the interface locale

- **WHEN** the workspace settings record `locale: en` and `bsim init` runs
  without `--language`
- **THEN** `state.json` carries `language: "en"`, `CURRENT.md` carries
  `- language: en`, and `logs/checks.md` records `language_source=settings`

#### Scenario: The explicit flag wins

- **WHEN** the workspace settings record `locale: en` and `bsim init --language
  zh` runs
- **THEN** `state.json` carries `language: "zh"` and `logs/checks.md` records
  `language_source=explicit`

#### Scenario: Invalid language

- **WHEN** `bsim init --language fr` runs
- **THEN** it fails before creating a run directory or writing state

#### Scenario: A legacy case

- **WHEN** a v10 `state.json` has no `language`
- **THEN** it remains readable, the effective language is `zh`, and no state file
  is rewritten

### Requirement: A v11 run declares a run posture

A run with `run_schema_version` 11 or later SHALL carry exactly one
`## Run posture` table in `frame/GOAL.md` with the columns
`field | value | source | note`. It SHALL declare exactly one row each for
`family`, `evidence`, and `output`; a `conventions` row MAY appear. `source`
SHALL be `declared`, `derived`, or `default`; a `derived` row SHALL carry a
non-placeholder `note`. A second `## Run posture` heading or table SHALL fail. A v10 or older run SHALL NOT be required to carry the table.

#### Scenario: A valid posture passes

- **WHEN** a v11 run has the three required rows and every value and source is
  in its enum
- **THEN** `bsim check --gate frame` passes

#### Scenario: A missing table fails

- **WHEN** a v11 run's `frame/GOAL.md` has no `## Run posture` table
- **THEN** the `frame` gate fails naming the missing table

#### Scenario: A derived row needs a reason

- **WHEN** a posture row has `source: derived` and an empty or placeholder
  `note`
- **THEN** the `frame` gate fails naming the row

#### Scenario: A legacy run keeps the old rule

- **WHEN** a v10 run has no `## Run posture` table
- **THEN** the `frame` gate applies only the pre-v11 frame rules

#### Scenario: A duplicate posture table fails

- **WHEN** a v11 frame has a second `## Run posture` heading or table
- **THEN** the `frame` gate fails naming the duplicate section, and
  `CURRENT.md` shows `posture: none`

### Requirement: Run posture values are closed enums

`family` SHALL be one of `underwriting`, `strategic-positioning`,
`operational-feasibility`, `decision-analysis`, `diligence`, or
`scenario-planning`. `evidence` SHALL be one of `bp_only`, `public_research`,
`internal_data`, or `named_human`. `output` SHALL be one of `brief`,
`one_pager`, or `board_memo`. An unknown value, an unknown field, or a duplicate
field SHALL fail the `frame` gate.

#### Scenario: An unknown family fails

- **WHEN** a posture row says `family: platform` or `evidence: web`
- **THEN** the `frame` gate fails naming the row and field

#### Scenario: A duplicate field fails

- **WHEN** the table has two `output` rows
- **THEN** the `frame` gate fails naming the duplicate

### Requirement: The compass names the run posture

`CURRENT.md` SHALL carry one `- posture:` line derived from the frame: the three
declared values when the table is valid, and `none` when the run has no posture
table. The line SHALL be written by `bsim` on the same status/advance writes as
the rest of the compass; it SHALL NOT be a second state or a writable surface.

#### Scenario: A v11 run shows its posture

- **WHEN** `bsim status` writes the compass for a v11 run with a valid posture
- **THEN** `CURRENT.md` contains `- posture: family=…, evidence=…, output=…`

#### Scenario: A run without posture shows none

- **WHEN** the compass is written for a run with no posture table
- **THEN** the line is `- posture: none`

### Requirement: H0 creates the case from the BP it read

A governed run SHALL NOT have a case directory before its H0 `frame_run
confirm`. On confirm, the Lead SHALL create the case with the BP it read, the
confirmed question, and the resolved `run_type`; it SHALL set the session
working directory to the new run before recording `state.session_id`. A stop at
H0 SHALL leave no case. A `run_type` SHALL be one of the three resolved types,
never `auto`.

#### Scenario: A confirm creates one case

- **WHEN** the human confirms H0 for a BP pasted in the conversation
- **THEN** one case exists under `<workspace>/runs/` with the confirmed question
  and the resolved `run_type`

#### Scenario: The creating session proves its working directory

- **WHEN** a fresh session confirms H0 and the Lead sets the working directory
  to the new run
- **THEN** the session log records a `working-directory/change` to the run, and
  `bsim session` records that session in `state.session_id`

#### Scenario: A stop leaves nothing

- **WHEN** the human chooses stop at H0
- **THEN** no case directory is created, and the run goal is completed rather
  than left active

#### Scenario: Auto is resolved before creation

- **WHEN** the settings say `自动` and the Lead proposes `中速`
- **THEN** the created case records `stress_test` and the H0 message says
  `自动 → 中速`

### Requirement: The archive move is a real-directory operation

`bsim archive` SHALL judge the case source and the `.archive` destination as real
directories before writing a sidecar or moving anything. When the case source, an
existing `.archive`, or any component between the run set and either is a symbolic
link or a non-directory, the command SHALL refuse, name the path and its target,
and leave the case byte-identical — no sidecar, no audit row, and nothing outside
the run set. A plain run set SHALL archive and restore as before.

#### Scenario: A symlinked .archive destination

- **WHEN** `<workspace>/runs/.archive` is a symbolic link and `bsim archive <case> --yes` runs
- **THEN** the command refuses naming the link, writes no sidecar, leaves the case
  in the run set, and the link target receives nothing

#### Scenario: A symlinked case source

- **WHEN** the case argument is a symbolic link to a real case
- **THEN** the command refuses, the link and the real case are untouched, and no
  archive audit row is written into the original case

#### Scenario: A non-directory .archive

- **WHEN** a regular file occupies `<workspace>/runs/.archive`
- **THEN** the command refuses naming the path and the case stays in the run set

#### Scenario: A plain run set

- **WHEN** the source is a real case directory and `.archive` is absent or a real directory
- **THEN** the move, sidecar, and audit row land as before

### Requirement: An imported case carries no foreign session pointer

`bsim import` SHALL write the created case's `state.json` with `session_id: null` and
a `migrated_from` row naming the source run id, schema, pack digest, session id, and
time. It SHALL NOT copy a session pointer the importing home cannot resolve. Every
other file SHALL be written from the verified archive unchanged, and the manifest and
hash checks SHALL be unchanged.

#### Scenario: A case exported with a session

- **WHEN** a case whose `state.session_id` names a session in another home is exported
  and imported
- **THEN** the imported `state.session_id` is null, `migrated_from.session_id` is the
  source id, and every other file matches the archive

#### Scenario: The trace gate after an import

- **WHEN** `bsim check --gate trace` runs on the imported case
- **THEN** it reports that no session is linked and names how to link one, and it does
  not report a missing log for the source session

#### Scenario: A case with no session

- **WHEN** the exported case has no `state.session_id`
- **THEN** the import succeeds and still records `migrated_from` with a null source
  session

#### Scenario: The manifest is still verified

- **WHEN** the archive's bytes disagree with its manifest
- **THEN** the import fails before writing anything, as before

### Requirement: Case-domain commands and helpers read and write through contained channels

Case-domain reads and writes in `research.mjs`, `calc`, `rerun`, `runs` (`listRuns` and `index`), `new-case`, `check`, and cockpit `routes` SHALL route through `caseFiles`, `writeAtomic`, `assertRealPath`, `readState`, or shared kernel helpers rather than uncontained `node:fs` calls. `write.mjs#appendContained` SHALL open the target leaf with `O_NOFOLLOW` and verify `fstatSync(fd).isFile()`, refusing a symlinked or non-regular leaf with `GrammarError` (`G18` or `G19`).

#### Scenario: appendContained refuses a symlinked leaf at open time

- **WHEN** `appendContained` targets a leaf path inside the case that is a symlink (including when opened with `O_NOFOLLOW`)
- **THEN** `appendContained` refuses the write naming `G18` and writes nothing through the link

#### Scenario: rerun rotates directories through contained real paths

- **WHEN** `bsim rerun` moves iteration directories to `history/iter-<n>` and resets templates while a target directory or `history` segment is a symlink escaping the case
- **THEN** `bsim rerun` fails closed without writing outside the case

#### Scenario: bsim index writes INDEX.md through atomic contained write

- **WHEN** `bsim index --workspace <dir>` writes `INDEX.md` while `INDEX.md` is a symlink inside the run set
- **THEN** `bsim index` refuses to overwrite through the symlink

### Requirement: Case lifecycle moves, identity transfers, and external outputs use shared operation skeletons

`archive`, `restore`, `adopt`, `migrate-case`, and `import` SHALL enforce source/target real-directory containment, empty-target `lstat` checks, and rollback via shared `case-ops.mjs` skeletons. `import` and `migrate-case` SHALL strip foreign `session_id` via `transferCaseIdentity`, and `export` and `pack --out` SHALL write atomically outside the case via `withExternalCaseOutput`, refusing a symlinked leaf or target parent.

#### Scenario: adopt refuses a symlinked workspace or runs parent

- **WHEN** `bsim adopt <case> --workspace <dir>` targets a workspace whose `runs` directory or parent resolves through a symlink
- **THEN** `bsim adopt` refuses before creating or copying anything and leaves the source intact

#### Scenario: pack --out and export refuse a symlinked target parent

- **WHEN** `bsim pack --out <linkDir>/out.md` or `bsim export --out <linkDir>/out.tar` targets a path whose immediate parent directory is a symlink
- **THEN** the command refuses without writing through the symlink

#### Scenario: migrate-case and import transfer identity identically

- **WHEN** `bsim migrate-case` or `bsim import` materializes a case carrying a foreign `session_id`
- **THEN** the resulting `state.json` sets `session_id: null` and records `migrated_from` via `transferCaseIdentity`

#### Scenario: import refuses a symlinked workspace parent

- **WHEN** `bsim import <archive> <link-ws>/runs/<case>` targets a `<workspace>` parent directory that is a symlink
- **THEN** `bsim import` refuses before creating any directories or files inside the symlink target

### Requirement: Case and JSON readers return discriminated ReadResult states without swallowing escapes

`read.mjs` SHALL export `readTextResult`, `parseJsonObject`, and `readJsonObject` returning `{ ok, status }` (`ok | absent | escaped | corrupt | unreadable`), rejecting `null`, arrays, and non-objects. `caseFiles.stat` SHALL return `null` only on `ENOENT`/`ENOTDIR` and propagate `GrammarError`. Product code SHALL NOT use uninspected `catch -> null/false` or direct `JSON.parse(...).prop` dereferences.

#### Scenario: caseFiles.stat propagates G18 symlink escape instead of returning null

- **WHEN** `caseFiles(runDir).stat('deliverables/FINAL.md')` targets a symlink escaping `runDir`
- **THEN** `caseFiles.stat` throws `GrammarError` (`G18`) rather than returning `null`

#### Scenario: readJsonObject classifies missing, escaped, corrupt, null JSON, and valid objects

- **WHEN** `readJsonObject` inspects a missing file, an escaping symlink, malformed JSON, valid JSON `null`/`[]`, and a plain JSON object
- **THEN** it returns `{ ok: false, status }` with `absent`, `escaped`, and `corrupt` respectively before returning `{ ok: true, status: 'ok', value }` only for plain objects

### Requirement: Core boundary modules declare nullable signatures, branded path types, and exhaustive switches

Core boundary modules in `STRICT_FILES` and their imported helpers SHALL annotate nullable parameters and discriminated `ReadResult` returns cleanly under `strictNullChecks`, declare JSDoc `@typedef` branded path types (`CaseRootPath`, `WorkspaceRootPath`, `ContainedPath`), and guard exhaustive discriminated-union branches with `assertNever`.

#### Scenario: assertNever rejects unexpected discriminated variants while core readers narrow ReadResult

- **WHEN** a discriminated switch receives an unexpected status or caller code reads `ReadResult` fields without checking `.ok`
- **THEN** `assertNever` throws an explicit error at runtime and `strictNullChecks` flags unchecked access statically

### Requirement: State mutation commits state.json and derived CURRENT.md atomically

`mutateState` SHALL validate the next state and derive `CURRENT.md` before writing, and SHALL commit `state.json` and `CURRENT.md` transactionally so any failure in `deriveCompass` or `CURRENT.md` write leaves `state.json` and `CURRENT.md` unchanged.

#### Scenario: deriveCompass fails with G18 during mutateState

- **WHEN** `frame/GOAL.md` is an escaping symlink and `mutateState` attempts a state transition
- **THEN** `mutateState` throws `GrammarError` (`G18`) and both `state.json` (including `phase` and `revision`) and `CURRENT.md` remain unchanged

### Requirement: Rerun directory rotation rejects target collisions and rolls back partial moves

`rotateRunIterationDirs` SHALL preflight `history/iter-<old>` for non-directory targets or colliding iteration subdirectories before moving any case directory, and SHALL roll back all moved and copied directories with `GrammarError` (`G20`) if any rename or template copy fails.

#### Scenario: Pre-existing history/iter-0/panel prevents partial rotation

- **WHEN** `history/iter-0/panel` already exists on disk and `bsim rerun` is invoked
- **THEN** `bsim rerun` fails non-zero before moving any directory and leaves `assessment/`, `candidates/`, `pev/`, `panel/`, `history/iter-0/panel`, and `state.json` intact

### Requirement: HITL web egress guard fails closed on non-object research/plan.json

`webEgressDecision` SHALL read `research/plan.json` via `readJsonObject` and return `{ kind: 'deny', reason }` without throwing when the plan is missing, corrupt, escaped, or non-object JSON (`null`, array, scalar).

#### Scenario: research/plan.json containing null JSON denies web_fetch cleanly

- **WHEN** `research/plan.json` contains `null` or `[]` in a v2+ run without restricted sources
- **THEN** `webEgressDecision(runDir, 'web_fetch', { url: 'https://example.com' })` returns `{ kind: 'deny', reason }` without throwing `TypeError`

### Requirement: Calc, research, and archive import readers reject non-object JSON explicitly

`bsim calc`, `research.mjs`, and `importCase` SHALL parse case and archive JSON documents via `readJsonObject` or `parseJsonObject`, surfacing an explicit JSON-object diagnostic instead of an uncaught `TypeError` on `null`, array, or scalar JSON.

#### Scenario: null JSON inputs fail with must be a JSON object diagnostics

- **WHEN** `scenarios/model.json`, `research/results.json`, or an imported archive's `state.json` contains `null`
- **THEN** `bsim calc`, `bsim research record`, and `importCase` fail with diagnostics matching `/must be a JSON object/` rather than `Cannot read properties of null`

### Requirement: Basis digest calculation fails closed on corrupt state or non-object sources ledger

`basisDigest` SHALL treat a missing `state.json` (`ENOENT`) as `basis_digest_version = 1`, MUST fail closed when `state.json` exists but is corrupt, escaping, or unreadable, and `canonicalLedger` MUST reject malformed or non-object `basis/sources.json` (such as `null`) without falling back to raw text.

#### Scenario: Corrupt state.json and null basis/sources.json fail bsim digest

- **WHEN** `bsim digest <runDir>` is invoked on a case with corrupt `{bad json` in `state.json` or `null` in `basis/sources.json`
- **THEN** the command fails with a non-zero exit code and explicit error message instead of emitting a v1 digest
- **AND** valid v1 and v2 cases produce identical digests as before

### Requirement: Session log streaming readers skip non-object JSONL rows without crashing

`forEachSessionEvent` and `firstSessionEvent` SHALL ignore valid-JSON lines that are not plain objects (`null`, booleans, numbers, strings, and arrays), counting them toward `skipped` (`skippedLines`) rather than forwarding them to event visitors.

#### Scenario: Non-object JSONL rows do not crash summary, timeline, or findSessionEvent

- **WHEN** a session JSONL log contains valid object events interspersed with `null`, `123`, `"text"`, and `[]` lines
- **THEN** `summarizeSessionLog`, `sessionTimeline`, and `findSessionEvent` succeed without throwing `TypeError`
- **AND** `summarizeSessionLog` reports each skipped non-object line in `skippedLines`

### Requirement: Formula calculation accepts only finite numbers and non-empty numeric strings

`computeMetric` SHALL reject non-object `values` and any parameter whose value is not a finite number or non-empty finite numeric string, throwing `not numeric` for `null`, empty/whitespace strings, booleans, arrays, and objects instead of coercing them.

#### Scenario: Null, blank, boolean, and array parameters throw not numeric

- **WHEN** `computeMetric` receives `null`, `""`, `"   "`, `true`, `false`, `[]`, or `{}` as a parameter value
- **THEN** it throws an error matching `/not numeric/` rather than computing with coerced `0` or `1`
- **AND** valid numbers including `0` and numeric strings such as `"10"` and `"0"` continue to compute accurately

### Requirement: A rerun commits as one transaction

`bsim rerun` SHALL rotate the iteration directories and commit `state.json` plus the derived compass as one transaction. When the state commit fails after a rotation, the rotation SHALL be undone: the iteration directories SHALL be back in place, `history/iter-<old>` SHALL NOT exist unless it existed before, and neither `iteration` nor `revision` SHALL advance. The same case SHALL be rerunnable once the original cause is fixed.

#### Scenario: A failed state commit

- **WHEN** the state commit fails after the directories were rotated
- **THEN** the command exits non-zero and the iteration directories, `state.json`, and the history directory are as they were before the attempt

#### Scenario: Retrying after the cause is fixed

- **WHEN** the same case is rerun after the original cause is fixed
- **THEN** the rerun succeeds and advances exactly one iteration

### Requirement: init refuses a question that would break RUN.md structure

`bsim init` SHALL validate the rendered `RUN.md` before publishing a case, and SHALL refuse a `--question` whose text changes the document's structure (a fence, an unclosed HTML comment, or a table row). A refusal SHALL name `question`, exit non-zero, and leave no `case-*` directory. A question that renders a legal RUN.md SHALL be accepted unchanged and remain readable after H0 confirmation.

#### Scenario: A structural question

- **WHEN** `--question` is a bare code fence, an unclosed comment marker, or a pipe-only row
- **THEN** `bsim init` exits non-zero naming `question` and no case directory exists

#### Scenario: A legal question

- **WHEN** `--question` is ordinary prose
- **THEN** the run is created and `readQuestion` returns the exact text after H0

### Requirement: A decision id is issued once and never reused

`decisions/DECISIONS.md` SHALL NOT repeat a `DEC-*` id; a repeat is a malformed ledger. The next id SHALL be one greater than the highest id ever issued in the run, not merely the highest row currently present.

#### Scenario: A repeated id

- **WHEN** the ledger carries two `DEC-001` rows
- **THEN** reading the ledger fails naming the repeated id

#### Scenario: The newest row deleted

- **WHEN** the newest row is removed and a new decision is recorded
- **THEN** the new row gets the next number, not the deleted one

### Requirement: A path target is a string without NUL

`assertContainedPath` SHALL refuse a target that is not a string or that contains a NUL byte, naming `G17`, before any fs call.

#### Scenario: A numeric target

- **WHEN** a caller passes `42` as a target
- **THEN** containment fails with `G17` rather than coercing the number

### Requirement: A case archive excludes DSH session logs

`bsim export` SHALL NOT include a file whose name is a DSH session log (`session.v<N>.jsonl` or its `.zstd` form), wherever it sits in the case tree, and the manifest's `excluded` list SHALL describe the bytes.

#### Scenario: A log inside the case

- **WHEN** `session.v19.jsonl` sits at the case root
- **THEN** the exported archive omits it

### Requirement: A CLI command refuses a malformed flag or a wrong-kind artifact by name

`bsim index` SHALL refuse an `INDEX.md` that is not a regular file, naming the path and the kind, and `bsim trace` SHALL refuse a `--tail` that is not a small positive integer (the renderer treats it as a count), naming the flag.

#### Scenario: INDEX.md is a directory

- **WHEN** `runs/INDEX.md` is a directory
- **THEN** `bsim index` exits non-zero with `INDEX.md is a directory, not a file`

#### Scenario: A non-numeric tail

- **WHEN** `bsim trace --tail abc`
- **THEN** the command exits 2 naming `--tail`

### Requirement: A command names a missing or unreadable artifact

`bsim digest`, `bsim calc`, and `bsim status` SHALL name the artifact (case-relative) when it is missing or not a regular file, and SHALL exit non-zero without printing a kernel errno.

#### Scenario: digest before the basis phase

- **WHEN** `bsim digest` runs before `basis/BASIS.md` exists
- **THEN** it names `basis/BASIS.md` as missing and exits non-zero

#### Scenario: status with a directory ledger

- **WHEN** `decisions/DECISIONS.md` is a directory
- **THEN** `bsim status` names it and exits 2

### Requirement: A machine fact precedes the user note in a decision row

When `appendDecision` records both a user note and machine facts (the `basis_digest`, `candidate_drafting`), the facts SHALL appear before the note, so a reader that takes the first `key=value` match reads the fact.

#### Scenario: A note that repeats the digest

- **WHEN** a `basis_authorize` row is recorded with a digest and a note carrying another `basis_digest=`
- **THEN** the authorize gate judges the recorded digest, not the note

### Requirement: An accepted question reads back verbatim

`bsim init` SHALL refuse a question whose shape the Markdown grammar would reinterpret (leading ATX heading, comment, fence, or four-space indent), and SHALL accept a question only when `## Decision question` reads it back verbatim after H0.

#### Scenario: A heading-looking question

- **WHEN** `--question '# Foo bar'`
- **THEN** init refuses and leaves no case directory

#### Scenario: A benign question

- **WHEN** the question contains CJK, `>`, inline code, or a `#hashtag`
- **THEN** init accepts and the confirmed case reads it back verbatim

### Requirement: Multi-role trajectory diagnosis analyzes a run's session tree read-only from its bucket or a DSH export ZIP

`packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` SHALL resolve a run's Lead and child sessions strictly within the Lead's workspace bucket (never scanning unrelated `$DSH_HOME/sessions/` buckets) or from a DSH `/export` ZIP archive, reporting a per-role ledger, BizSim diagnostic smells, raw-log vs frozen-summary vs Cockpit projection consistency, and time-windowed host logs read-only.

#### Scenario: Run diagnosis isolates its workspace bucket, detects smells and projection drift, and correlates host logs

- **WHEN** `diagnoseRun(runDir)` runs with an isolated `$DSH_HOME` containing the Lead + child sessions, an unrelated unreadable bucket, `logs/checks.md`, `logs/session-summary.json`, and `logs/bizsim-host.jsonl`
- **THEN** it never reads the unrelated bucket, reports per-role totals, flags protected writes, `bash sleep`, `node_modules/` fishing, tool-contract mismatch, gate thrashing, and frozen-summary/projection mismatches, and slices host logs by time window

#### Scenario: Export ZIP diagnosis reads DSH /export archives without DSH_HOME

- **WHEN** `diagnoseExportZip(zipPath)` reads a ZIP containing `session.v4.jsonl` and `subagents/<id>/session.v4.jsonl`
- **THEN** it reconstructs the Lead and child tree, computes per-role totals and smells, and returns a clean report with `hostEvents: []` when no host log is supplied

### Requirement: A writer's lock wait is a deployable budget

The run-bundle writer lock SHALL wait for a healthy peer for a budget of
`BSIM_LOCK_WAIT_MS` milliseconds when that variable carries a value, and for 2000
milliseconds when it is unset or empty. A lock whose owner is gone SHALL still be
reclaimed immediately, without spending the budget.

#### Scenario: A budget wider than the hold still leaves exactly one owner

- **WHEN** one process holds a run's writer lock for 2500 ms and two `bsim session`
  writers start with `BSIM_LOCK_WAIT_MS=8000`
- **THEN** exactly one writer succeeds and takes the session, the other fails from
  the locked mutation (`already linked to …`), and the run records one revision

#### Scenario: The default stays fail-fast

- **WHEN** `BSIM_LOCK_WAIT_MS` is unset and a peer holds the lock past the 2000 ms
  default
- **THEN** the waiter fails closed with `run is locked by another bsim process`,
  and a lock whose owner has exited is reclaimed instead of waited on

### Requirement: A malformed wait budget is refused before the writer waits

After trimming surrounding whitespace, `BSIM_LOCK_WAIT_MS` SHALL be a positive
decimal integer of at most seven digits; any other value SHALL be refused with the
variable named, before the writer enters the wait loop, and SHALL write no state.

#### Scenario: A malformed budget is refused before waiting

- **WHEN** `BSIM_LOCK_WAIT_MS=soon` (or `0`, `-5`, `1.5`, `1e3`, `10000000`) and any
  writer starts
- **THEN** the command exits non-zero, names `BSIM_LOCK_WAIT_MS` on stderr, and
  writes no state
