# cockpit/ui Specification

## Purpose

Define the BizSim browser Web UI mounted into DSH (`BizSim Cockpit` unified right-sidebar tab with Brief, `Process`, and `Run settings` views, plus the left-sidebar `Cases` hub, Decision Studio / What-If, Live Expert Room, Quickstart dock, ambient conversation perception slots, bilingual copy, responsive accessible layout, and Cordis client lifecycle). Strictly read-only toward case artifacts (no write path to case files); excludes host HTTP projection contracts (`cockpit/projection`).

## Requirements

### Requirement: Unified right-sidebar tab is read-only, discoverable, and session-local

The client SHALL mount one unified, read-only, session-local right-sidebar tab (`BizSim Cockpit`) that surfaces the start entry and next pending HITL ask, tolerates `null` settings or `null` readiness without crashing, integrates native commands, shortcuts, and quick-pace menus, and performs one-shot right-sidebar auto-open only after the session surface has been adopted so its one-shot token is never consumed prematurely.

#### Scenario: Unified tab stays read-only, tolerates null payloads, and waits for surface adoption

- **WHEN** the right-sidebar tab opens with `null` settings/readiness, receives a pending HITL ask, or auto-opens from Cases
- **THEN** it renders read-only without crashing, names the next HITL ask, and consumes its one-shot auto-open token only after surface adoption

### Requirement: Decision view and brief surface present evidence, countercase, and HITL cues

The client SHALL register one session-local Decision view rendering the executive brief, derived reliability line, countercase, open gaps, and next step. Unreadable briefs SHALL be explicitly named; currency `$` signs SHALL render cleanly without hijacking Markdown; not-ready briefs SHALL explain human gaps, fold technical fields, and offer a draft CTA; and pending H1/H2 asks SHALL highlight brief decision sections.

#### Scenario: Brief surface preserves currency signs, explains human gaps, and highlights pending H1/H2

- **WHEN** the Decision view renders a ready brief with currency `$` amounts, an unreadable brief, a not-ready brief, or a pending H1/H2 ask
- **THEN** currency `$` signs stay intact, unreadable briefs are named explicitly, not-ready briefs show human gaps with a draft CTA, and pending H1/H2 asks highlight decision sections

### Requirement: Client uses DSH native primitives, brand identity, and accessible responsive layout

The client SHALL brand the sidebar and blank-session hero bilingually without editing `vendor/dsh` or owning `document.title`, delegate controls to DSH primitives with fallback, prevent overlapping docks under Decision view, keep single-line tabs and 390px overflow-free layout, expose `aria-expanded` on toggles, and close popovers on `Escape` or outside clicks.

#### Scenario: Native primitives, narrow 390px layout, aria-expanded, and popover dismissal

- **WHEN** the cockpit renders in a narrow split pane or 390px viewport, opens a floating popover, or toggles collapsible ask options
- **THEN** controls use DSH primitives with fallback, layout stays overflow-free without overlapping docks, toggles expose `aria-expanded`, and `Escape` or outside clicks close popovers

#### Scenario: Blank-session hero renders BizSim bilingual headline and hides host preview copy

- **WHEN** the client mounts in DSH's blank-session hero state in `zh` or `en` and later disposes
- **THEN** the `conversation.hero.brand.mark` slot renders the BizSim mark and localized `hero.headline` + `hero.badge` copy (`商业推演工作台` / `Business Simulation` and `BizSim`), hides the host's adjacent default `.titleGroup` via `[data-slot="conversation.hero.brand.mark"]` CSS without touching `vendor/dsh`, and cleanly removes its stylesheet and slot entry upon `dispose()`

### Requirement: Every cockpit string is bilingual and key-complete

Every user-facing string in the cockpit client bundle SHALL come from the bilingual `bizsim` dictionary present in both `zh` and `en` with identical key sets and zero literal CJK copy outside the `zh` dictionary.

#### Scenario: Dictionary parity and zero literal CJK outside zh dictionary

- **WHEN** the cockpit client bundle and dictionaries are audited
- **THEN** every static dictionary key resolves in both `zh` and `en` and no CJK literal exists outside the `zh` dictionary

### Requirement: Cases hub lists, groups, previews, and opens cases read-only

The `Cases` hub SHALL list and group project cases read-only by manager action, highlight only the active bound run, attribute unreadable `DECISIONS.md` vs `state.json`, preview by run path with `Escape` dismissal, recover cleanly on stalled pickers, and present a zero-jargon commercial empty state with folded advanced folder selection.

#### Scenario: Cases hub groups cases, distinguishes unreadable files, and previews by run path

- **WHEN** `Cases` displays active/needs-you/closed cases, an unreadable `DECISIONS.md` vs `state.json`, a missing/stale `sessionId` preview, or keyboard `Escape`
- **THEN** cases group by manager action, unreadable files attribute the exact failing artifact, previews load by run path, and `Escape` dismisses the preview regardless of focus

#### Scenario: Cases empty state centers starting a commercial simulation with folder selection secondary

- **WHEN** `Cases` renders with zero cases across registered workspaces
- **THEN** the empty state speaks in commercial terms (`cases.empty`, no workspace/directory jargon in headlines), offers the primary action to start the first simulation, and tucks local project-folder picking inside a secondary disclosure (`details.bsim-cases-advanced`) while still handling picker cancellation and timeout recovery

### Requirement: Case session binding, viewer retirement, and new-case entry stay isolated

