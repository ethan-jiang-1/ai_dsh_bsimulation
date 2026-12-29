# Delta for cockpit/workspace-ui

## MODIFIED Requirements

### Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only

Blank Lead sessions SHALL keep the native composer, workspace, pace, shortcuts, headless locale sync, intake cards, and folder receipt, declining `conversation.input.placeholder` outside blank Lead runs. `registration.tsx` SHALL register root `SlotFactory` `'bizsim.studio.lab.host'` (keyed `bizsim.studio.lab`) and root `settings.section`, while `GuidePage` delivers the 5-engine showcase and Settings surfaces bilingual engine choice.

#### Scenario: Quickstart dock enforces 4-guard isolation and only populates draft

- **WHEN** a blank Lead session with no bound case opens versus a non-Lead, non-blank, case-bound, or read-only viewer session
- **THEN** the intake dock and `conversation.input.placeholder` slot match only blank Lead sessions without a bound case (declining via `null` otherwise), communicate single-BP formats (`Word/PDF/PPT/MD/TXT`) vs multi-file folder import without engineering jargon, adapt cues to draft/Excel/inbox/default-workspace states without auto-sending, and clicking the idea-only card switches the session's placeholder guidance and active cue without calling `setDraft` or submitting

#### Scenario: Folder import action copies external folder into workspace inbox and inserts relative path

- **WHEN** a user activates the folder-import action on a blank Lead session and picks an external directory
- **THEN** the client invokes DSH `uiWorkspace.pickDirectory()`, posts to `/bizsim/intake/import`, displays the converted/scanned/skipped summary, and inserts only the workspace-relative manifest path into the native composer draft without auto-sending

#### Scenario: UX v7 micro-cards, 1-click demo, Hero options, mutual exclusion, and headless locale sync behave cleanly

- **WHEN** a blank Lead opens in either language at 390×820 or 1280×800 with zero or more cases
- **THEN** folder, idea and example cards remain beside the native intake guidance; workspace, guide link, pace and any existing case count remain reachable without adding a method panel to the desk
- **AND** locale changes still sync to `_run-settings.json` with blank-session settings hidden, redundant folder action hidden during intake and calm default workspace guidance

#### Scenario: Inspect assumptions without starting a run

- **WHEN** the user opens the guide from the footer or text link
- **THEN** a separate page opens on calculation, with keyboard access to evidence, calculation, dissent and owner decision; input, reasoning and output appear in three desktop columns and stack in reading order on narrow screens
- **AND** the illustrative café example distinguishes missing repeat sales and startup reserves from assumptions, showing 240 cups per day at 26 yuan for 30 days at 64% margin less 75,000 yuan yields 44,808 yuan before other costs, not net cash flow; 850,000 yuan takes about 19 months, not 14, which needs at least 272 cups per day

#### Scenario: Read-only result and safe return

- **WHEN** the third card opens the example result directly or the user navigates from the guide and returns, including with attachments or a blocked composer
- **THEN** the view fetches the bundled `cafe-payback` specimen projection and studio model to mount the native read-only Decision Desk dossier (with `bizsim/final?specimen=cafe-payback` link) and three-slider `WhatIfLab` (daily cups, unit price, monthly fixed cost; Reset restores `240` / `26` / `75000`; `150`/`151` and `271`/`272` boundaries accurate) without writing drafts, invoking a model, creating a session or case, or listing the specimen in `Cases`
- **AND** if the specimen is missing, invalid, or lacks valid drivers, the view falls back honestly to the static worked walkthrough with zero `<input>` sliders, and the original session, draft, and attachments remain intact

#### Scenario: Folder import readability receipt distinguishes clean imports from blind spots without dead raw links

- **WHEN** a folder import completes in `zh` or `en` with a clean summary versus `rawOnly`, `scannedPdf`, `skipped`, `bpTruncated`, or partial file notices
- **THEN** clean imports show `bsim-intake-cue--ready` with the all-clear confirmation and no warning drawer, while imports with gaps show `bsim-intake-cue--warn`, categorized counts, and an expandable `<details>` list naming affected files and localized notices without rendering any `input/materials/raw/` link

#### Scenario: UX v10 Guide showcase, SlotFactory host, and bilingual engine settings stay read-only and root-safe

- **WHEN** the user opens `GuidePage` (without a `SessionProvider`) to switch across the five bundled SMB engines, or configures `simulation_method` in `SettingsTab`, `SettingsEntry`, or root `settings.section` (`bizsim-engines`)
- **THEN** `bizsim.studio.lab.host` mounts as one root `SlotFactory` declaring keyed `bizsim.studio.lab` with zero `SlotAssemblyError` or duplicate-slot errors, `GuidePage` displays all 5 engine tabs and 4-step plain-language flow without the retired single-engine disclaimer (rendering interactive labs or honest read-only KPI summary cards without mutating drafts or `Cases`), and engine selection persists bilingually across `SettingsTab`, `SettingsEntry`, and root `settings.section`
