# cockpit Specification

## Purpose

Define the read-only cockpit: one host run projection, one unified right-sidebar
tab (`BizSim Cockpit` with `Brief`, `Process`, and `Run settings` sections), one
left-sidebar `Cases` Master-Detail hub, one `Decision` view, and read-only
ambient conversation perception slots, with no browser filesystem scan and no
run-file write path.

## Requirements

### Requirement: The cockpit reads one host projection

The cockpit SHALL read one host projection route, poll on a bounded interval, and serve
the sidebar and full view from one store. A response SHALL apply only to its request:
stale responses SHALL NOT overwrite newer ones, and `no-run` SHALL clear prior data.
Process, cases, and settings SHALL share one latest-wins/generation controller so late
failures keep the last good value and resets drop in-flight responses.

#### Scenario: One store, two renderers

- **WHEN** the projection changes
- **THEN** the sidebar and the view read the same snapshot with one fetch

#### Scenario: A late response

- **WHEN** an older projection request resolves after a newer one for the same key
- **THEN** the store keeps the newer snapshot

#### Scenario: A valid run

- **WHEN** the projection reads a reviewed v9 run with a rendered brief
- **THEN** it returns the run, readiness, the parsed brief, the ask, and the FINAL
  path/existence

#### Scenario: A non-run path

- **WHEN** the resolved run is not a run bundle
- **THEN** the projection reports an error instead of scanning for one

#### Scenario: A read leaves the bundle unchanged

- **WHEN** a projection is produced
- **THEN** no file under the run is written

#### Scenario: A v9 run before the brief

- **WHEN** the projection reads a v9 run with no `assessment/DECISION.json`
- **THEN** `readiness.state` is `not_ready` and `missing[]` names `brief`, never
  `legacy`

#### Scenario: A half-written brief

- **WHEN** `assessment/DECISION.json` is truncated
- **THEN** the projection returns a degraded shape with `brief: null` and
  `errors[]`, not a 500

#### Scenario: A v8 run

- **WHEN** the run has `run_schema_version` below 9
- **THEN** the projection carries `legacy` and no parsed brief

#### Scenario: A no-case refusal clears stale data

- **WHEN** a session that previously projected a case answers `no-run`
- **THEN** the store drops the previous data and the panel renders the no-case state

#### Scenario: A late failure keeps the last good value

- **WHEN** a refresh resolves after a later successful request for the same surface
- **THEN** the older failure is ignored and the surface keeps the newer value, on
  `useProjection`, `useProcess`, `useCases`, and `useSettings` alike

#### Scenario: A reset drops in-flight responses

- **WHEN** the store or settings cache is reset while a request is in flight
- **THEN** the in-flight response does not write the entry the reset cleared, and a
  new subscription starts empty

### Requirement: The client tab is read-only and session-local

The client SHALL register one unified right-sidebar tab `bizsim-cockpit` (`BizSim`) with `DshSegmentedTabs` switching `brief` | `process` | `settings` and honoring `navigation.params.section` (including `settings` from the Composer entry), fetching only session/cwd projections without scanning a runs root, writing run files, or adding a second HITL answer path.

#### Scenario: A tab type

- **WHEN** the client bundle applies with the slot and sidebar services
- **THEN** it registers one unified `bizsim-cockpit` right-sidebar tab type, body, and title chip (`BizSim`)

#### Scenario: Segmented sections and deep-link

- **WHEN** `bizsim-cockpit` renders with `navigation.params.section = 'process'` or `'settings'`
- **THEN** the `SegmentedTabs` bar activates that section cleanly without mutating run files

#### Scenario: A session cwd

- **WHEN** a body renders for a session
- **THEN** it fetches `/bizsim/projection` for that cwd only

#### Scenario: A write attempt

- **WHEN** a cockpit tab is open
- **THEN** no control writes a run file

### Requirement: The cockpit tab is discoverable and names the next HITL

The client SHALL register one `BizSim` (`bizsim-cockpit`) right-sidebar Start-page entry with its 16px `BizSimMark` icon—keeping total BizSim right tabs at 1 so DSH preserves Start-page card descriptions—and derive pending HITL from `DECISION_PHASES` and `DECISION_OPTIONS`.

#### Scenario: The Start page

- **WHEN** the client bundle applies and the Start page renders
- **THEN** it lists one `BizSim` Start-page entry carrying `BizSimMark` and no extra right-sidebar tab that overflows host descriptions

#### Scenario: Picking the capsule

- **WHEN** a user picks `BizSim` on the Start page
- **THEN** the read-only `bizsim-cockpit` tab opens

#### Scenario: The chip

- **WHEN** the active locale is `zh` and `bizsim-cockpit` is open
- **THEN** its chip shows the 16px mark and the localized label (`BizSim`), never a leaked key

#### Scenario: The process chip

- **WHEN** the active locale is `zh` and the `process` segment is active
- **THEN** the `process` segment label shows `过程`, not an English literal

#### Scenario: Reviewed HITL

- **WHEN** a reviewed run has no `review_route`
- **THEN** the projection's pending HITL is `review_route`

#### Scenario: The pending HITL matches the decision ledger phases

- **WHEN** a run is at `basis` with no `basis_authorize`, or at `reviewed` with a
  `candidates` review route and no `candidate_selection`
- **THEN** the pending HITL is `basis_authorize` at `basis` and
  `candidate_selection` at `reviewed`, matching `DECISION_PHASES` and
  `DECISION_OPTIONS` from the ledger, not `framed`/`candidates`

### Requirement: The client registers one Decision view

The client SHALL register one `conversation.view` entry with a locale label and render the
full case from one store. Its injection SHALL carry the session id; the view SHALL key the
projection by `session:<id>` and render it even when cwd is absent. Both surfaces SHALL
render the same call, crux, and ask; one refresh SHALL update both with one fetch. Neither
SHALL write a run file, answer HITL, or scan `runs/`; the sidebar SHALL NOT render a
view-selection control.

#### Scenario: A view registers

- **WHEN** the client bundle applies with the slots, conversation, and locale services
- **THEN** it registers `conversation.view` with id `bizsim-decision` and a locale-bound label

#### Scenario: The injection carries the session

- **WHEN** the host injects the view for a session
- **THEN** the props carry that session id and the projection URL is `?session=<id>`

#### Scenario: A session without a workspace yet

- **WHEN** the injected cwd is absent but a valid session projection exists
- **THEN** the view renders the document instead of the no-workspace state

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

The client SHALL register root-scoped `sidebar.brand.mark`, `sidebar.brand.name`, and `conversation.hero.brand.mark` (`priority: -1`) using `BizSimMark` (owner `size`, optional `className`, `currentColor`) and `BizSim`, leaving hero copy, hero layout, and document title host-owned. Every BizSim Start-page `guide` entry SHALL supply `BizSimMark` as its `icon`.

#### Scenario: The brand registers

- **WHEN** the client bundle applies with the slots service
- **THEN** it registers `sidebar.brand.mark`, `sidebar.brand.name`, and `conversation.hero.brand.mark` at root scope with priority `-1`

#### Scenario: The collapsed rail

- **WHEN** the sidebar renders its 24px rail mark
- **THEN** the BizSim mark uses the owner-provided size and `currentColor`, with no hardcoded hex

#### Scenario: The blank-session hero mark

- **WHEN** DSH renders `conversation.hero.brand.mark` with `{ size: 34, className }`
- **THEN** the slot renders `BizSimMark` with that size, `className`, and `currentColor` without replacing hero copy or layout slots

#### Scenario: Start-page guide icons

- **WHEN** BizSim registers its Start-page `guide` entries
- **THEN** every `guide` entry carries `icon` rendering the `currentColor` compass mark rather than leaving `icon` undefined

#### Scenario: The host title

- **WHEN** the pack is active
- **THEN** `document.title` remains host-owned and the pack changes only the permitted brand mark/name slots

### Requirement: Every cockpit string is bilingual and key-complete

Every user-facing client string SHALL be a `bizsim` dictionary key present in
both `zh` and `en`; the bundle SHALL NOT ship literal user copy. The `zh` copy
SHALL translate prose, actions, states, and help, and SHALL keep `BizSim`, `DSH`,
`FINAL`, `DECISION.json`, `D-*`, `B-*`, `SRC-*`, `DEC-*`, `PEV`, `run`, and
`schema` in English. The product name SHALL NOT be translated. Timestamps SHALL
render as locale-aware relative copy with the full value on the `title`.

#### Scenario: A Chinese brief

- **WHEN** the active locale is `zh`
- **THEN** the hero prose is Chinese and `FINAL`, `D-ID`, and `DEC` remain English

#### Scenario: Relative time

- **WHEN** the locale is `zh` and the brief carries an ISO timestamp
- **THEN** the visible copy is relative Chinese and the raw ISO is on the element title

#### Scenario: Dictionary parity

- **WHEN** the `bizsim` dictionaries register
- **THEN** `zh` and `en` have identical key sets and both keep the English identifiers

#### Scenario: A new string lands in both

- **WHEN** a change adds a user-facing client string
- **THEN** the same key exists in `zh` and `en` in that change, and the client
  source has no literal copy for it

#### Scenario: A missing key fails

- **WHEN** a static `tr(t, 'key')` or `t('key')` reference has no entry in one of
  the dictionaries
- **THEN** the client contract test fails

#### Scenario: A Chinese literal outside the dictionary

- **WHEN** a client part outside `10-dictionaries-zh.js` carries a CJK literal
- **THEN** the client contract test fails

### Requirement: The cockpit has a cases home

The client SHALL register left-sidebar and `main` Master-Detail `Cases` surfaces (`dsh-bizsim-cases`) with status filters, `DshInput` search, centered single-column (`max-width: 960px`) unselected layout, conditional right-pane read-only Brief preview on selection, borderless hoverable rows showing decision-question titles, optional recommendation badges, workspace pills, Refresh-before-New header controls, and `uiWorkspace.startSession` New session.

#### Scenario: Left-sidebar Master-Detail hub

- **WHEN** the client bundle applies and `Cases` renders inside `main`
- **THEN** unselected mode renders Refresh and New session actions, status filters, `DshInput` search, and borderless hoverable decision-question rows (with recommendation badge when present) in a centered `960px` column with no `CaseDetailPane`, and selecting a row expands the right-pane read-only Brief preview

#### Scenario: New session invokes Lead preset when uiWorkspace exists

