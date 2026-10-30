# cockpit Specification

## Purpose

Define the read-only cockpit: one host run projection, four right-sidebar tabs
(`BizSim Cockpit`, `Cases`, `Process`, and `新建推演`), and one Decision view,
with no browser filesystem scan and no write path.

## Requirements

### Requirement: The cockpit reads one host projection

A read-only cockpit SHALL obtain one host projection, not a browser scan. It SHALL return run identity, derived readiness, the parsed brief, missing fields, process evidence, the ask, provenance, audit counts, FINAL path/existence, and a legacy flag; read only known files; write nothing; and return a degraded projection with an error list for a half-written JSON. `legacy` SHALL mean `run_schema_version < 9`; a v9 run without a brief is `not_ready`, never legacy.

#### Scenario: A valid run

- **WHEN** the projection reads a reviewed v9 run with a rendered brief
- **THEN** it returns the run, readiness, the parsed brief, the ask, and the FINAL path/existence

#### Scenario: A non-run path

- **WHEN** the host route receives a directory without `state.json`/`RUN_RECORD.md`
- **THEN** it returns 404 and no projection

#### Scenario: A read leaves the bundle unchanged

- **WHEN** the projection runs twice
- **THEN** the run files are byte-identical

#### Scenario: A v8 run

- **WHEN** the projection reads a `run_schema_version: 8` run with no `DECISION.json`
- **THEN** `legacy` is true, `brief` is null, and the surface shows no readiness word

#### Scenario: A v9 run before the brief

- **WHEN** the projection reads a v9 run with no `assessment/DECISION.json`
- **THEN** `readiness.state` is `not_ready` and `missing[]` names `brief`, never `legacy`

#### Scenario: A half-written brief

- **WHEN** `assessment/DECISION.json` is truncated
- **THEN** the projection returns a degraded shape with `brief: null` and `errors[]`, not a 500

### Requirement: The client tab is read-only and session-local

The client SHALL register each BizSim sidebar tab (`BizSim Cockpit`, `Cases`, `Process`, `新建推演`) with its own type, body, and title; each body SHALL fetch only the projection or case route for the session cwd and SHALL link to FINAL where applicable. No tab SHALL scan a runs root, write a run file, add a second HITL answer path, or fork the Web shell.

#### Scenario: A tab type

- **WHEN** the client bundle applies with the slot and sidebar services
- **THEN** it registers each cockpit tab type, body, and title

#### Scenario: A session cwd

- **WHEN** a body renders for a session
- **THEN** it fetches `/bizsim/projection` for that cwd only

#### Scenario: A write attempt

- **WHEN** a cockpit tab is open
- **THEN** no control writes a run file

### Requirement: The cockpit tab is discoverable and names the next HITL

The client SHALL register a `BizSim Cockpit` guide entry on the right-sidebar Start page, and picking it SHALL open the existing cockpit tab. Each BizSim tab chip SHALL show the 16px product mark plus the localized label from the `bizsim` dictionary (`BizSim`, `案件`/`Cases`, `过程`/`Process`, `新建推演`/`New`), never a literal. At `reviewed`, the projection SHALL report `review_route` until that decision is recorded, then `candidate_disposition`.

#### Scenario: The Start page

- **WHEN** the client bundle applies and the Start page renders
- **THEN** it lists a BizSim Cockpit capsule

#### Scenario: Picking the capsule

- **WHEN** a user picks BizSim Cockpit
- **THEN** the read-only cockpit tab opens

#### Scenario: The chip

- **WHEN** the active locale is `zh` and the Cases tab is open
- **THEN** its chip shows the 16px mark and `案件`, not an English literal

#### Scenario: The process chip

- **WHEN** the active locale is `zh` and the Process tab is open
- **THEN** its chip shows the 16px mark and `过程`, not an English literal

#### Scenario: Reviewed HITL

- **WHEN** a reviewed run has no `review_route`
- **THEN** the projection's pending HITL is `review_route`

### Requirement: The client registers one Decision view

The client SHALL register one `conversation.view` entry with a locale label and render the full case from one store. Both surfaces SHALL render the same call, crux, and ask; one refresh SHALL update both; no second fetch. The sidebar ask SHALL list each option's label and consequence, tag recommended and recorded ones, state when none is recommended, and fold beyond three. Neither SHALL write a run file, answer HITL, or scan `runs/`; the sidebar SHALL NOT render a view-selection control.

#### Scenario: A view registers

- **WHEN** the client bundle applies with the slots, conversation, and locale services
- **THEN** it registers `conversation.view` with id `bizsim-decision` and a locale-bound label

