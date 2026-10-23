# run-protocol Specification

## Purpose

Define the phase protocol, the single state writer, and the BP/Basis freeze.

## Requirements

### Requirement: Phases advance only through bsim

A run SHALL advance only along the declared phase graph, and only through
`bsim advance`. Illegal transitions SHALL fail without changing state.

#### Scenario: Skip a phase

- **WHEN** a run at `intake` requests `simulated`
- **THEN** the command fails and `state.json` is unchanged

### Requirement: state.json has exactly one writer

`runs/<slug>/state.json` SHALL be written only by `bsim`. Agents SHALL NOT edit
it directly, and `CURRENT.md` SHALL be derived from it.

#### Scenario: Agent edits state

- **WHEN** an agent changes `state.json` without `bsim`
- **THEN** the next `bsim check` or `bsim advance` reports a mismatch and does not proceed

### Requirement: BP and Basis are frozen

The BP digest SHALL be frozen at `framed`. The Basis digest SHALL be frozen
before `simulated`. Later material changes require a new run or a governed rerun.

#### Scenario: BP copy changes

- **WHEN** `input/BP.md` no longer matches `bp_sha256`
- **THEN** the structure gate fails

### Requirement: PEV gate requires a passing verdict

`bsim check --gate pev` SHALL fail unless every lane it inspects has an
iteration whose `VALIDATE.md` records `validation_verdict: pass`. The newest
iteration SHALL be selected by its numeric suffix, not by lexicographic order. A
`decision_review` run at `candidates` SHALL also have a candidate PEV-C lane;
PEV-A alone SHALL NOT satisfy the gate. A failure SHALL name the lane and the
iteration it judged.

#### Scenario: Failed PEV validation

- **WHEN** the newest iteration of a PEV lane records `validation_verdict: fail`
- **THEN** `bsim check --gate pev` fails and `bsim advance` does not proceed

#### Scenario: A later failing iteration

- **WHEN** `iter-2` records `pass` and `iter-10` records `fail`
- **THEN** the gate fails on `iter-10`

#### Scenario: Candidate lane missing

- **WHEN** a `decision_review` at `candidates` has a PEV-A lane but no candidate
  PEV-C iteration
- **THEN** the PEV gate fails naming the missing candidate lane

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

### Requirement: Publishing requires a present record

`bsim publish` SHALL set `accepted_working_view` only when
`deliverables/FINAL.md` exists and the linked DSH session log contains a
`deliverables/presented` event whose `files[].path` resolves to that file. A
missing session link, unset `DSH_HOME`, missing log, or absent present record
SHALL fail without changing status.

#### Scenario: Present recorded for FINAL

- **WHEN** a closed run has FINAL and its session log contains a
  `deliverables/presented` event naming that file
- **THEN** `bsim publish` sets `accepted_working_view` and appends a PASS row

#### Scenario: No present record

- **WHEN** the closed run’s log has no present event for FINAL
- **THEN** publish fails naming the missing record, status is unchanged, and a
  FAIL row is appended

#### Scenario: Present names another file

- **WHEN** the only present event names a different path
- **THEN** publish fails; type alone does not satisfy the contract

#### Scenario: Unset DSH_HOME

- **WHEN** `DSH_HOME` is unset at publish time
- **THEN** publish fails with an actionable message and status is unchanged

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

### Requirement: H2 disposition is recorded at the review route

`bsim decide --type candidate_disposition` SHALL be accepted only when the run
is at `reviewed` or `validated`, and the decision row SHALL record that phase in
its `node` column. At any other phase it SHALL fail without appending a row. A
`closed` run SHALL reject every new decision and keep its published status. The
final and structure gates SHALL accept only a `candidate_disposition` row whose
recorded node is `reviewed` or `validated`.

#### Scenario: Disposition at intake

- **WHEN** a run at `intake` requests
  `bsim decide --type candidate_disposition`
- **THEN** the command exits non-zero, appends no row, and a FINAL that would
  otherwise pass still fails the final gate

#### Scenario: Disposition at the review route

- **WHEN** a run at `reviewed` or `validated` records a
  `candidate_disposition`
- **THEN** the row's node is that phase and the final gate accepts it

#### Scenario: Decision after publish

- **WHEN** a `closed`, published run requests any `bsim decide`
- **THEN** the command fails and `status` stays `accepted_working_view`

### Requirement: The trace gate requires a completed turn with provable provenance

