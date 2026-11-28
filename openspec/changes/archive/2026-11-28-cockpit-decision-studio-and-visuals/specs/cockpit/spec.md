# Spec Delta

## ADDED Requirements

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
- **THEN** `what-if-calc.mjs` computes identical numeric outputs and units as `packages/bizsim-pack/src/lib/calc.mjs` across all 5 registered formulas, writes nothing to `state.json`, fills the structured draft via `setDraft`, and navigates via `openView('chat', '')` without auto-sending

## MODIFIED Requirements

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