- **WHEN** `uiWorkspace.startSession` is available and the user activates New session
- **THEN** it calls `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })`, falling back to `ctx.sessions.create({ workspaceId, agentPreset: 'lead' })` + `uiWorkspace.openSession` or `chooseProject` when unavailable, without calling `createNewCase`

#### Scenario: Cases list

- **WHEN** a registered project workspace holds two runs, and the registry also
  holds a row whose path is a run
- **THEN** the home lists the project and both runs with their phase and question,
  and does not treat the run row as a project

#### Scenario: Open a case

- **WHEN** the manager opens a run
- **THEN** the client creates a session on that project workspace, calls
  `POST /bizsim/session/enter`, and the projection reads that run

#### Scenario: Two runs in one workspace

- **WHEN** a project workspace holds two runs
- **THEN** the Cases home renders two distinct cards, opening one marks only that
  run busy, and each card carries its own run path

#### Scenario: The current run

- **WHEN** the session is bound to one of the workspace's runs
- **THEN** that run is marked current and sorted first; the project workspace path
  alone does not mark another run current

#### Scenario: No root scan

- **WHEN** no project workspace is known
- **THEN** the home shows the picker and reads no directory

#### Scenario: A list revision

- **WHEN** the workspace list notifies with the same paths and a changed run phase
- **THEN** the cases rows are fetched again and the new phase renders

#### Scenario: A failed refresh

- **WHEN** a refresh answers 500 after a row was shown
- **THEN** the row stays on the page and the failure is named with a retry

### Requirement: A newly created case opens its own empty state

The Client SHALL create/open the Lead session on the project workspace and bind it to the new run, exposing not-ready/linked/awaiting-recovery. The Host SHALL verify the session's workspace contains the run and that its effective directory or binding is the run, then link through `bsim session <run> --id <session>`. A header cwd that is the run SHALL fail with a migration message; no duplicate case or claimed trace.

#### Scenario: A new case

- **WHEN** a session is opened on a freshly created run
- **THEN** the Brief shows `not_ready` and no previous case call or data

#### Scenario: An existing case

- **WHEN** the manager opens an existing run
- **THEN** the Brief shows that run's existing records

#### Scenario: Linked Lead session

- **WHEN** the run's Lead session has a readable DSH log whose header cwd is the
  project workspace and whose effective directory is the run
- **THEN** the run is linked through the bsim session contract, the trace gate
  can prove the binding, and the run remains `not_ready` until H0 begins

#### Scenario: Session header is not yet readable

- **WHEN** the Lead session is created but no readable session header/log is available yet
- **THEN** the run remains explicitly unlinked/pending recovery and the Client
  does not claim trace linkage

#### Scenario: Session belongs to another case

- **WHEN** the session's binding or effective directory is another run, or its
  header cwd is the run directory
- **THEN** linking fails closed, the session is not attached to that run, and
  recovery keeps the original run intact; a cwd-is-run session gets a migration
  message

#### Scenario: Retry linkage

- **WHEN** the same Lead session later has a readable header and binding for the
  run
- **THEN** the Client/Host can complete the existing run's link without creating
  a second case or session

### Requirement: The cockpit projects a bounded process document

The cockpit SHALL project a bounded process document on `/bizsim/projection?detail=process` returning the eight phase states, gate results, panel verdicts with dissent, PEV verdict and finding counts, HITL records with owner, and check history; it SHALL read only known files, write nothing, omit long prose, and flag truncation. Markdown tables and `validation_verdict` SHALL read via the artifact grammar (`document.mjs`/`md.mjs`/`decisions.mjs`) without truncating `human_review_required`.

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

#### Scenario: A full validation verdict is not truncated

- **WHEN** the latest `VALIDATE.md` records `validation_verdict: human_review_required`
- **THEN** the projection and the process document both report `human_review_required`,
  never a truncated `human`

#### Scenario: A malformed table is an error row, not a throw

- **WHEN** a `logs/checks.md`, `decisions/DECISIONS.md`, or `VALIDATE.md` table is
  grammatically malformed
- **THEN** the read-only adapter records a `GrammarError` in `errors[]` and keeps the
  document non-throwing, while the product gates stay fail-closed

### Requirement: The process tab is read-only and auditable

The unified `bizsim-cockpit` right-sidebar tab SHALL render the Process section read-only. It SHALL show the run's actual path (skipped is not failed), the gate result, the lens verdicts and dissent, the PEV findings, the HITL owners, the `simulated operator` scope, the gaps and reopen triggers, and the FINAL link; it SHALL offer no answer control and write no run file.

#### Scenario: A tab type

- **WHEN** the client bundle applies with the sidebar and locale services
- **THEN** `bizsim-cockpit` exposes the Process section with a localized segmented label rather than a separate right-sidebar guide entry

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

The process projection SHALL expose one stage state per phase, a one-sentence summary, and an unresolved exception. The main list SHALL NOT render gate names, `PASS`, or `FAIL`; gate attempts stay under the collapsed technical detail. A not-ready run SHALL show the readiness state as a banner over the fetched phase rail, gates, and checks.

#### Scenario: A reworked phase

- **WHEN** `check:panel` failed and a later attempt passed
- **THEN** the phase state is `返工` with the final result, and the failures appear only under the technical detail

#### Scenario: An unresolved exception

- **WHEN** the latest PEV verdict is `fail` and no later pass or human decision exists
- **THEN** the phase state is `阻塞`, the exception names what needs a human, and a next action is offered

#### Scenario: A quick review

- **WHEN** the run is `quick_review`
- **THEN** panel and PEV phases are `不适用` and do not read as failures

#### Scenario: A not-ready run

- **WHEN** the run's readiness is `not_ready` but the process detail is readable
- **THEN** the tab shows the readiness banner and the phase rail, gates, and checks
  it fetched

### Requirement: The decision brief carries the countercase, gaps, and the next step

The Brief surface SHALL show, on its first screen: the recommendation, confidence, up to three crux items with verification status, up to two dissent or red-team lines, up to three gaps with impact and owner, one reliability line, and the next step. A crux SHALL name what would falsify it when the brief provides a falsifier.

#### Scenario: A ready-with-gaps case

- **WHEN** readiness is `ready_with_gaps`
- **THEN** the Brief shows the gaps block and the reliability line without requiring the Decision view

#### Scenario: No dissent

- **WHEN** the brief carries no dissent and no red-team row
- **THEN** the Brief says `无已记录的反方` and still shows the gaps and reliability blocks

### Requirement: The cases home groups cases by what the manager must do

The home SHALL group runs by which human action is due (a pending HITL, an
active run, a closed run) and SHALL state the workspace each run belongs to. It
SHALL NOT mark any run as latest.

#### Scenario: A case waiting on H2

- **WHEN** a run has a pending human decision
- **THEN** it appears in the needs-you group with that decision named

#### Scenario: No cases

- **WHEN** the workspace holds no run
- **THEN** the home states the first action and offers the New session entry

### Requirement: A session without a case reads as empty, not as an error

When a session has no case bound, the cockpit read routes SHALL answer 404 with
`code`: `no-run`, `not-a-run`, or `run-set-as-workspace` when the session
workspace is a case directory. The client SHALL render an empty state with a next
step; for `run-set-as-workspace` the body carries the parent as `workspace`, the
client keeps it, and the panel names both paths. A genuine failure SHALL show a
human sentence with no HTTP status.

#### Scenario: The first screen before any case

- **WHEN** the Decision, Brief, or Process tab renders in a session with no bound run
- **THEN** it shows the no-case empty state and its next step, in the normal state
  colour, with no `HTTP <code>` text

#### Scenario: A session opened on the case directory

- **WHEN** the session's workspace path is a run set rather than a project
- **THEN** the route answers `run-set-as-workspace` with the parent directory, and
  the panel says the workspace is the case directory and names the project to open

#### Scenario: The run-set refusal names both paths

- **WHEN** the client receives `run-set-as-workspace` with `workspace: <parent>`
- **THEN** the panel text names the case directory and `<parent>`

#### Scenario: A broken case is still an error

- **WHEN** the route answers with any other failure
- **THEN** the panel shows the retry sentence without a status code, and the code
  is available for diagnosis

#### Scenario: The codes are distinguishable on the wire

- **WHEN** `/bizsim/projection` answers 404 for a session with no run, for a path
  that is not a run bundle, and for a path that is a case directory
- **THEN** the three bodies carry different `code` values

#### Scenario: A bound case is unaffected

- **WHEN** the session has a bound run
- **THEN** the panel reads that run

### Requirement: The client binds the run created by its session

The client SHALL bind an unbound run whose `state.session_id` equals the current session via `/bizsim/session/enter`; it SHALL NOT parse option labels, create the case from H0, or scan a runs root. A run owned by another session SHALL NOT be bound, and the route, session link, and `bsim session` SHALL refuse that rebind without changing the working directory; a repeated id SHALL be idempotent. A `mode: view` request MAY point the working directory at that run without changing its owner.

#### Scenario: A created run binds

- **WHEN** a run in the workspace carries the current session id and is unbound
- **THEN** the client calls `session/enter` and the run's working directory
  becomes the run

#### Scenario: Another session's run is not bound

- **WHEN** a run carries a different session id
- **THEN** the client leaves it alone, and the host auto-link / route / CLI
  returns a readable refusal without changing `state.session_id`

#### Scenario: The same session repeats

- **WHEN** the recorded session calls the bind again
- **THEN** the operation is idempotent and the working directory / trace
  provenance does not change

#### Scenario: An unbound run still binds

- **WHEN** a run has no `session_id`
- **THEN** the first live session can bind it as before

#### Scenario: A linked case opens read-only

- **WHEN** the manager opens a run owned by another session
- **THEN** the client asks `/bizsim/session/enter` for `mode: view`, the
  working directory becomes the run, and `state.session_id` stays unchanged

### Requirement: The run settings page is a right-sidebar page

`bizsim-cockpit` SHALL provide a Run settings section with three compact two-column card-radio groups (`role="radiogroup"` + `button[role="radio"]`, no `<input type="radio">`): pace (`auto`, `fast`, `medium`, `slow`, `custom`), evidence (`auto`, `bp_only`, `public_research`, `internal_data`, `named_human`, `custom`), and delivery (`auto`, `brief`, `one_pager`, `board_memo`, `custom`). Custom text MUST be non-empty; no language control is offered.

#### Scenario: The page opens from the composer

- **WHEN** the human activates the composer settings entry
- **THEN** the right sidebar opens `bizsim-cockpit` on the run-settings section with compact two-column card-radio option groups