`bsim check --gate trace` SHALL require the linked session log to carry an
`agentPreset: lead` header whose `session.cwd` resolves to the run directory,
the BizSim Lead persona, the Lead tool face, an assistant message, and a last
turn that ended with `turn/end`. A missing `cwd`, a different run's `cwd`, a
failed or aborted last turn, or an unreadable log SHALL fail the gate.

#### Scenario: Failed last turn

- **WHEN** the log's last terminal event is `turn/failed` or `turn/aborted`
- **THEN** the trace gate fails and names the outcome

#### Scenario: Missing or foreign cwd

- **WHEN** the session header has no `cwd`, or its `cwd` is another run
- **THEN** the trace gate fails and does not accept the session as provenance

#### Scenario: Unreadable log

- **WHEN** the linked log cannot be read
- **THEN** the gate fails with the read error instead of passing

### Requirement: A run carries a write-once identity record

`bsim init` SHALL write `RUN_RECORD.md` once with `run_id`, `run_schema_version`, `created_with`, `created_at`, `run_type`, and `bp_sha256`. `bsim` SHALL NOT rewrite it. The structure gate SHALL fail when the record disagrees with `state.json`. A run without `run_schema_version` SHALL be legacy and SHALL NOT be required to have a record.

#### Scenario: A new run has a matching record

- **WHEN** `bsim init` creates a run
- **THEN** `RUN_RECORD.md` has the six identity fields and the structure gate passes

#### Scenario: The record disagrees with state

- **WHEN** `RUN_RECORD.md` names a different `run_id` or `bp_sha256`
- **THEN** the structure gate fails and names the field

#### Scenario: A legacy run has no record

- **WHEN** `state.json` has no `run_schema_version` and `RUN_RECORD.md` is absent
- **THEN** the structure gate does not require the record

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

### Requirement: Legacy runs keep their contract

A run without `run_schema_version` SHALL be evaluated only by gates whose `min_schema` is not above its version. A skipped gate SHALL be reported as `legacy: skipped <gate> (requires vN)` and SHALL NOT count as PASS. `bsim advance` SHALL use the applicable gate set. No migration SHALL rewrite an existing run.

#### Scenario: A newer gate on a legacy run

- **WHEN** `bsim check --gate record` runs on a run without `run_schema_version`
- **THEN** it prints `LEGACY`, not `PASS`, and the structure gate still runs its old checks

#### Scenario: The advance set is filtered

- **WHEN** a legacy run requests an advance whose target includes a newer gate
- **THEN** the newer gate is not evaluated and the old gates decide the transition

#### Scenario: A new run is not legacy

- **WHEN** a run has `run_schema_version: 1`
- **THEN** the record gate is evaluated normally

### Requirement: H0 writes a confirmed frame

A v3+ run SHALL write `frame/GOAL.md` with objective, intended outcome, success measures (`SM-*`), fixed constraints (`FC-*`), decision preferences (`DP-*`), decision owner, non-goals, and risk posture. `advance --to framed` SHALL require a `frame_run` row at `intake` whose latest option is `confirm` and a frame with no placeholder value.

#### Scenario: A confirmed frame

- **WHEN** the frame is filled and `frame_run confirm` is recorded at intake
- **THEN** `bsim advance --to framed` passes the `frame` gate

#### Scenario: No frame decision

- **WHEN** the frame is filled but no `frame_run` row exists
- **THEN** `advance --to framed` fails naming the missing decision and state is unchanged

#### Scenario: A placeholder frame

- **WHEN** a required frame field is empty or still a `<...>` placeholder
- **THEN** the `frame` gate fails naming the section or row

### Requirement: The Basis is authorized before simulation

A v3+ run SHALL record `basis_authorize` at `basis` with option `approve` and a note `basis_digest=<64-hex>` equal to the current `basisDigest`. `advance --to simulated` SHALL refuse a missing row, a non-approve option, or a stale digest.

#### Scenario: A matching authorization

- **WHEN** `basis_authorize approve` carries the current digest
- **THEN** `advance --to simulated` passes the `authorize` gate

#### Scenario: A stale digest

- **WHEN** the Basis or source ledger changes after the authorization
- **THEN** `advance --to simulated` fails naming the expected and actual digest

#### Scenario: No authorization

- **WHEN** the run is at `basis` with no `basis_authorize` row
- **THEN** `advance --to simulated` fails and state is unchanged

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

For a v4+ run, the PEV gate SHALL inspect `pev/a` and only `candidates/<state.active_candidate>/pev/c`. A non-active candidate lane SHALL be reported as superseded and SHALL NOT block or satisfy the run. At `candidates` with no active candidate the gate SHALL fail.