#### Scenario: One store, two renderers

- **WHEN** the projection changes
- **THEN** the sidebar and the view show the same call, crux, and ask from one store, with one fetch

#### Scenario: Ask options

- **WHEN** the ask carries three options with a recommended and a recorded one
- **THEN** the Brief lists label and consequence for each, tags the recommended and recorded ones, and offers no answer control

#### Scenario: No recommendation

- **WHEN** the ask's `recommended` is empty
- **THEN** the Brief says no option is recommended instead of `无`

#### Scenario: Folded options

- **WHEN** the ask carries more than three options
- **THEN** the Brief shows three and a control to reveal the rest

#### Scenario: Open full case

- **WHEN** the sidebar renders the compact Brief
- **THEN** it shows no view-selection control; the user selects the `Decision` tab

#### Scenario: No answer control

- **WHEN** either surface renders
- **THEN** it offers no HITL answer control and writes no run file

### Requirement: The client identifies the pack in the sidebar

The client SHALL register root-scoped `sidebar.brand.mark` and `sidebar.brand.name` occupants so the expanded sidebar and the collapsed rail identify BizSim whenever the pack is active. The mark SHALL render at the owner-provided size with `currentColor`; the name SHALL be the locale-stable product word `BizSim`. The client SHALL NOT change the host document title or edit the shell.

#### Scenario: The brand registers

- **WHEN** the client bundle applies with the slots service
- **THEN** it registers `sidebar.brand.mark` and `sidebar.brand.name` at root scope

#### Scenario: The collapsed rail

- **WHEN** the sidebar renders its 24px rail mark
- **THEN** the BizSim mark uses the owner-provided size and `currentColor`, with no hardcoded hex

#### Scenario: The host title

- **WHEN** the pack is active
- **THEN** `document.title` remains host-owned and the pack changes only the sidebar brand slots

### Requirement: Chinese copy keeps identifiers in English

When the active locale is Chinese, cockpit copy SHALL translate prose, actions, states, and help, and SHALL keep `BizSim`, `DSH`, `FINAL`, `DECISION.json`, `D-*`, `B-*`, `SRC-*`, `DEC-*`, `PEV`, `run`, and `schema` in English. The product name SHALL NOT be translated. Timestamps SHALL render as locale-aware relative copy with the full value on the `title`. The `zh` and `en` dictionaries SHALL carry the same key set.

#### Scenario: A Chinese brief

- **WHEN** the active locale is `zh`
- **THEN** the hero prose is Chinese and `FINAL`, `D-ID`, and `DEC` remain English

#### Scenario: Relative time

- **WHEN** the locale is `zh` and the brief carries an ISO timestamp
- **THEN** the visible copy is relative Chinese and the raw ISO is on the element title

#### Scenario: Dictionary parity

- **WHEN** the `bizsim` dictionaries register
- **THEN** `zh` and `en` have identical key sets and both keep the English identifiers

### Requirement: The cockpit has a cases home

The client SHALL provide a BizSim Cases page that lists run workspaces from the public `workspaces` snapshot and a bounded host projection, and SHALL open a selected case through `sessions.create` plus `uiWorkspace.openSession`. The page SHALL NOT scan `runs/`; the host projection SHALL read only the posted workspace paths, return case metadata, and write nothing.

#### Scenario: Cases list

- **WHEN** the Cases page opens with at least one run workspace
- **THEN** it shows the case question, phase, updated time, and readiness from the host projection

#### Scenario: Open a case

- **WHEN** the user selects a case
- **THEN** a session is created or reused in that workspace and opened through `uiWorkspace.openSession`

#### Scenario: No root scan

- **WHEN** the Cases page fetches metadata
- **THEN** the client posts only the workspace paths it has; the host reads those paths and performs no recursive `runs/` walk

### Requirement: The client offers one new-simulation entry

The client SHALL offer one `新建推演` action from Start and Cases. Its preflight SHALL present Decision Review as the primary task, readable inputs up to 1 MiB, local storage/deletion information, and sensitivity boundaries: `secret` rejected pre-creation, `restricted` disclosed as local-only with web disabled, mixed requests narrowed. The entry SHALL carry the question and `decision_review` type into one Host request and keep other run types behind an advanced control.

#### Scenario: A manager starts a new question

- **WHEN** the manager submits the form with a question, BP text, and `decision_review`
- **THEN** the host creates the case and the client opens a Lead session whose workspace is that case

#### Scenario: The host refuses