#### Scenario: Defaults are auto

- **WHEN** no settings file exists
- **THEN** all three groups read `auto`

#### Scenario: A custom value is kept

- **WHEN** the human types a custom pace and saves
- **THEN** the file stores the custom text and the group shows it

#### Scenario: No language control

- **WHEN** the page renders
- **THEN** it offers no language selector

#### Scenario: An empty custom is not saved

- **WHEN** the human selects `custom` for pace, evidence, or delivery and writes
  no requirement
- **THEN** the group shows an inline error, the page sends no save for that
  value, and a direct `POST /bizsim/run-settings` that carries it is refused
  with a readable error and leaves the file unchanged

#### Scenario: Named human is selectable

- **WHEN** the human chooses the evidence option `named_human` and saves
- **THEN** the file stores `evidence: named_human` and the group shows it

### Requirement: Run settings persist as one workspace file

The page SHALL read/write `<workspace>/runs/_run-settings.json` through
`GET/POST /bizsim/run-settings`, and the route SHALL validate the workspace. A `POST`
requires a plain `settings` object; a bad payload or a failed write leaves the previous
file. Labels exist in both locales; no CJK outside `zh`. The file MAY carry `locale`; no
save may drop it. A failed save SHALL NOT starve a pending locale handoff, and a read a
save superseded SHALL NOT apply.

#### Scenario: Both locales carry the copy

- **WHEN** the locale is `zh` or `en`
- **THEN** every page label resolves from that dictionary and key parity holds

#### Scenario: The file stays in the run set

- **WHEN** the page saves a value
- **THEN** only `<workspace>/runs/_run-settings.json` changes; no run file is
  touched

#### Scenario: A malformed payload changes nothing

- **WHEN** a POST omits `settings`, or sends `null`, an array, or a scalar
- **THEN** the route answers 400 with a readable code, and the previous file
  bytes and directory listing are unchanged

#### Scenario: A failed write leaves no residue

- **WHEN** the atomic rename cannot complete (for example the target path is
  occupied by a directory)
- **THEN** the route answers 400, the previous file is unchanged, and no `.tmp`
  file remains in `runs/`

#### Scenario: The client records the interface locale

- **WHEN** the active interface locale is `en` and the stored file has no
  `locale` (or `zh`)
- **THEN** the client writes `locale: en` through the settings route, with no
  language control on the page

#### Scenario: A settings save preserves the locale

- **WHEN** a POST writes the three groups and omits `locale`
- **THEN** the stored `locale` is unchanged

#### Scenario: A failed save with a pending locale

- **WHEN** a pace save is in flight, the interface locale changes, and the save fails
- **THEN** the locale handoff is still attempted and writes the active locale

#### Scenario: A read superseded by a save

- **WHEN** a settings read is in flight and a save completes before it
- **THEN** the read's outcome does not replace the saved form

#### Scenario: An unreadable file is a read failure

- **WHEN** the file exists but cannot be read or parsed
- **THEN** the `GET` answers a read failure with a code, the file bytes are
  unchanged, and no automatic write replaces it

### Requirement: The client offers one entry: a new session plus a pasted BP

The client SHALL offer exactly one entry: a new session plus a pasted BP. It
SHALL NOT register a `新建推演` form page and SHALL NOT render an inline new-case
form in Cases. The Cases empty state SHALL name the entry in one sentence. The
`POST /bizsim/cases/new` route MAY remain for CLI/tests; the UI SHALL NOT expose
it. Every live carrier SHALL derive the entry and tabs from the live
registration; no retired entry SHALL appear in one.

#### Scenario: No form page

- **WHEN** the client registers its right-sidebar pages
- **THEN** no `新建推演` page is registered

#### Scenario: The empty state names the entry

- **WHEN** the workspace has no case
- **THEN** Cases says to start a new session and paste the BP, in the active
  locale

#### Scenario: The route still exists

- **WHEN** a CLI or test posts to `/bizsim/cases/new`
- **THEN** the route still creates a case as before

#### Scenario: A live carrier names the live entry

- **WHEN** a live document, README, or guard names the entry or the surface set
- **THEN** it names the registered surface labels (unified `BizSim Cockpit` right-sidebar tab, left-sidebar `Cases` hub, `Process` and `Run settings` sections, `Decision` view) and the one entry, and no retired
  entry appears in a live carrier outside the recorded history

### Requirement: Run settings resolve to one posture vocabulary

Every settings value SHALL resolve through one table: pace `fast` →
`quick_review`, `medium` → `stress_test`, `slow` → `decision_review`; the
evidence and delivery enums copy to the posture; `auto` SHALL be derived by H0.
A `custom` value SHALL resolve to the closest legal enum with its text copied
into that row's `note`; an empty custom is not a requirement. The H0 card SHALL
state the resolved posture, and a value that cannot resolve SHALL be raised
there rather than by the `frame` gate.

#### Scenario: Every option resolves

- **WHEN** the mapping is checked against the three settings enums
- **THEN** every value names a legal run type or posture value, or an explicit
  H0 derivation, and no value is unmapped

#### Scenario: A custom requirement keeps its text

- **WHEN** the human saves `evidence: custom` with "three customer calls"
- **THEN** H0 resolves the closest legal evidence value, records
  `source: declared`, copies the text into `note`, and the `frame` gate passes

#### Scenario: Named human reaches the posture

- **WHEN** the human saves `evidence: named_human`
- **THEN** H0 writes `evidence: named_human` in the posture table

#### Scenario: The frame gate stays the backstop

- **WHEN** a frame copies `custom` into the evidence value column
- **THEN** the `frame` gate still fails naming the value

### Requirement: The composer settings entry names the current pace

The composer entry SHALL render `<settings entry> · <pace>` from the same
workspace run-settings state the page writes, in the active locale, without a
page refresh. The five pace values SHALL resolve from the dictionary. While
loading, after a read failure, after a save failure, or with no workspace, the
entry SHALL NOT claim a pace; it SHALL render a deterministic fallback.

#### Scenario: The default entry names auto

- **WHEN** no settings file exists and the entry has loaded
- **THEN** it reads `设置 · 自动` in zh and `Settings · Auto` in en

#### Scenario: A saved pace follows

- **WHEN** the human saves `fast` on the right-sidebar page
- **THEN** the entry reads `设置 · 快` (zh) or `Settings · Fast` (en) without a
  refresh or a remount

#### Scenario: Every pace resolves

- **WHEN** the pace is `auto`, `fast`, `medium`, `slow`, or `custom`
- **THEN** the entry's pace word resolves from the active dictionary and no raw
  token or hard-coded CJK text is rendered

#### Scenario: A stale value is not claimed

- **WHEN** the settings read fails, the last save failed, or there is no
  workspace
- **THEN** the entry shows its deterministic fallback instead of a pace

#### Scenario: The H0 source is untouched

- **WHEN** the entry renders a label
- **THEN** it writes no file, and the `start` skill still reads
  `runs/_run-settings.json` for the pace

#### Scenario: A read failure at page load

- **WHEN** the first settings read fails and the entry has no prior snapshot
- **THEN** it renders the unread fallback, never a pace

### Requirement: Run settings writes serialize and recover

The client SHALL serialize run-settings writes per workspace in call order; a
delayed locale handoff SHALL NOT overwrite a later save, and an older response
SHALL NOT replace a newer value. A failed settings read or locale write SHALL be
retried a bounded number of times. An empty session cwd SHALL clear the settings
workspace.

#### Scenario: A delayed locale write loses to a later save

- **WHEN** a locale POST is in flight and the human saves a pace
- **THEN** the save is sent after the locale POST, the final file carries the
  human pace, and the entry shows that pace

#### Scenario: An older response is stale

- **WHEN** a newer save has already been issued and an older response arrives
- **THEN** the cache and the visible settings keep the newer value

#### Scenario: A failed read recovers

- **WHEN** the first settings GET fails and a bounded retry (or a second
  subscriber) succeeds
- **THEN** the entry leaves its fallback and shows the loaded pace

#### Scenario: A failed locale write retries

- **WHEN** the locale POST fails and a bounded retry succeeds
- **THEN** `locale` is recorded and H0 can follow the interface language

#### Scenario: The session cwd clears

- **WHEN** the active session's cwd becomes empty
- **THEN** the settings page stops using the previous workspace and shows the
  startup workspace or the no-workspace state

### Requirement: The cockpit stops polling when no subscriber remains

When the last projection subscriber unsubscribes, the client SHALL clear the poll
timer. A projection response that arrives after that SHALL update only the cache
and SHALL NOT re-arm the timer. A new subscription SHALL resume polling.

#### Scenario: A late response after unsubscribe

- **WHEN** a projection request is in flight and the last subscriber unsubscribes
  before the response arrives
- **THEN** the response updates the cache, no timer is armed, and no fetch follows

#### Scenario: A new subscriber resumes

- **WHEN** a subscriber attaches after the poll stopped
- **THEN** the client loads the projection again and resumes the interval

### Requirement: The FINAL read route serves a regular file inside the case

The host SHALL serve `/bizsim/final?run=<run>` as a read-only GET. It SHALL answer 405 for
any other method, and it SHALL serve `deliverables/FINAL.md` only when it is a regular file
inside the case: a symlink, a directory, or a special file SHALL be refused with a readable
code rather than read or followed. The containment SHALL be the shared `assertContainedPath`
check, so a symlinked parent directory SHALL be refused exactly like a symlinked leaf.

#### Scenario: A normal FINAL

- **WHEN** the case holds a regular `deliverables/FINAL.md` and a GET arrives
- **THEN** the route answers 200 with the markdown body

#### Scenario: A symlinked FINAL

- **WHEN** `deliverables/FINAL.md` is a symlink to a file outside the case
- **THEN** the route refuses without reading the target and the outside content is not served

#### Scenario: A symlinked parent directory

- **WHEN** the `deliverables/` directory is a symlink pointing outside the case and
  `deliverables/FINAL.md` is a regular file through it
- **THEN** the route refuses with `code: symlink-final` and serves no outside content

#### Scenario: A non-GET method

- **WHEN** the route receives POST or HEAD
- **THEN** it answers 405 and serves no body

### Requirement: An unreadable brief is named as unreadable

When `assessment/DECISION.json` exists but cannot be parsed, or parses to a value
that is not a brief object, the projection SHALL return `not_ready` with `brief:
null` and `errors[]`, and readiness SHALL carry `completeness: unreadable:brief`
with a `why` that names the read/parse failure, distinct from the absent-file
why. The Brief SHALL render the read failure, not instruct the user to write a
file that exists.