#### Scenario: An unselected failing lane

- **WHEN** a non-active candidate lane records `fail` and the active lane records `pass`
- **THEN** the PEV gate passes and reports the non-active lane as superseded

#### Scenario: No active candidate

- **WHEN** a `decision_review` is at `candidates` with no `active_candidate`
- **THEN** the PEV gate fails naming the missing selection

### Requirement: PEV binds the digest it verified

For a v4+ run, PEV-A `PLAN.md`/`VALIDATE.md` SHALL name the current `source_iteration` and `source_basis_digest`; PEV-C SHALL name the current `source_iteration` and the `plan_digest` of the active candidate PLAN. A mismatch SHALL fail the PEV gate.

#### Scenario: A stale PEV-A digest

- **WHEN** the newest PEV-A VALIDATE names an old Basis digest
- **THEN** the PEV gate fails

#### Scenario: A changed candidate plan

- **WHEN** the active PLAN changes after its PEV-C verdict
- **THEN** the `plan_digest` mismatch fails the PEV gate

### Requirement: Candidate decisions are finite and name a real candidate

`candidate_selection` SHALL accept only `select`, `build_alternatives`, `revise` at `reviewed`; `candidate_disposition` SHALL accept only `adopt`, `revise`, `alternative`, `reject` at `reviewed`/`validated`. A named candidate SHALL be a `candidates/<id>/` directory; `select` needs one. A `decision_review` disposition SHALL use `active_candidate`; a non-candidate run SHALL record `none`. An unknown option, missing directory, or invalid candidate SHALL fail without a row.

#### Scenario: An unknown option

- **WHEN** `candidate_selection --option maybe` runs
- **THEN** it fails and appends no row

#### Scenario: A missing candidate

- **WHEN** `candidate_selection select --candidate C9` runs and `candidates/C9/` does not exist
- **THEN** it fails and appends no row

#### Scenario: A non-active disposition

- **WHEN** the active candidate is C1 and a decision_review disposition names C2
- **THEN** it fails and appends no row

#### Scenario: A quick review disposition

- **WHEN** a quick_review records `candidate_disposition adopt` with no candidate
- **THEN** the row records `none` and the final gate accepts it

### Requirement: The validated phase requires the candidate plan gate

For a v7+ decision_review, the `validated` phase SHALL require `plan` in addition to `structure` and `pev`. A `quick_review`/`stress_test` SHALL report `plan` as not-applicable. PEV-C `VALIDATE.md` SHALL name `PLAN.md` in its source set; a legacy run SHALL keep the old set.

#### Scenario: A candidate without a plan

- **WHEN** a decision_review at `candidates` requests `validated` with a passing PEV-C lane but a plan that fails the `plan` gate
- **THEN** the advance fails naming `plan` and state is unchanged

#### Scenario: A validator source set

- **WHEN** PEV-C `VALIDATE.md` omits `PLAN.md`
- **THEN** the PEV gate fails

#### Scenario: A non-candidate run

- **WHEN** `bsim check --gate plan` runs on a quick_review
- **THEN** it reports not-applicable, not FAIL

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

### Requirement: A rerun is a material iteration

For a v4+ run at `simulated|reviewed|validated`, `bsim rerun` SHALL move `assessment/`, `candidates/`, `pev/`, `panel/`, `work/`, `scenarios/`, and `deliverables/` to `history/iter-<old>/`, restore the templates, increment `iteration`, return to `basis`, and clear `basis_digest`, `active_candidate`, and `active_decision`. It SHALL keep `input/`, `basis/`, and the record, and SHALL NOT write a second state store.

#### Scenario: A rerun after simulation

- **WHEN** a v4+ run at `simulated` reruns
- **THEN** the phase is `basis`, the iteration is incremented, and the old evidence is under `history/iter-<old>/`

#### Scenario: A legacy run reruns

- **WHEN** a run without `run_schema_version` requests a rerun
- **THEN** it fails and points to a new run

### Requirement: Feedback carries a finite route

`FEEDBACK.md` rows SHALL carry a `route` in `polish|rerun|new_run|new_project|human_decision`. An unknown route SHALL fail without a row. A block request SHALL use `human_decision`.

#### Scenario: An unknown route

- **WHEN** `bsim feedback --route banana` runs
- **THEN** it fails and appends no row

#### Scenario: A rerun route

- **WHEN** a feedback row names `rerun`
- **THEN** the route is recorded for the human/Lead to act on

### Requirement: Research is one approved, frozen batch

