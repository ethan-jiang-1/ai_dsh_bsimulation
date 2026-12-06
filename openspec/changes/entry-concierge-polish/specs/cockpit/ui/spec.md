# Delta for cockpit/ui

## MODIFIED Requirements

### Requirement: Cases hub lists, groups, previews, and opens cases read-only

The `Cases` hub SHALL list and group project cases read-only by manager action, highlight only the active bound run, attribute unreadable `DECISIONS.md` vs `state.json`, preview by run path with `Escape` dismissal, recover cleanly on stalled pickers, and present a zero-jargon commercial empty state with folded advanced folder selection.

#### Scenario: Cases hub groups cases, distinguishes unreadable files, and previews by run path

- **WHEN** `Cases` displays active/needs-you/closed cases, an unreadable `DECISIONS.md` vs `state.json`, a missing/stale `sessionId` preview, or keyboard `Escape`
- **THEN** cases group by manager action, unreadable files attribute the exact failing artifact, previews load by run path, and `Escape` dismisses the preview regardless of focus

#### Scenario: Cases empty state centers starting a commercial simulation with folder selection secondary

- **WHEN** `Cases` renders with zero cases across registered workspaces
- **THEN** the empty state speaks in commercial terms (`cases.empty`, no workspace/directory jargon in headlines), offers the primary action to start the first simulation, and tucks local project-folder picking inside a secondary disclosure (`details.bsim-cases-advanced`) while still handling picker cancellation and timeout recovery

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