#### Scenario: A truncated brief

- **WHEN** `assessment/DECISION.json` is truncated
- **THEN** readiness is `unreadable:brief`, the `why` names the parse failure, and the Brief shows the read failure

#### Scenario: A non-object brief

- **WHEN** the JSON parses to `null`, an array, or a scalar
- **THEN** readiness is `unreadable:brief`, the `why` names the required JSON
  object, and the Brief shows the read failure

#### Scenario: An absent brief

- **WHEN** `assessment/DECISION.json` does not exist
- **THEN** readiness stays `missing:brief` with the `not written` why

#### Scenario: A field-invalid brief

- **WHEN** the JSON parses but a required field is invalid
- **THEN** the existing field-level `missing`/`errors` path is used, not the unreadable branch

### Requirement: A closed run with FINAL is summarized as delivered

When a run's phase is closed and `deliverables/FINAL.md` is present, the process
summary SHALL be `closedDelivered`, independent of the closed stage's `current`
or blocked state. A later `check:*` failure SHALL remain visible as a separate
exception. A closed run without FINAL SHALL remain `closedPending`.

#### Scenario: A closed run with FINAL and a later failure

- **WHEN** the run is closed, FINAL exists, and a later `check:trace` failed
- **THEN** the closed summary is `closedDelivered` and the exception still names the gate

#### Scenario: A closed run without FINAL

- **WHEN** the run is closed but FINAL does not exist
- **THEN** the closed summary is `closedPending`

### Requirement: Every FINAL consumer gives the same answer

The final gate, the projection, the process document, `/bizsim/final`, and
`bsim publish` SHALL agree on whether a case delivered: FINAL counts only when
`deliverables/FINAL.md` is a regular file inside the case with no symlinked
segment. The route SHALL refuse a symlinked or non-regular FINAL; the gate SHALL
fail naming `G18`; the projection SHALL report `final.exists: false`; the process
summary SHALL report `closedPending`.

#### Scenario: A symlinked FINAL

- **WHEN** `deliverables/FINAL.md` is a symlink to a file outside the case, or
  `deliverables/` is a symlink out of the case
- **THEN** the route refuses, the gate fails naming `G18`, the projection reports
  FINAL absent, and a closed run's process summary reports pending

#### Scenario: An ordinary FINAL

- **WHEN** FINAL is a regular file inside the case
- **THEN** the route serves it, the gate passes, the projection reports it
  present, and a closed run's process summary reports delivered

#### Scenario: A directory at FINAL

- **WHEN** `deliverables/FINAL.md` is a directory
- **THEN** the route refuses and the gate does not pass

#### Scenario: A closed run without FINAL

- **WHEN** FINAL does not exist
- **THEN** the process summary stays `closedPending` and the gate reports it
  missing without a containment rule

### Requirement: An unreadable case row is named on its card

A case row whose bundle cannot be read SHALL render that failure as the card's
visible state: a localized unreadable line, the raw diagnostic available as a
detail rather than the only signal, and no enabled Open that would fail. The host
row shape SHALL NOT change, and a readable row SHALL keep its phase, readiness,
and Open behavior.

#### Scenario: A malformed row

- **WHEN** a case row carries an `error` from the host
- **THEN** its card renders the unreadable state and its Open is disabled

#### Scenario: A readable row

- **WHEN** the row has no error
- **THEN** the card shows phase, readiness, and a working Open as before

#### Scenario: A legacy or not-ready row without an error

- **WHEN** the row is legacy or not ready and carries no error
- **THEN** the card renders exactly as before

#### Scenario: The raw diagnostic is not the only signal

- **WHEN** the card renders an unreadable row
- **THEN** the visible line is localized copy and the raw parser text is a
  secondary detail, not the card's text

### Requirement: The Cases page opens a transient viewer session

When creating a new session for a case on `Cases` (unlinked or stale `sessionId`), `openCase` SHALL attach via `{ workspaceId, agentPreset: 'lead' }` when `workspaceId` is known (falling back to `cwd` only when absent), bind via `mode: view` while retiring prior blank workspace viewers, and `activateCaseSession` SHALL wait for `sidebarRight.mounted` to match the opened session before consuming one-shot `markAutoOpenedSession`.

#### Scenario: A case is opened

- **WHEN** a user opens an unlinked or stale case from the Cases page
- **THEN** the client creates the session with `workspaceId` (or `cwd` fallback) and binds the case with `mode: view`

#### Scenario: The viewer is not a workspace member

- **WHEN** prior blank viewers exist in the workspace
- **THEN** `/bizsim/session/enter` and `workspaces.archiveSession` retire them so blank-session reuse does not re-select an old viewer

#### Scenario: A new session follows

- **WHEN** a new session is created in the same workspace after the viewer
- **THEN** its projection is 404 `no-run` and the cockpit shows the no-case state

#### Scenario: Explicit bind is unchanged

- **WHEN** a session is explicitly bound to its own run
- **THEN** its projection still returns that run

#### Scenario: Legacy cwd-is-run is still refused

- **WHEN** a session whose header cwd is a run has no view binding
- **THEN** the resolver still rejects it as legacy

#### Scenario: Viewer session waits for sidebarRight mount before consuming one-shot auto-open

- **WHEN** `activateCaseSession` runs while `sidebarRight.mounted.getSnapshot()` is another session
- **THEN** `markAutoOpenedSession` and `sidebarRight.openTab` do not run until `sidebarRight.mounted` switches to the opened session id

### Requirement: A read-only open retires prior blank viewers

When the Cases page opens a case read-only, the client SHALL offer the workspace's blank member sessions and the host SHALL retire every offered session that is still blank and carries a read-only binding to a run under that workspace, unless it is that run's owner. Retirement SHALL leave a session with a turn or a user-authored message, `state.session_id`, the case, and the workspace accounting unchanged. A retirement failure SHALL NOT prevent the view from being bound.

#### Scenario: A prior blank viewer is retired

- **WHEN** a case is opened read-only and the workspace contains a blank member whose effective working directory is a run under the workspace and whose recorded owner is another session
- **THEN** the host archives that member, and the next new session cannot reuse it

#### Scenario: Another case's viewer

- **WHEN** the Cases page opens case A and the workspace contains a blank viewer bound to case B
- **THEN** the viewer is retired too, because DSH's reuse ignores the effective directory

#### Scenario: The owner's blank session is not retired

- **WHEN** the candidate's bound run records that session as its owner, or the candidate has a `turn/start` or a user-authored message
- **THEN** a read-only open leaves that session untouched and it remains readable

#### Scenario: Retirement is best-effort

- **WHEN** archiving a candidate fails, the candidate list or a candidate log cannot be read, or the retirement budget runs out
- **THEN** the view is still bound and the case is still readable

### Requirement: The cases home marks the run its session is bound to

The cases home SHALL mark as current the run a session is effectively bound to,
including the working directory a viewer session sets. When the answering host
resolves no run for the session, no run SHALL be marked. The project workspace path
alone SHALL NOT mark one of its runs current, and a run owned by another session
SHALL NOT be marked unless the session is bound to it.

#### Scenario: A viewer-opened run

- **WHEN** a viewer session's effective working directory is one of the listed runs
- **THEN** that run's card carries the current marker and sorts into the current group

#### Scenario: An owner-bound session

- **WHEN** the session that created a run opens the cases home
- **THEN** its run is still marked current

#### Scenario: A project-only session

- **WHEN** the session's working directory is the project and it is bound to no run
- **THEN** no run is marked current

#### Scenario: A session with no resolvable run

- **WHEN** the host cannot resolve a live run for the session
- **THEN** the cases home renders every row unmarked, as before

### Requirement: Workspace run-settings reader rejects symlinks and non-object JSON

`readRunSettingsResult` SHALL treat only `ENOENT`/`ENOTDIR` on `runs/_run-settings.json` as `absent: true`, SHALL reject symlinked or non-regular files with `{ ok: false, code: 'settings-unreadable' }`, and SHALL reject `null`, array, or scalar JSON with `{ ok: false, code: 'settings-unreadable' }`.

#### Scenario: Symlinked or non-object _run-settings.json returns settings-unreadable

- **WHEN** `runs/_run-settings.json` is a symlink or contains `null`, `[]`, or a scalar JSON value
- **THEN** `readRunSettingsResult(workspace)` returns `{ ok: false, absent: false, code: 'settings-unreadable' }`

### Requirement: Cockpit cases reader refuses unreadable runs directories consistently with bsim list

`readCases` and `POST /bizsim/cases` SHALL propagate unreadable-directory errors (`EACCES`) from `readRunSetEntries(runsDir)` and return an HTTP `400` refusal rather than collapsing the workspace into `{ isWorkspace: false, runs: [] }`.

#### Scenario: Workspace runs/ with 000 permissions is refused by readCases and /bizsim/cases

- **WHEN** a workspace has an existing `runs/` directory with `chmod 000` (`EACCES`)
- **THEN** `readCases([ws])` throws `EACCES` and `POST /bizsim/cases` returns HTTP `400`, matching `bsim list`

### Requirement: Cockpit surface tabs tolerate null settings and null readiness without crashing

`SettingsTab` SHALL render an explicit unavailable state instead of dereferencing `settings` when `view.loading` is false, `view.error` is null, and `view.settings` is null, and `ProcessTab` SHALL guard `p.readiness` before reading `p.readiness.state`.

#### Scenario: Null settings and null readiness render without TypeError

- **WHEN** `SettingsTab` receives `{ loading: false, error: null, settings: null }` or `ProcessTab` receives a projection whose `readiness` is `null`
- **THEN** neither component throws `TypeError` during render
- **AND** normal non-null settings and readiness states continue to render identically

### Requirement: Client case actions fall back to HTTP status on non-JSON error responses

`openCase` and `createNewCase` SHALL catch `response.json()` rejections on non-OK HTTP responses and reject with `HTTP <status>` when no JSON `error` field is available, while preserving `body.error` when a JSON error object is returned.

#### Scenario: Non-JSON HTTP 502 error response yields HTTP 502 instead of SyntaxError

- **WHEN** `/bizsim/cases/new` or `/bizsim/session/enter` responds with `ok: false, status: 502` and `response.json()` rejects with a `SyntaxError`
- **THEN** `createNewCase` and `openCase` reject with an `Error` whose message matches `/HTTP 502/`
- **AND** JSON error bodies containing `{ error: "..." }` continue to reject with `body.error`