A v2+ run SHALL execute public research only from `research/plan.json` with `status: approved`, exact URLs, and a `research_approve approve` row at `intake` or `framed`. The host guard SHALL deny `web_fetch` for an unapproved URL, any `web_search`, a restricted/secret run, or a phase at/after `reviewed`; a missing/malformed plan SHALL fail closed. A legacy run SHALL delegate.

#### Scenario: An unapproved URL

- **WHEN** the Lead calls `web_fetch` on a URL absent from the approved plan
- **THEN** the host guard denies it

#### Scenario: A post-H1 fetch

- **WHEN** the run is at `reviewed` and `web_fetch` runs
- **THEN** the guard denies the frozen batch

#### Scenario: No plan

- **WHEN** a v2+ run has no `research/plan.json`
- **THEN** `web_fetch` is denied, not silently allowed

### Requirement: Research results are recorded with provenance

`bsim research record` SHALL add a result with URL, `retrieved_at`, 64-hex SHA-256, license/freshness/quality, and a `SRC-*` source with `kind:url`, `readiness:reference_only`. A missing field or an unapproved URL SHALL fail. `bsim research accept` SHALL set `evidence_ready` only with a `DEC-*` reviewer.

#### Scenario: A result without a hash

- **WHEN** `bsim research record` omits `--sha256`
- **THEN** it fails and writes no result

#### Scenario: Accept without a reviewer

- **WHEN** `bsim research accept` omits the reviewer
- **THEN** it fails and the source stays reference-only

### Requirement: The case compass is derived

`CURRENT.md` SHALL be written only by `bsim` and SHALL carry the case question, phase, plain-language status, next action, one entry skill or none, and the FINAL path. Rewriting it from the same state and files SHALL be byte-identical. Machine-only fields (`revision`, `basis_digest`, `session_id`, `updated_at`) SHALL remain in `state.json`, not the compass.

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

`bsim init` SHALL seed `RUN.md` with a pending decision question. H0 SHALL replace it with the exact decision question. `CURRENT.md` and `bsim list` SHALL read `RUN.md` `## Decision question` and SHALL show `(H0 pending)` only while the field is empty or a placeholder.

#### Scenario: Before H0

- **WHEN** a fresh case is listed
- **THEN** its question is `(H0 pending)`

#### Scenario: After H0

- **WHEN** H0 writes the exact question to `RUN.md`
- **THEN** `CURRENT.md` and `bsim list` show that question

### Requirement: The case entry is bounded

The case `AGENTS.md` SHALL be a router of at most 60 lines and 500 words and SHALL point to `CURRENT.md` and `reference/`. The case `README.md` SHALL map every top-level path with role, read depth, authority, and created-at phase. The entry SHALL NOT require `NODES.md`, `state.json`, or a tree scan to state question, phase, next action, entry skill, and gate.

#### Scenario: The router budget

- **WHEN** the workspace gate reads `AGENTS.md`
- **THEN** it is at most 60 lines and 500 words and contains the invariant markers

#### Scenario: The case map

- **WHEN** a top-level path is added without a `README.md` row
- **THEN** the doc-contract test fails

### Requirement: The reference move keeps the v7 gate

The reference move SHALL keep the v7 structure gate. A v7 run's root `NODES.md`, `method-library.md`, and `question-patterns.md` SHALL remain present; a new run SHALL get the root shims and the `reference/` files; no v7 run SHALL be rewritten or migrated.

#### Scenario: A v7 case

- **WHEN** a v7 case is checked with the structure gate
- **THEN** the gate still passes against its existing root files

#### Scenario: A new case

- **WHEN** `bsim init` creates a new case
- **THEN** it has the root shims and `reference/PHASES.md`
- **AND** the v7 structure gate still passes

### Requirement: The workspace view uses case language

`bsim list`'s human table and `INDEX.md` SHALL label each case directory as `case` and SHALL show its question, phase, status, and last activity. `bsim list --json` SHALL keep `run_id` as the technical identifier. Neither view SHALL select or imply a latest case.

#### Scenario: Two cases

- **WHEN** a workspace holds two cases
- **THEN** the human table and `INDEX.md` show both, with neither marked latest
- **AND** the JSON rows still carry `run_id`

#### Scenario: A renamed directory

- **WHEN** a case directory is renamed
- **THEN** the human row shows the directory as `case` and the recorded `run_id` as a note, and no state is rewritten

### Requirement: The workspace index is manual and derived