The client SHALL offer one unified new-case entry — a new session plus a pasted BP (with no retired `新建推演` / `New simulation` create form) — and bind workspace sessions to new empty runs through `bsim`. Opening a case SHALL reuse a live non-blank linked session or open a transient read-only viewer, retiring prior blank viewers without disturbing owners or reusing run-bound blank viewers on "New session". Case actions SHALL fall back to HTTP status on non-JSON error responses.

#### Scenario: One new-case entry, transient viewer retirement, and non-JSON error fallback

- **WHEN** a user clicks a case in `Cases`, starts a New session after a viewer open, or receives a non-JSON error response
- **THEN** live non-blank linked sessions are reused, prior blank viewers are retired cleanly, no create-form screen exists, and non-JSON errors fall back to the HTTP status

### Requirement: Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions

Ambient conversation perception slots (session row marks, header chips, progress/handoff docks, deliverable turn cards) SHALL render read-only BizSim status, subscribe reactively to the passive projection cache after mount, render deliverable turn cards only for the latest turn, show a read-only handoff banner with a new-simulation action instead of active progress steps on blank historical case viewers, and return empty (`null`) on non-BizSim sessions.

#### Scenario: Ambient slots update reactively, hide earlier turn cards, and stay silent off-BizSim

- **WHEN** passive projection populates after mount, a later turn mounts in a session, or a non-BizSim session is open
- **THEN** session row marks re-render reactively, earlier deliverable turn cards hide cleanly, and non-BizSim sessions render nothing

#### Scenario: Blank historical case viewer shows read-only handoff banner instead of active progress steps

- **WHEN** a blank session is bound to an existing case (such as opening a case from `Cases` in read-only viewer mode)
- **THEN** the dock renders a compact read-only handoff banner with actions to open the brief or start a new Lead simulation, rather than active-run step pills

### Requirement: Client plugin activates safely on strict Cordis contexts and cleans up on dispose

The client plugin bundle SHALL export only `apply` and `inject`, activate cleanly on a strict Cordis `Context` proxy without reading un-injected service properties before they are provided, and reset all module-level projection/settings caches when the plugin fiber disposes.

#### Scenario: Strict Cordis proxy activation and fiber dispose reset

- **WHEN** `apply` runs on a strict Cordis proxy before optional services mount and later the plugin fiber disposes
- **THEN** activation succeeds without throwing, exports contain only `{ apply, inject }`, and dispose clears module caches

### Requirement: Decision Studio renders evidence visuals, provenance hover, and read-only What-If

Decision Studio SHALL render token-native evidence visuals (SVG tornado, panel matrix), inline/grouped provenance hover cards, and an isomorphic draft-only What-If lab (matching the closed five-formula model) that never writes case files.

#### Scenario: Decision Studio renders visuals, provenance hover, and draft-only What-If

- **WHEN** Decision Studio mounts for a case with Studio projection data
- **THEN** SVG tornado, panel matrix, provenance hover cards, and draft-only What-If controls render without mutating any case file

### Requirement: Live Expert Room renders role-specific subagent tool views

Live Expert Room SHALL render role-specific subagent tool cards safely across `preparing`, `start`, and `result` lifecycle states, handle malformed raw arguments without throwing, provide child session navigation, and display cached panelist verdicts.

#### Scenario: Expert tool cards handle lifecycle states and malformed args safely

- **WHEN** subagent tool events stream through preparing/start/result or carry malformed raw JSON arguments
- **THEN** role-specific views render cleanly with child navigation and cached verdicts without throwing

### Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only

Blank Lead sessions SHALL preserve DSH's native composer, synchronize `locale` headlessly into `_run-settings.json`, converge bottom toolbar clutter (`SettingsEntry` hidden on blank; `ImportFolderEntry` hidden while the guide is open), show `conversation.hero.options` shortcuts plus calm `default-workspace` cues, and render 3 responsive UX v7 concierge cards on `conversation.input.dock`.

#### Scenario: Quickstart dock enforces 4-guard isolation and only populates draft

- **WHEN** a blank Lead session with no bound case opens versus a non-Lead, non-blank, or case-bound session
- **THEN** the intake dock renders only on blank Lead sessions without a bound case, communicates single-BP formats (`Word/PDF/PPT/MD/TXT`) vs multi-file folder import without engineering jargon, adapts cues to draft/Excel/inbox/default-workspace states without auto-sending, and the idea-only card only populates the draft without submitting

#### Scenario: Folder import action copies external folder into workspace inbox and inserts relative path

- **WHEN** a user activates the folder-import action on a blank Lead session and picks an external directory
- **THEN** the client invokes DSH `uiWorkspace.pickDirectory()`, posts to `/bizsim/intake/import`, displays the converted/scanned/skipped summary, and inserts only the workspace-relative manifest path into the native composer draft without auto-sending

#### Scenario: UX v7 micro-cards, 1-click demo, Hero options, mutual exclusion, and headless locale sync behave cleanly

- **WHEN** a blank Lead session mounts in `zh` or `en` across `390×820` or `1280×800` viewports, with 0 or `>=1` existing cases, with or without `composerBlock`, or on generic `default-workspace`
- **THEN** `installHeadlessLocaleSync` persists locale changes into `_run-settings.json` without `SettingsEntry` mounted, `SettingsEntry` hides on `blank === true`, `ImportFolderEntry` hides while the Quickstart guide is open, `QuickstartDock` shows 3 v7 cards (uploading/folder, idea-only draft, 1-min live demo calling `setDraft + submit()` with safe degradation under `composerBlock`) with zero 0-case `sampleBrief` dead link and calm non-jargon `default-workspace` switch copy, and `HeroOptionsEntry` shows `Cases (N)` when cases exist or quiet pace trigger when empty