### Requirement: Cases marks the effectively bound run

The Cases payload SHALL always carry `currentRun` as a string or `null`, and the Cases home SHALL mark as current exactly one run: the run the host reports. When the host answers `currentRun: null` it SHALL mark no card current. When the projection carries no `currentRun` (a legacy projection) it SHALL fall back to the run the session owns or the working directory, and mark at most one card.

#### Scenario: A viewer session bound elsewhere

- **WHEN** the host answers `currentRun: /ws/runs/case-b` while the session has an older `case-a`
- **THEN** only `case-b` is marked current

#### Scenario: An unbound project

- **WHEN** the host answers `currentRun: null`
- **THEN** no card is marked current

#### Scenario: A legacy projection

- **WHEN** the payload carries no `currentRun` at all
- **THEN** the session's own run is marked current as before

### Requirement: A cockpit document degrades an unreadable artifact

The projection and process documents SHALL report a case artifact that cannot be read (a directory, an unreadable file) as an error row naming the path, and SHALL NOT let the read failure escape the builder. A healthy case's payload SHALL be unchanged.

#### Scenario: The decisions ledger is a directory

- **WHEN** `decisions/DECISIONS.md` is a directory
- **THEN** `buildProjection` and `buildProcessDetail` return a payload whose `errors` name the ledger, and neither throws

### Requirement: The cockpit buckets a verdict through the gate vocabulary

The projection's verdict distribution and the process document's verdict counts SHALL classify a verdict through the gate's exported mapping, not a private list.

#### Scenario: A support verdict

- **WHEN** a seat's verdict is `strong_support`
- **THEN** both surfaces count it in the support bucket

### Requirement: A settings POST is validated before it is normalized

`POST /bizsim/run-settings` SHALL refuse an unknown `pace`/`evidence`/`output` value or an unsupported settings version with a named field, and SHALL leave the stored file unchanged. Legal values SHALL keep their previous behavior.

#### Scenario: An unknown pace

- **WHEN** the body carries `pace: "warp"`
- **THEN** the route answers 400 naming `pace` and the file is unchanged

### Requirement: A process step's state is derived from its artifact kind

The projection's `process.steps` SHALL report `ran` only when the step's artifact is a regular file (or, for a directory-backed step, a directory), `missing` when absent, and `unreadable` when it exists with the wrong kind.

#### Scenario: A directory where a file belongs

- **WHEN** `basis/BASIS.md` is a directory
- **THEN** the basis step reports `unreadable`

### Requirement: The client uses DSH native primitives and token hierarchy with graceful fallback

`createClient(react, primitives)` SHALL accept optional `@deepseek-ai/dsh-client-ui-primitives` with zero runtime npm dependency, delegating tags, buttons, phase dots, and markdown when present and falling back to HTML elements when absent. `SURFACE_CSS` SHALL use valid `--dsw-alias-*` tokens (`--dsw-alias-state-error-primary`), `0.5px` neutral hairlines, `--dsw-radius-*` corners, `-tertiary` soft fills, and `--dsw-alias-link`.

#### Scenario: Native primitives supplied by the DSH host

- **WHEN** the host bundle resolves `@deepseek-ai/dsh-client-ui-primitives` and passes it to `createClient`
- **THEN** the adapter reports primitives active and shared tags, buttons, and phase dots delegate to the host primitives

#### Scenario: Missing host primitives fall back cleanly

- **WHEN** `@deepseek-ai/dsh-client-ui-primitives` is unavailable or `require` throws
- **THEN** `createClient` succeeds without throwing, reports fallback mode, and renders readable token-styled HTML elements

#### Scenario: Token-only stylesheet uses valid error, hairline, and radius tokens

- **WHEN** `SURFACE_CSS` is inspected
- **THEN** it contains zero `--dsw-alias-label-error` references, zero hex literals, `0.5px` neutral borders, `--dsw-radius-*` tokens, `corner-shape: round`, `--dsw-alias-state-business-primary`, `--dsw-alias-state-success-tertiary`, `--dsw-alias-state-warn-tertiary`, `--dsw-alias-state-error-primary`, and soft error `color-mix` fills

### Requirement: The cockpit opens FINAL and case evidence in DSH native document preview

When a bound session id, case run path, and `sidebarRight.openResource` are available, `FinalLink` and case evidence document controls SHALL build a `dsh-resource://file/session/<encodedSessionId>/<encodedPath>` URI and call `ctx.sidebarRight.openResource(address, { preferNewPane: true })`. When any required context is absent or `openResource` throws, `FINAL` SHALL fall back cleanly to its read-only `/bizsim/final` link target without writing a run file.

#### Scenario: Native split-pane preview opens FINAL and case artifacts

- **WHEN** the user activates `FINAL` or an evidence document link inside a bound session with `sidebarRight.openResource`
- **THEN** the client invokes `openResource` with the session-scoped `dsh-resource://file/session/...` URI and `{ preferNewPane: true }` and suppresses browser navigation

#### Scenario: Missing context or preview failure preserves fallback

- **WHEN** `openResource` is absent or throws an error
- **THEN** `FinalLink` retains its read-only `/bizsim/final` `href` fallback and does not throw or write to disk

### Requirement: The cockpit renders read-only ambient conversation perception slots and stays silent on non-BizSim sessions

The client SHALL register read-only additive entries in `conversation.session.header.utilities`, `conversation.input.dock`, `sidebar.session.row.leading`, `sidebar.session.row.hover`, and `conversation.chat.turnTail` with zero run-file writes or HITL answer controls, returning `null` for non-BizSim or `no-case` sessions and reading only passive store cache in sidebar rows.

#### Scenario: Bound BizSim session renders read-only ambient awareness

- **WHEN** a session is bound to a BizSim case with projection data
- **THEN** the header chip, compact input dock, sidebar row mark/hover card, and latest deliverable turn card render read-only status and navigation with no HITL write control

#### Scenario: Non-BizSim session stays silent

- **WHEN** a session has no BizSim case (`no-case` or no case metadata in passive cache)
- **THEN** all five ambient slot renderers return `null` and add no visual chrome

### Requirement: The cockpit integrates native commands, shortcuts, quick-pace menu, and one-shot right-sidebar auto-open

Via guarded optional `ctx.inject`, the client SHALL register `/bizsim` and `/pace` commands on `commandUi` and a cockpit toggle shortcut on `shortcuts`, offer a quick-pace popover on the Composer `SettingsEntry`, and expand the right sidebar via `ctx.sidebarRight.mounted` at most once per bound session on first readable brief or pending H1/H2.

#### Scenario: Optional commandUi, shortcut, and Composer quick-pace work cleanly

- **WHEN** optional `commandUi` and `shortcuts` are present and the human triggers `/pace` or the Composer quick-pace menu
- **THEN** `/bizsim` and `/pace` register without changing top-level `inject`, and choosing a pace saves via `_run-settings.json`

#### Scenario: Auto-open fires at most once per bound session

- **WHEN** `ctx.sidebarRight.mounted` reports a bound BizSim session whose brief is ready or H1/H2 is pending
- **THEN** `sidebarRight.openTab` fires once for that session, never re-fires on subsequent renders/collapses, and never fires on non-BizSim sessions

### Requirement: The cockpit invalidates projections on workspace file events and degrades cleanly on minimal hosts

Via `ctx.inject(['remote'], ...)`, the client SHALL invalidate active projections on `workspaceFiles.changes` and `connection/reset`, `buildProcessDetail` SHALL emit real bounded `subagents` metadata for child subagents parsed from session logs or `state.subagents`, `ProcessTab` SHALL render `dsh-resource://subagentchat/session/...` links from `d.subagents`, and activation SHALL work cleanly without optional services.

#### Scenario: Workspace file change invalidates projection cache immediately

- **WHEN** optional `remote.workspaceFiles.changes` emits an update or `connection/reset` fires while a bound projection is active
- **THEN** `refreshProjection` triggers a conditional fetch without waiting for the 2s fallback timer

#### Scenario: Minimal host activates cleanly and Process links subagent chats

- **WHEN** the bundle activates on a host missing `commandUi`, `shortcuts`, `remote`, `resources`, and `uiWorkspace`
- **THEN** activation succeeds without throwing, and Process renders a read-only `dsh-resource://subagentchat/...` opener when subagent session ids exist

#### Scenario: buildProcessDetail exposes real child subagents aligned with ProcessTab

- **WHEN** `buildProcessDetail` reads a run whose `session_id` owns child `origin: 'subagent'` session logs
- **THEN** it populates `d.subagents` with `{ sessionId, mode, role }` and `processDocument` renders clickable `dsh-resource://subagentchat/session/...` actions from that exact payload

### Requirement: Session-scoped cockpit projection ignores unrelated single runs

A session-scoped `/bizsim/projection?session=<id>` lookup SHALL resolve a run only from an explicit binding, the session's effective working directory, or a run whose `state.session_id` equals that session id; it SHALL NOT fall back to an unrelated single run in the workspace.

#### Scenario: Fresh unbound session in a single-run workspace answers no-run

- **WHEN** a workspace contains one existing run owned by another session (or unowned) and an unbound session requests `/bizsim/projection?session=<id>`
- **THEN** the route answers `404` with `code: 'no-run'` instead of projecting that run
- **AND** once a run is bound via `/bizsim/session/enter` or records `state.session_id` equal to `<id>`, the route projects that run

### Requirement: DSH internal default workspace does not surface a run-settings read failure

When `GET /bizsim/run-settings` is queried with DSH's default workspace under `<home>/workspaces/` or `<Documents>/deepseek-harness/default-workspace`, it SHALL return `200` with `{ settings: null, code: 'dsh-default-workspace' }`, and `qualifiesAsRunSet` SHALL ignore dot-prefixed hidden directories like `.desk/state.json`. Writes under DSH home remain refused and `SettingsEntry` renders neutrally.

#### Scenario: Internal default workspace stays neutral while corrupt external settings stay unreadable

- **WHEN** the active session workspace is `<DSH_HOME>/workspaces/default`
- **THEN** `GET /bizsim/run-settings` answers `200` with `code: 'dsh-default-workspace'`, `POST /bizsim/run-settings` answers `400`, and `SettingsEntry` displays `Settings` / `设置` without `Unavailable` / `未读取`
- **AND** a corrupt `_run-settings.json` in an external project workspace still answers `500` and renders the unreadable badge