`bsim index` SHALL write only `INDEX.md` and SHALL NOT write a case's `state.json`. An `init` or `advance` SHALL NOT refresh a root index. A directory without `state.json`, a dot-directory, or a `_*` directory SHALL NOT be a case.

#### Scenario: Indexing a workspace

- **WHEN** `bsim index <workspace>` runs
- **THEN** it writes one derived `INDEX.md` and leaves every case state unchanged

#### Scenario: A non-case directory

- **WHEN** the workspace contains a directory without `state.json`
- **THEN** `bsim list` skips it and the root has no state file

### Requirement: A v8 case starts without later-phase artifacts

`bsim init` for a v8 case SHALL create the L0 files, the intake `frame/GOAL.md`,
the run-wide ledgers, and the scaffolds. It SHALL NOT create a later-phase real artifact: `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json`, `scenarios/SCENARIOS.md`, `scenarios/model.json`, `assessment/ASSESSMENT.md`, `assessment/DECISIONS.md`, `panel/RUBRIC.md`, `panel/brief.md`, or a blank `research/` file. The agent SHALL write each real artifact from its phase skill.

#### Scenario: A fresh v8 case

- **WHEN** `bsim init` creates a v8 case
- **THEN** the later-phase real artifacts are absent
- **AND** the L0 files, scaffolds, and run-wide ledgers are present

#### Scenario: A v7 case

- **WHEN** a v7 case is initialized or checked
- **THEN** its old 19-file structure gate and frame behavior are unchanged

### Requirement: The v8 structure gate follows the current phase

The v8 `structure` gate SHALL require the real outputs at or before the case's current phase, with run-type exceptions, and SHALL keep its state/record/freeze/FINAL checks. A missing current-phase artifact SHALL fail. A blank artifact at a required path SHALL still fail its own content gate. A v7 case SHALL keep the old 19-file list.

#### Scenario: A fresh v8 intake

- **WHEN** the structure gate runs at v8 `intake`
- **THEN** it passes without a Basis, scenario, assessment, or panel artifact

#### Scenario: A simulated long run

- **WHEN** a `stress_test` or `decision_review` reaches the `simulated` phase
- **THEN** structure requires the scenario, assessment, panel, and PEV-A set
- **AND** a missing one names it

#### Scenario: A quick review

- **WHEN** a `quick_review` reaches `reviewed`
- **THEN** structure does not require panel/PEV/candidates
- **AND** the assessment/scenario gates still apply

#### Scenario: A blank artifact

- **WHEN** a required Basis file exists but is blank
- **THEN** structure may see the path but the `basis` content gate fails

### Requirement: The v8 frame carries the H0 question

The v8 `frame` gate SHALL fail when `RUN.md` `## Decision question` is missing or still the init placeholder. A v7 case SHALL keep its old frame behavior.

#### Scenario: A pending v8 question

- **WHEN** a v8 case reaches `framed` with `(H0 pending)`
- **THEN** the frame gate fails and names the question

#### Scenario: A written v8 question

- **WHEN** H0 writes the exact question and records `frame_run confirm`
- **THEN** the frame gate passes

### Requirement: A v9 case requires the decision brief

A v9 case SHALL require `assessment/DECISION.json` at the same phase set as ASSESSMENT (`simulated` and later), and the v9 final gate SHALL require `## Decision brief`. New runs SHALL use `run_schema_version: 9`; v7 SHALL keep the 19-file structure gate; v8 SHALL keep its current structure set and twelve-section FINAL.

#### Scenario: A v9 simulated case

- **WHEN** a v9 `decision_review` reaches `simulated` and `assessment/DECISION.json` is absent
- **THEN** the structure gate fails and names the brief

#### Scenario: A v9 reviewed advance

- **WHEN** a v9 run advances to `reviewed` without the brief
- **THEN** the advance fails on `structure` and no phase change is recorded

#### Scenario: A v8 case

- **WHEN** a v8 run has its current structure set and FINAL, with no `DECISION.json`
- **THEN** the v8 gates pass unchanged

### Requirement: bsim calc reads only numeric basis values

`bsim calc` SHALL skip non-numeric `basis.json` values (rules, statements, gaps) and SHALL fail only when a derived metric's named input is missing or non-numeric. It SHALL NOT require every `B-*` value to be a number.

#### Scenario: A rule row

- **WHEN** the Basis has a non-numeric rule or statement row
- **THEN** the command still computes the derived metrics from the numeric rows

#### Scenario: A missing derived input

- **WHEN** a derived metric's named input is missing or non-numeric
- **THEN** the command fails with a named input error, not a silent zero