- **WHEN** the host returns an error for a missing root, slug conflict, or oversized BP
- **THEN** the form shows the host error and no session is opened

#### Scenario: Supported Decision Review input

- **WHEN** the user submits one business question and a readable supported BP
- **THEN** the preflight shows the Decision Review boundary and sends the question and `decision_review` to the existing Host route

#### Scenario: Secret declared before submission

- **WHEN** the user declares the input sensitivity as `secret`
- **THEN** the Client blocks submission and the Host case-create route is not called

#### Scenario: Restricted declared before submission

- **WHEN** the user declares `restricted` sensitivity and confirms local processing
- **THEN** the preflight states that web access is disabled and allows the same case-create route

#### Scenario: Mixed request

- **WHEN** the request includes a supported Decision Review plus unsupported forecast or professional advice
- **THEN** the Client asks the user to confirm narrowing and submits nothing until confirmation

#### Scenario: An unreadable or oversized file

- **WHEN** the selected file is unreadable or exceeds the supported size bound
- **THEN** the Client explains the limit and provides the approved text-extraction/paste recovery without creating a case

### Requirement: A newly created case opens its own empty state

The Client SHALL create/open the Lead session on the new case workspace and SHALL expose whether the case is not-ready, linked, or awaiting link recovery. On a session event the Host SHALL verify a readable log whose cwd matches the case, then link it through the existing `bsim session <case> --id <session>` contract; an absent or mismatched cwd SHALL stay unlinked with a retry action on the same case/session, and SHALL NOT duplicate the case or claim a trace.

#### Scenario: A new case

- **WHEN** a session is opened on a freshly created case
- **THEN** the Brief shows `not_ready` and no previous case call or data

#### Scenario: An existing case

- **WHEN** the manager opens an existing case
- **THEN** the Brief shows that case's existing records

#### Scenario: Linked Lead session

- **WHEN** the new case's Lead session has a readable DSH log whose header cwd is that case
- **THEN** the run is linked through the bsim session contract, the trace gate can prove the cwd match, and the new case remains `not_ready` until H0 begins

#### Scenario: Session header is not yet readable

- **WHEN** the Lead session is created but no readable session header/log is available yet
- **THEN** the case remains explicitly unlinked/pending recovery and the Client does not claim trace linkage

#### Scenario: Session belongs to another case

- **WHEN** the session header cwd does not match the new case directory
- **THEN** linking fails closed, the session is not attached to that case, and recovery keeps the original case intact

#### Scenario: Retry linkage

- **WHEN** the same Lead session later has a readable header with the matching case cwd
- **THEN** the Client/Host can complete the existing case's link without creating a second case or session

### Requirement: The cockpit projects a bounded process document

The cockpit SHALL project a bounded process document through the same `/bizsim/projection` route when the request sets `detail=process`. It SHALL return the eight phase states, gate results, the three panel verdicts with dissent, the PEV verdict and finding counts, the HITL records with owner, and the check history; read only known files; write nothing; omit long prose; and flag truncation instead of failing.

#### Scenario: A reviewed run

- **WHEN** the projection is requested with `detail=process` for a reviewed run
- **THEN** it returns the phase rail, the gate result, three lens verdicts, the PEV summary, the HITL records, and the check history

#### Scenario: A skipped finalize path

- **WHEN** a run closes on the finalize route without candidates
- **THEN** the candidate and validated phases are `skipped`, not `failed`

#### Scenario: Bounded

- **WHEN** the bundle carries more checks, verdicts, or PEV directories than the bound
- **THEN** the document is truncated and says so in `truncated`

#### Scenario: A read leaves the bundle unchanged

- **WHEN** the process document is read twice
- **THEN** the run files are byte-identical

### Requirement: The process tab is read-only and auditable

The client SHALL register one `bizsim-process` right-sidebar tab that renders the process document read-only. It SHALL show the run's actual path (skipped is not failed), the gate result, the lens verdicts and dissent, the PEV findings, the HITL owners, the `simulated operator` scope, the gaps and reopen triggers, and the FINAL link; it SHALL offer no answer control and write no run file.

#### Scenario: A tab type

- **WHEN** the client bundle applies with the sidebar and locale services
- **THEN** it registers `bizsim-process` with a localized chip label and a guide entry

#### Scenario: Provenance, not a green check

- **WHEN** the case has dissent, minor PEV findings, and owned gaps
- **THEN** the tab shows them as friction, not as success

#### Scenario: No answer control

- **WHEN** the process tab renders
- **THEN** it offers no approve/reject/answer control