#### Scenario: Documents default-workspace stays neutral even with hidden .desk state

- **WHEN** the active session workspace is `<Documents>/deepseek-harness/default-workspace` containing `.desk/state.json`
- **THEN** `GET /bizsim/run-settings` answers `200` with `code: 'dsh-default-workspace'`, `qualifiesAsRunSet` returns `false` for a hidden-only dir, and `SettingsEntry` displays `Settings` / `设置` without `Unavailable` / `未读取`

### Requirement: Session row ambient slots reactively subscribe to the passive projection cache

When `SessionRowMark` or `SessionRowHover` mounts before `passiveBySession` contains an entry for its `sessionId`, populating or updating the passive projection cache for that session SHALL re-render those already-mounted row slots to show the run mark and summary without requiring a full sidebar remount or issuing additional per-row network fetches, while remaining silent (`null`) on non-BizSim sessions.

#### Scenario: Populating passive projection cache after mount updates mounted sidebar row slots

- **WHEN** `SessionRowMark` and `SessionRowHover` mount for an initially uncached session and `passiveBySession` is later populated for that session
- **THEN** both mounted components re-render reactively with the BizSim mark and summary tag without remounting
- **AND** sessions marked `noCase: true` continue rendering `null` with zero extra fetches

### Requirement: Opening a case from Cases reuses a live non-blank linked session and activates BizSim once

When opening a case from `Cases` (`openCase`), if the case has an unarchived, non-blank linked session (`blank === false`), the client SHALL open that live session directly via `uiWorkspace.openSession` without creating a blank viewer session, SHALL activate the right-sidebar `BizSim` brief tab via `sidebarRight.openTab` at most once per session through a shared auto-open tracker, and `CaseProgressDock` SHALL participate in the same one-shot auto-open lifecycle as `SessionHeaderChip`.

#### Scenario: Opening an owned case activates the live linked session and shares one-shot auto-open state

- **WHEN** `openCase` opens a case whose `sessionId` resolves to an unarchived non-blank session in `sessions.list`
- **THEN** `uiWorkspace.openSession` opens that linked session without calling `sessions.create`, and `sidebarRight.openTab` opens the `BizSim` brief section once
- **AND** when `CaseProgressDock` mounts for an un-opened bound BizSim session whose right sidebar has not auto-opened yet, it invokes `sidebarRight.openTab` once and marks the shared tracker so `SessionHeaderChip` does not re-open it

### Requirement: Cases detail preview loads by selected run path and surfaces projection errors

When rendering the read-only detail preview in `Cases` (`CaseDetailPane`), the client SHALL request projections by the selected case directory `selected.row.path` (`?run=...`) rather than by `selected.row.sessionId`, SHALL point the preview `FINAL` link to `/bizsim/final?run=<path>`, and SHALL display an explicit error state when the projection request fails without data (`view.error && !p`) rather than collapsing into the question-only empty state.

#### Scenario: Stale or missing sessionId still previews the selected run path

- **WHEN** a user selects a case card in `Cases` whose `row.sessionId` is missing, migrated, or rebound to another run
- **THEN** `CaseDetailPane` requests `/bizsim/projection?run=<selected.row.path>` and renders the brief and `/bizsim/final?run=<selected.row.path>` link cleanly
- **AND** when that projection request fails with `view.error`, `CaseDetailPane` displays a localized error message instead of the empty question box

### Requirement: DshMarkdown escapes currency dollar signs before host MarkdownText handoff

When `DshMarkdown` delegates rendering to host `PRIMITIVES.MarkdownText`, it SHALL escape unescaped currency tokens (`$` immediately followed by a digit) outside fenced code blocks, inline code spans, `$$...$$` display math blocks, and pre-escaped `\$` sequences as `\$` so inline KaTeX parsing does not swallow currency values or surrounding Markdown formatting, while leaving fallback plain `<p>` rendering unescaped.

#### Scenario: Currency figures alongside other dollar tokens or emphasis keep intact formatting

- **WHEN** `DshMarkdown` renders `"Cash runway supports a capped pilot ($12k/mo); keep **stop-loss** at $k=0.05$."` via host `PRIMITIVES.MarkdownText`
- **THEN** `MarkdownText` receives `"Cash runway supports a capped pilot (\\$12k/mo); keep **stop-loss** at $k=0.05$."`
- **AND** fenced code blocks, inline code `` `$12k` ``, `$$x + $1$$` display math, and already-escaped `\$99` remain unchanged, while non-host fallback `<p>` keeps raw unescaped currency text

### Requirement: DecisionView suppresses CaseProgressDock and SURFACE_CSS prevents dock translucency overlap

While `DecisionView` is active, `CaseProgressDock` SHALL return `null` through shared ref-counted state (`retainDecisionView` / `useDecisionViewActive`), and `SURFACE_CSS` SHALL configure `.bsim-dock` with an opaque background token (`var(--dsw-alias-bg-module-platform)`), a `:has(.bsim-view)` hide rule, and increased bottom padding on `.bsim-view`.

#### Scenario: Active DecisionView suppresses dock overlap and opaque styling holds in chat mode

- **WHEN** a bound session mounts both `CaseProgressDock` and `DecisionView`
- **THEN** `CaseProgressDock` hides (`null`) while `DecisionView` is mounted
- **AND** `SURFACE_CSS` styles `.bsim-dock` with `var(--dsw-alias-bg-module-platform)`, declares `:has(.bsim-view)` dock hiding, and gives `.bsim-view` bottom clearance

### Requirement: Cases cards are keyboard-focusable and Escape dismisses the preview regardless of focus

Interactive `CaseCard` elements SHALL expose `tabIndex={0}`, `role="button"`, `aria-pressed`, and `onKeyDown` handling for `Enter` and `Space` when `target === currentTarget`, `SURFACE_CSS` SHALL define a visible focus ring for `.bsim-case:focus-visible`, and `Cases` SHALL register a `document` `keydown` listener while a preview is selected so pressing `Escape` clears selection even when focus sits outside `.bsim-cases-page`.

#### Scenario: Keyboard activation selects a card and document Escape clears preview

- **WHEN** a `CaseCard` receives `Enter` or `Space` directly (`target === currentTarget`)
- **THEN** the card becomes selected and renders its preview in `CaseDetailPane`, whereas keyboard events bubbling from child buttons do not re-trigger card selection
- **AND** dispatching `Escape` on `document` while a preview is open clears the selected card back to the empty detail state

### Requirement: Cockpit responsive stylesheet prevents button wrap, narrow search truncation, sticky footer clipping, and mobile overflow

`SURFACE_CSS` and `CaseDetailPane` SHALL keep `.bsim-button` non-wrapping (`white-space: nowrap; flex-shrink: 0`), expand `.bsim-search-row` children to full width, render `.bsim-footer` cleanly without sticky clipping, truncate narrow headers cleanly, and configure `@media (max-width: 820px)` `.bsim-cases-page` as non-overlapping flex column layout with single-pane detail drill-down.

#### Scenario: Surface styles hold across narrow desktop, split pane, and 390px widths

- **WHEN** `SURFACE_CSS` and `CaseDetailPane` render across `1280px`, narrow split-pane, and `390px` mobile breakpoints
- **THEN** `.bsim-button` avoids vertical text wrapping, `.bsim-search-row > *` fills container width, `.bsim-footer` omits `position: sticky`, narrow headers/tabs avoid overlapping, and `@media (max-width: 820px)` enables vertical scroll with `overflow-x: hidden` and zero hex colors

#### Scenario: Mobile 390px selected detail view avoids overlapping master cards

- **WHEN** a case is selected (`.bsim-cases-page--detail`) at `<= 820px`
- **THEN** `@media (max-width: 820px)` sets flex-column layout with non-compressing rows and hides `.bsim-cases-master` so `.bsim-cases-detail` cannot overlap card buttons

### Requirement: FinalLink omits missing and symlink-blocked FINAL deliverables from native preview

`FinalLink` and `EvidenceFooter` SHALL render the `FINAL` link and dispatch `deliverables/FINAL.md` to `openDocument` only when `p.final.exists === true`; symlink-blocked or absent `FINAL.md` files SHALL NOT invoke host `openResource`.

#### Scenario: Symlinked deliverables never reach openResource

- **WHEN** `buildProjection` detects a symlinked `deliverables` directory or `deliverables/FINAL.md` escaping the case and sets `p.final.exists = false`
- **THEN** `briefDocument`, `decisionDocument`, `processDocument`, and `briefNotReady` render zero `FinalLink` anchors and never pass `deliverables/FINAL.md` to `openDocument` or `openResource`

#### Scenario: not_ready case without FINAL omits dead FINAL link

- **WHEN** a `not_ready` case has `p.final.exists = false`
- **THEN** `briefNotReady` and `ProcessTab` omit `FinalLink` instead of opening a missing-file error pane

### Requirement: Floating cockpit popovers dismiss on Escape and outside pointerdown

`SessionHeaderChip` (`.bsim-header-popover`) and `SettingsEntry` (`.bsim-pace-menu`) SHALL dismiss immediately on `Escape` (restoring focus to the trigger control) and on outside `pointerdown` events while staying open for clicks inside the popover container.

#### Scenario: Popover dismisses on Escape and outside click while ignoring inside pointerdown

- **WHEN** either `.bsim-header-popover` or `.bsim-pace-menu` is opened
- **THEN** a `pointerdown` outside the popover container closes the menu cleanly, an inside `pointerdown` leaves it open, and `Escape` closes it and returns focus to the trigger button

### Requirement: Cases empty-state project picker shows selection copy and recovers from stalled pickers

When the empty-workspace `Cases` surface starts `pickProject()`, it SHALL show `cases.picking` while pending instead of `new.submitting`, track mount and request sequence, and recover to an enabled button showing `cases.pickUnavailable` or the rejection message if `pickProject()` stalls past `pickTimeoutMs` (default 10000ms) or fails, while `null` cancellation still shows `cases.pickCanceled` with zero writes.

#### Scenario: Clicking project picker shows selection copy and recovers after timeout

- **WHEN** `Cases` has zero workspaces and the user activates `cases.pickProject` while `pickProject()` stalls unresolved
- **THEN** the button initially shows `cases.picking` (never `new.submitting`) while disabled
- **AND** once `pickTimeoutMs` elapses, the button recovers to enabled `cases.pickProject` and displays `cases.pickUnavailable`

#### Scenario: Canceled or rejected picker restores button cleanly

