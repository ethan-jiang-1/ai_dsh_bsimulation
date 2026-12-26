## MODIFIED Requirements

### Requirement: Decision Studio renders evidence visuals, provenance hover, and read-only What-If

Decision Studio SHALL render token-native evidence visuals (SVG tornado, panel matrix), inline/grouped provenance hover cards, and an isomorphic draft-only What-If lab (matching the closed registered formula model and optional validated `model.drivers` bounds) that never writes case files, shows localized unachievable payback instead of negative or infinite months, and evaluates target payback against unrounded values.

#### Scenario: Decision Studio renders visuals, provenance hover, and draft-only What-If

- **WHEN** Decision Studio mounts for a case with Studio projection data (including optional declared `model.drivers` and unit-payback formulas)
- **THEN** SVG tornado, panel matrix, provenance hover cards, and draft-only What-If controls render without mutating any case file, respect validated driver bounds, flag unachievable payback in localized copy when net contribution is non-positive, and judge payback target attainment from unrounded values

### Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only

Blank Lead sessions SHALL preserve the native composer, workspace, pace, shortcuts, headless locale sync and three responsive intake cards. The guide and example SHALL be read-only and preserve the originating conversation.

#### Scenario: Quickstart dock enforces 4-guard isolation and only populates draft

- **WHEN** a blank Lead session with no bound case opens versus a non-Lead, non-blank, or case-bound session
- **THEN** the intake dock renders only on blank Lead sessions without a bound case, communicates single-BP formats (`Word/PDF/PPT/MD/TXT`) vs multi-file folder import without engineering jargon, adapts cues to draft/Excel/inbox/default-workspace states without auto-sending, and the idea-only card only populates the draft without submitting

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