### Requirement: The cockpit derives one reliability line from case evidence

The projection SHALL expose `reliability` with evidence coverage, panel seats and verdict distribution, and the latest validation verdict, computed only from case files. A segment whose files are missing SHALL render as "未统计 / 未跑", never as a fabricated number, and SHALL NOT fail the whole projection.

#### Scenario: A complete case

- **WHEN** `basis/basis.json`, `panel/verdicts/*.json`, and a `VALIDATE.md` exist
- **THEN** `reliability` carries the usable/total B-* count, the panel seat distribution, and the latest validation verdict

#### Scenario: A case without a panel

- **WHEN** no `panel/verdicts` directory exists
- **THEN** the panel segment is `未跑` and the other segments still render

### Requirement: The process tab narrates phases and folds gate detail

The process projection SHALL expose one stage state per phase (`完成 / 进行中 / 返工 / 阻塞 / 待走 / 不适用`), a one-sentence summary, and an unresolved exception when one exists. The main process list SHALL NOT render gate names, `PASS`, or `FAIL`; the original gate attempts SHALL remain available under a collapsed technical detail.

#### Scenario: A reworked phase

- **WHEN** `check:panel` failed and a later attempt passed
- **THEN** the phase state is `返工` with the final result, and the failures appear only under the technical detail

#### Scenario: An unresolved exception

- **WHEN** the latest PEV verdict is `fail` and no later pass or human decision exists
- **THEN** the phase state is `阻塞`, the exception names what needs a human, and a next action is offered

#### Scenario: A quick review

- **WHEN** the run is `quick_review`
- **THEN** panel and PEV phases are `不适用` and do not read as failures

### Requirement: The decision brief carries the countercase, gaps, and the next step

The Brief surface SHALL show, on its first screen: the recommendation, confidence, up to three crux items with verification status, up to two dissent or red-team lines, up to three gaps with impact and owner, one reliability line, and the next step. A crux SHALL name what would falsify it when the brief provides a falsifier.

#### Scenario: A ready-with-gaps case

- **WHEN** readiness is `ready_with_gaps`
- **THEN** the Brief shows the gaps block and the reliability line without requiring the Decision view

#### Scenario: No dissent

- **WHEN** the brief carries no dissent and no red-team row
- **THEN** the Brief says `无已记录的反方` and still shows the gaps and reliability blocks

### Requirement: The cases home groups cases by what the manager must do

The Cases surface SHALL group rows as `待你决定`, `进行中`, and `已关闭`, in that order. A case with a pending HITL decision SHALL be in `待你决定`; a closed case SHALL be in `已关闭`; the empty state SHALL offer `提交 BP` and `打开已有案件`.

#### Scenario: A case waiting on H2

- **WHEN** a case has a pending `candidate_disposition`
- **THEN** it appears under `待你决定` before any active case

#### Scenario: No cases

- **WHEN** the workspace registry has no run bundle
- **THEN** the surface shows the two entry actions and no empty table

### Requirement: The new-simulation entry states the task before asking for input

The `新建推演` form SHALL state, before any field, what BizSim evaluates (one decision inside an existing business plan), what it needs (a decision question plus readable plan text or file), what it delivers (a decision brief and a one-page FINAL with provenance), and who decides (a named human; the system only recommends). It SHALL also state the non-goals: no forecast, no professional sign-off, no automatic adoption.

#### Scenario: First screen states the task

- **WHEN** the form opens with no input
- **THEN** the visible copy names the evaluated decision, the required inputs, the deliverable, the human decider, and the non-goals

#### Scenario: The task statement adds no input

- **WHEN** the task statement is rendered
- **THEN** the form keeps its existing fields and sends the same Host request as before

#### Scenario: The copy is localized

- **WHEN** the locale is `zh` or `en`
- **THEN** the task statement comes from that locale's dictionary and both dictionaries carry the same keys

### Requirement: A blocked new-case submission names the missing input

While the decision question or the plan text is empty, the `新建推演` form SHALL name each missing input in visible copy and keep submission unavailable. Sensitivity `secret` SHALL keep its existing pre-submission block.

#### Scenario: Missing question

- **WHEN** the question is empty and a plan is present
- **THEN** the form names the decision question as missing and the submit control stays disabled

#### Scenario: Missing plan

- **WHEN** the plan text is empty and a question is present
- **THEN** the form names the business plan as missing and the submit control stays disabled

#### Scenario: Secret material

- **WHEN** both inputs are present and the sensitivity is `secret`
- **THEN** submission stays blocked with the existing explanation