- **WHEN** `pickProject()` resolves to `null` or rejects with an error
- **THEN** the button returns to enabled state and displays `cases.pickCanceled` for `null` or `cases.pickFailed` with the error message on rejection

### Requirement: DeliverableTurnCard renders only for the latest turn in a session

When multiple `DeliverableTurnCard` instances mount across turns in the same bound BizSim session, `DeliverableTurnCard` SHALL advance `latestTurnBySession` and notify subscribed instances only inside `useEffect` (never during render), causing earlier turn instances (`seq < latestTurnBySession[sid]`) to re-render to `null` and leaving only the latest ready turn card visible.

#### Scenario: Earlier turn card hides after a later turn mounts in render-then-effect order

- **WHEN** Turn 1 (`seq: 1`) mounts and settles, and Turn 2 (`seq: 2`) subsequently mounts and runs its effect for the same `sessionId`
- **THEN** `latestTurnBySession[sessionId]` advances inside Turn 2's effect, Turn 1's listener fires, and Turn 1 re-renders to `null` while Turn 2 renders `.bsim-turn-card`

### Requirement: Right-sidebar auto-open waits for surface adoption before consuming its one-shot token

`triggerAutoOpenWhenMounted` and `useOneShotAutoOpen` SHALL mark a session as auto-opened only after `sidebarRight.openTab` returns without throwing, and SHALL retry on bounded timers while `sidebarRight.mounted` stays on that session when `openTab` throws before `adopt(sessionId)` completes.

#### Scenario: Delayed surface adoption retries and opens BizSim once

- **WHEN** `openCase` transitions `sidebarRight.mounted` to the opened session before `sidebarRight` adopts its React surface so initial `openTab` calls throw
- **THEN** the one-shot auto-open token remains unconsumed across failed attempts, bounded retries invoke `sidebarRight.openTab(KIND, { params: { section: 'brief' } })` once adoption succeeds, and subsequent renders do not re-open it

### Requirement: New session creation retires prior run-bound blank viewer sessions

Before DSH's `uiWorkspace.openWorkspace` selects a blank session for reuse, the client SHALL collect blank unarchived workspace members tracked as read-only viewers or carrying a run `workingDirectory`, retire verified viewers via `/bizsim/session/enter` (`mode: 'retire'`), and sync returned ids through `workspaces.archiveSession` before delegating to the host `openWorkspace` call.

#### Scenario: New session does not reuse a blank viewer left by Cases preview

- **WHEN** a user opens a foreign-linked case in `mode: 'view'` from `Cases` and then invokes `uiWorkspace.openWorkspace` for a new session
- **THEN** `/bizsim/session/enter` is called with `mode: 'retire'` and archives only blank run-bound viewers while leaving run owners and started sessions untouched
- **AND** `workspaces.archiveSession` records the retired viewer before `createInWorkspace` scans blank candidates, resulting in a fresh unbound session

### Requirement: Process blocked exception attaches only to the active blocked phase

When `state.status` is `'blocked'`, `buildProcessDetail` SHALL attach `{ key: 'blocked' }` only to phases whose derived `phase.state` is `'blocked'`, leaving completed (`done`), future (`pending`), skipped (`skipped`), and `n/a` phases without a `blocked` exception.

#### Scenario: Done and pending phases keep null exception when run is blocked

- **WHEN** `buildProcessDetail` reads a run at `phase: 'simulated'` with `status: 'blocked'`
- **THEN** only the `simulated` phase carries `exception: { key: 'blocked' }` while `done` (`intake`, `framed`, `basis`) and `pending` (`reviewed`, `candidates`, `validated`, `closed`) phases have `exception: null`

### Requirement: Unclosed phases stay pending summary and unavailable subagents surface a disabled state

When `closed` phase has `phase.state === 'pending'`, `buildProcessDetail` SHALL emit `closedPending` even if `deliverables/FINAL.md` exists; each `d.subagents` entry SHALL include `available: boolean` from session-log lookup, and `ProcessTab` SHALL render entries with `available === false` as disabled with localized `process.subagentUnavailable` text without invoking `openResource`.

#### Scenario: Pending closed phase keeps closedPending and missing subagent stays disabled

- **WHEN** `buildProcessDetail` reads an unclosed run containing `deliverables/FINAL.md` and a `state.subagents` id with no readable session log on disk
- **THEN** the `closed` phase summary key is `closedPending`, that subagent row carries `available: false`, and `ProcessTab` renders it disabled with `process.subagentUnavailable` and makes zero `openResource` calls

### Requirement: CaseCard attributes unreadable DECISIONS.md errors to DECISIONS.md rather than state.json

When `CaseCard` renders a case row whose `error` begins with `decisions/DECISIONS.md:`, it SHALL display `cases.unreadableDecisionsHint` naming `decisions/DECISIONS.md` in both `zh` and `en` instead of `cases.unreadableHint`, while continuing to display `cases.unreadableHint` for `state.json` errors.

#### Scenario: Corrupt DECISIONS.md renders DECISIONS.md hint and leaves state.json unblamed

- **WHEN** `readCases` reads a case with valid `state.json` and unreadable `decisions/DECISIONS.md`
- **THEN** `CaseCard` renders `cases.unreadableDecisionsHint` (containing `decisions/DECISIONS.md`) and does not display `state.json` in the card body, while a corrupt `state.json` row still displays `cases.unreadableHint`

### Requirement: Narrow split-pane SegmentedTabs stay single-line and SurfaceHeader preserves short titles

`SURFACE_CSS` SHALL preserve DSH CSS Grid geometry on `.bsim-segmented [role="tablist"]` (no `flex` or `flex-shrink` overrides) alongside short hub tabs (`简报`/`过程`/`设置`; `Brief`/`Process`/`Settings`). `CockpitHub` SHALL own one compact `SurfaceHeader`, `DshButton` SHALL carry zero `bsim-button` overrides, and tokens SHALL use valid `--dsw-*` values (`box-shadow` with `border: 0` for `--dsw-elevation-panel`).

#### Scenario: Narrow right-sidebar split pane displays Process header and SegmentedTabs

- **WHEN** `CockpitHub` renders `SegmentedTabs` and `SurfaceHeader` inside a narrow right-sidebar split pane
- **THEN** `[role="tablist"]` preserves CSS Grid track geometry so the sliding selection indicator aligns with the active short tab (`简报`, `过程`, or `设置`), `CockpitHub` renders one compact `SurfaceHeader` without nested duplicate headers, and no `DshButton` call site passes `bsim-button` or broken `--dsw-radius-full`/`--dsw-alias-fg` tokens

### Requirement: Client activation avoids un-injected Cordis proxy property reads and marks AskOptions fold toggles with aria-expanded

Client activation and deferred `ctx.inject` callbacks SHALL read optional host services such as `uiWorkspace` via `get(...)` rather than falling back to direct property reads on a strict Cordis `Proxy`, and `AskOptions` fold toggle buttons SHALL carry `aria-expanded` matching their collapsed or expanded state.

#### Scenario: Strict Cordis Context activation and AskOptions fold button aria-expanded

- **WHEN** `apply(ctx)` activates against a strict Cordis `Proxy` before `uiWorkspace` is provided and `AskOptions` renders more than three options
- **THEN** activation succeeds without throwing `cannot get property "uiWorkspace" without inject`, and the fold toggle renders with `aria-expanded: false` (and `aria-expanded: true` when expanded)

### Requirement: Disposing the client plugin fiber resets module caches and the client bundle exports only apply and inject

`apply(ctx)` in `packages/bizsim-pack/src/client/registration.mjs` SHALL register a `ctx.effect` disposer that calls `resetStore()` and `resetSettings()` when the client plugin fiber is disposed, and `createClient(react, primitives)` (as well as the generated `client/client.js` loader factory) SHALL return only `{ apply, inject }`.

#### Scenario: Disposing client effects clears projection and run-settings caches and narrows exports

- **WHEN** the client plugin activates via `apply(ctx)`, populates projection and run-settings caches, and runs its registered `ctx.effect` disposers
- **THEN** `store`, `passiveBySession`, `autoOpenedSessions`, and `settingsCache` are cleared, and `Object.keys(createClient(react)).sort()` equals `['apply', 'inject']`

### Requirement: Not-ready brief explains human gaps and folds technical schema fields

When `readiness.state` is `'not_ready'` and the brief is missing rather than unreadable, `briefNotReady` SHALL display localized human-readable business gap items rather than exposing raw JSON schema paths in the main notice, SHALL provide a draft-only `inputActions.setDraft` CTA when session `inputActions` is supplied (never auto-sending), and SHALL fold raw missing field paths inside a default-collapsed technical disclosure control.

#### Scenario: Missing brief and schema fields render human gaps and collapsed technical detail

- **WHEN** `briefNotReady` renders a `not_ready` projection whose `missing[]` includes `brief`, `criteria`, and `change[0].effect_kind`
- **THEN** the primary message lists localized business gaps without exposing `change[0].effect_kind` outside the collapsed technical disclosure, and clicking the chat CTA (when `inputActions.setDraft` is present) fills a localized prompt draft without auto-sending

### Requirement: Studio projection serves bounded read-only decision visuals

`GET /bizsim/projection?detail=studio` SHALL return a read-only `bizsim-studio/1` JSON payload containing bounded `basis` (max 60), `sources` (max 40), `model` (max 24 derived metrics restricted to registered `calc.mjs` formulas), `scenarios` (max 12), `verdicts` (max 12), `criteria` (max 12), and `errors`. Missing or malformed files SHALL degrade safely without altering default `detail=process` responses, and `cases` rows MAY include `recommendation`.

#### Scenario: Complete run serves bounded bizsim-studio/1 payload

- **WHEN** a client requests `GET /bizsim/projection?run=<dir>&detail=studio` on a case with basis, sources, scenarios/model, and panel verdicts
- **THEN** the route answers 200 with `schema: 'bizsim-studio/1'`, joined `basis` labels and `counts`, closed-formula `model.derived` entries, scenario rows, split panel `verdicts` buckets, and bounded arrays without touching `state.json`

#### Scenario: Missing or corrupt studio artifacts degrade gracefully

- **WHEN** a run lacks `scenarios/model.json` or `panel/verdicts/`, or contains malformed JSON/Markdown tables
- **THEN** `buildStudioDetail` records readable entries in `errors`, returns empty arrays/zeroed counts for unavailable sections, leaves default `/bizsim/projection` unchanged, and never returns HTTP 500

