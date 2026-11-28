# Spec Delta

## MODIFIED Requirements

### Requirement: Narrow split-pane SegmentedTabs stay single-line and SurfaceHeader preserves short titles

`SURFACE_CSS` SHALL preserve DSH CSS Grid geometry on `.bsim-segmented [role="tablist"]` (no `flex` or `flex-shrink` overrides) alongside short hub tabs (`简报`/`过程`/`设置`; `Brief`/`Process`/`Settings`). `CockpitHub` SHALL own one compact `SurfaceHeader`, `DshButton` SHALL carry zero `bsim-button` overrides, and tokens SHALL use valid `--dsw-*` values (`box-shadow` with `border: 0` for `--dsw-elevation-panel`).

#### Scenario: Narrow right-sidebar split pane displays Process header and SegmentedTabs

- **WHEN** `CockpitHub` renders `SegmentedTabs` and `SurfaceHeader` inside a narrow right-sidebar split pane
- **THEN** `[role="tablist"]` preserves CSS Grid track geometry so the sliding selection indicator aligns with the active short tab (`简报`, `过程`, or `设置`), `CockpitHub` renders one compact `SurfaceHeader` without nested duplicate headers, and no `DshButton` call site passes `bsim-button` or broken `--dsw-radius-full`/`--dsw-alias-fg` tokens

### Requirement: The cockpit has a cases home

The client SHALL register left-sidebar and `main` Master-Detail `Cases` surfaces (`dsh-bizsim-cases`) with status filters, `DshInput` search, centered single-column (`max-width: 960px`) unselected layout omitting empty right-pane boxes, conditional right-pane read-only Brief preview on selection, decision-question primary titles, workspace pills, and `uiWorkspace.startSession` New session (no root scan or `createNewCase`).

#### Scenario: Left-sidebar Master-Detail hub

- **WHEN** the client bundle applies and `Cases` renders inside `main`
- **THEN** unselected mode renders status filters, `DshInput` search, New session CTA, and decision-question-titled cards in a centered `960px` column with no `CaseDetailPane`, and selecting a case expands the right-pane read-only Brief preview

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

`bizsim-cockpit` SHALL provide a Run settings section with three card-radio groups (`role="radiogroup"` + `button[role="radio"]`, no `<input type="radio">`): pace (`auto`, `fast`, `medium`, `slow`, `custom`), evidence (`auto`, `bp_only`, `public_research`, `internal_data`, `named_human`, `custom`), and delivery (`auto`, `brief`, `one_pager`, `board_memo`, `custom`). Custom text MUST be non-empty; no language control is offered.

#### Scenario: The page opens from the composer

- **WHEN** the human activates the composer settings entry
- **THEN** the right sidebar opens `bizsim-cockpit` on the run-settings section with card-radio option groups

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

## ADDED Requirements

### Requirement: Not-ready brief explains human gaps and folds technical schema fields

When `readiness.state` is `'not_ready'` and the brief is missing rather than unreadable, `briefNotReady` SHALL display localized human-readable business gap items rather than exposing raw JSON schema paths in the main notice, SHALL provide a draft-only `inputActions.setDraft` CTA when session `inputActions` is supplied (never auto-sending), and SHALL fold raw missing field paths inside a default-collapsed technical disclosure control.

#### Scenario: Missing brief and schema fields render human gaps and collapsed technical detail

- **WHEN** `briefNotReady` renders a `not_ready` projection whose `missing[]` includes `brief`, `criteria`, and `change[0].effect_kind`
- **THEN** the primary message lists localized business gaps without exposing `change[0].effect_kind` outside the collapsed technical disclosure, and clicking the chat CTA (when `inputActions.setDraft` is present) fills a localized prompt draft without auto-sending