### Requirement: Decision Studio renders token-native visuals, HoverCard provenance, and isomorphic read-only What-If

`DecisionView` and `decisionDocument` SHALL render an up to 1120px multi-column studio with 4-color `EvidenceCoverageBar`, token-only SVG sensitivity bars, split-stance expert panel cards, `B-*`/`SRC-*` `DshHoverCard` provenance (`inline: true, grouped: true`), and read-only `WhatIfLab` matching `calc.mjs`'s 5 closed formulas. What-If and chat return actions SHALL use `inputActions.setDraft` and `openView('chat', '')` only without auto-sending or writing state.

#### Scenario: Decision Studio renders visuals and hides What-If when model is absent

- **WHEN** `decisionDocument` renders with `studio` data containing closed-formula `model.derived` entries and panel `verdicts`
- **THEN** it displays `EvidenceCoverageBar`, SVG sensitivity bars, split panel stance cards, `WhatIfLab` sliders with explicit read-only notice, and inline grouped `B-*` `HoverCard` triggers; when `model.derived` is empty or unlinked to registered formulas, `WhatIfLab` stays hidden without inventing values

#### Scenario: What-If calculations match calc.mjs and return-to-chat only drafts prompts

- **WHEN** the user adjusts What-If sliders or activates Ask in chat / Back to chat with `inputActions.setDraft` and `openView`
- **THEN** `what-if-calc.mjs` computes identical numeric outputs and units as `calc.mjs` `FORMULAS` across all 5 registered formulas, writes nothing to `state.json`, fills the structured draft via `setDraft`, and navigates via `openView('chat', '')` without auto-sending

### Requirement: Live Expert Room renders role-specific subagent tool views

The client SHALL register keyed `tool.call.toolview` cards for `'analyst'`, `'critic'`, `'panelist'`, and `'validator'` across `'preparing'`, `'start'`, `'result'`, and `isError` states, without fabricating unreturned child summaries.

#### Scenario: Subagent toolview renders lifecycle phases and child navigation safely

- **WHEN** `ExpertToolCard` renders for `'analyst'`, `'critic'`, `'panelist'`, or `'validator'` in `'preparing'`, `'start'`, or settled `'started subagent <childId>'` state (including `isError: true` or malformed `argsRaw`)
- **THEN** it parses `argsRaw` or pre-parsed `args` defensively, tracks child session state via `useSessions` (`DshTextShimmer` while active), opens `dsh-resource://subagentchat/session/...` via `openResource`, opens valid relative artifact paths via `openFile`, and surfaces persisted `panelist` verdict tags only from cached projections

### Requirement: Blank Lead sessions show dismissible draft-only Quickstart dock and case documents expose scoped actions

`QuickstartDock` (`conversation.input.dock`) SHALL render 3 dismissible `setDraft`-only scenario pills on blank Lead sessions and return `null` for non-Lead presets, resolving optional `remote.agentPresets` and `remote.workspaceFiles` strictly via Cordis sub-service lookup or explicit `ctx.inject` with zero `without inject` errors. `CaseDocActions` (`sidebar.right.tab.document.actions`) SHALL render case-only brief/copy actions cleanly.

#### Scenario: QuickstartDock enforces 4-guard isolation and CaseDocActions scopes to case paths

- **WHEN** `QuickstartDock` renders on a blank Lead session with an empty draft versus an explicit `'ptc'` preset, and `CaseDocActions` renders for `/ws/runs/case-demo/deliverables/FINAL.md` versus `/tmp/readme.md`
- **THEN** `QuickstartDock` shows 3 draft-only buttons on Lead (`inputActions.setDraft` only, zero `submit`) and returns `null` for `'ptc'`; `CaseDocActions` matches `/[/\\]runs[/\\]case-[^/\\]+[/\\]/` only to render Back to brief and `writeClipboard`-backed Copy one-pager for `FINAL.md` while returning `null` for `/tmp/readme.md`

#### Scenario: Optional remote sub-services mount without Cordis without-inject crashes

- **WHEN** the BizSim client activates under real Cordis `inject` guards (`TestClient.start` 66-plugin assembly or `guardCordisCtx`) with `remote.agentPresets` and `remote.workspaceFiles` provided as separate Cordis sub-services, or omitted on a minimal host
- **THEN** `<QuickstartDock>` and `mountEnhancements` resolve `remote.agentPresets` and `remote.workspaceFiles` without throwing `without inject` or crashing into `SlotErrorBoundary`, rendering `<QuickstartDock>` when host default is `'lead'` and returning `null` when absent

### Requirement: Pending H1 and H2 ask states highlight brief decision sections

When the case projection carries an active `ask.hitl.type` of `'H1'` or `'H2'`, `briefDocument` SHALL highlight the countercase and decision ask sections while remaining read-only, and `.bsim-view--wide` SHALL preserve bottom clearance above the floating host composer.

#### Scenario: H1 and H2 pending review highlights brief countercase and ask sections

- **WHEN** `briefDocument` renders a ready projection whose `ask.hitl.type` is `'H1'` or `'H2'` versus one without pending HITL
- **THEN** the `against` and `ask` sections include the highlight class `bsim-section--highlight` with an active H1/H2 cue when pending, and omit it otherwise

### Requirement: Process projection clears superseded check failures after covering advance passes

When `logs/checks.md` records a `check:<gate> FAIL` followed by an `advance:<phase> PASS` whose `phaseGates` set covers `<gate>` (with no newer `check:<gate> FAIL` afterwards), `buildProcessDetail` SHALL preserve `fails` in `gates[]` while no longer marking that phase `blocked` or emitting `{ key: 'gate' }`, and SHALL derive `stage: 'done'` when `phase.id === 'closed'` and `state.status === 'accepted_working_view'` with no unresolved gate failures.

#### Scenario: Published closed run with earlier check:brief FAIL renders done instead of blocked

- **WHEN** a `closed` + `accepted_working_view` run has `check:brief | FAIL` followed by `advance:reviewed | PASS`, `advance:closed | PASS`, and `publish | PASS`
- **THEN** `closed.stage` is `'done'`, `closed.exception` is `null`, `closed.summary.key` is `'closedDelivered'`, and `check:brief` retains `fails: 1`
- **AND** a subsequent `check:brief | FAIL` appended after `advance:closed | PASS` still yields `closed.stage === 'blocked'` and `closed.exception.key === 'gate'`

### Requirement: Process subagents and session-log lookup discover bare-UUID DSH child sessions

`isSessionId`, `findSessionDir`, `hasSessionLog`, `listChildSubagents`, and `buildProcessDetail` SHALL recognize both `session-<id>` and bare RFC-4122 UUID DSH subagent session directories while still ignoring arbitrary non-session directories, symlinks, and path-traversal inputs.

#### Scenario: Bare-UUID subagent session appears in listChildSubagents and process projection

- **WHEN** `sessions/<group>/<uuid>/session.v4.jsonl` contains `origin: 'subagent'` and `parentSession` matching the case's `session_id`, alongside an unrelated non-UUID directory
- **THEN** `listChildSubagents` and `buildProcessDetail().subagents` return that bare-UUID subagent with `available: true` and ignore the non-UUID directory

### Requirement: Cockpit enables settings in default-bsim-workspace and offers one-click switch from DSH default-workspace

`<Documents>/deepseek-harness/default-bsim-workspace` SHALL NOT match `dsh-default-workspace`: `/bizsim/run-settings` SHALL read and write `runs/_run-settings.json` and persist interface `locale` handoff normally. When on DSH's generic `default-workspace` or when `Cases` is empty, the Cockpit SHALL render a bilingual one-click action calling `POST /bizsim/workspace/default` to open `default-bsim-workspace`, while keeping generic `default-workspace` neutral.

#### Scenario: default-bsim-workspace supports run settings and locale handoff

- **WHEN** the active session workspace is `<Documents>/deepseek-harness/default-bsim-workspace` and the active interface locale is `en`
- **THEN** `GET /bizsim/run-settings` returns `200` with settings (not `code: 'dsh-default-workspace'`), `POST /bizsim/run-settings` writes `runs/_run-settings.json` with `locale: 'en'`, and `SettingsEntry` shows `Settings · Auto`

#### Scenario: Generic default-workspace stays neutral and offers one-click switch to default-bsim-workspace

- **WHEN** `SettingsTab` renders on `<Documents>/deepseek-harness/default-workspace` (`unavailable: 'dsh-default-workspace'`) or `Cases` renders with zero cases
- **THEN** `SettingsEntry` remains neutral without `Unavailable`, and the surface renders a localized button that posts `POST /bizsim/workspace/default` and opens the returned `default-bsim-workspace`

### Requirement: Cockpit switch actions reflect the profile-configured default workspace name

Cockpit `SettingsTab` (on `dsh-default-workspace`) and `Cases` empty state SHALL read `defaultWorkspaceName` from `GET /bizsim/workspace` (defaulting to `default-bsim-workspace`) and render bilingual switch button copy (`使用 {name}` / `Use {name}`) invoking `POST /bizsim/workspace/default`.

#### Scenario: Custom profile default workspace name renders on Cockpit switch button

- **WHEN** `GET /bizsim/workspace` answers `{ workspace: null, exists: false, defaultWorkspaceName: 'acme-bsim-workspace' }` and `SettingsTab` renders on DSH generic `default-workspace`
- **THEN** the switch button displays `Use acme-bsim-workspace` in `en` (and `使用 acme-bsim-workspace` in `zh`) and posts `POST /bizsim/workspace/default` on activation

### Requirement: Cockpit Studio derives readable basis labels and strips scenario Markdown syntax

When `BASIS.md` or `basis.json` uses the canonical 13-column schema without explicit `label`/`title` fields, `buildStudioDetail` SHALL derive a readable non-empty `basis.items[].label` (retaining explicit labels when present). In `readScenarios`, it SHALL recognize `delta`/`关键差异`/`差异`/`vs_base` columns and strip inline Markdown markers (`**`, `__`, `` ` ``) before clipping to length caps.

#### Scenario: Canonical Basis and Chinese multi-column Scenarios project cleanly

- **WHEN** `buildStudioDetail` reads a case whose `basis.json`/`BASIS.md` lacks explicit `label`/`title` and whose `SCENARIOS.md` uses `进入结构` and `关键差异` containing long `**bold**` Markdown text
- **THEN** every `basis.items[].label` is a non-empty readable string (while explicit labels stay intact), `scenarios[0].delta` is populated, and `outputs`/`delta` contain no raw `**` Markdown delimiters
